import AppKit
import PDFKit
import WebKit

extension Page {
  // Break before the next intersecting line, row or figure. Deliberately
  // split an oversized block so each iteration still consumes a page.
  func paginate(_ w: WKWebView) {
    let js = """
      const style=document.createElement('style')
      style.textContent='html,body{padding:0!important;margin:0!important;background:white}article.prose{max-width:none!important;padding:2px 4px!important;margin:0!important}article.prose pre{white-space:pre-wrap;overflow-wrap:anywhere}article.prose table{display:table;width:100%;table-layout:auto}article.prose :is(th,td){overflow-wrap:anywhere;min-width:0}article.prose img{max-height:920px;object-fit:contain}article.prose .diagram svg{max-height:930px}article.prose :is(eqn,pre,table,.diagram){overflow:visible}'
      document.head.append(style)
      await Promise.all([...document.images].map(x=>x.decode().catch(()=>{})))
      await document.fonts.ready
      const page=990, boxes=[],article=document.querySelector('article')
      function put(r,extra=0){if(r.height>0&&r.height+extra<page-2)boxes.push([Math.floor(r.top),Math.ceil(r.bottom)+extra])}
      const walker=document.createTreeWalker(article,NodeFilter.SHOW_TEXT),range=document.createRange()
      while(walker.nextNode()){
        const n=walker.currentNode
        if(!n.textContent.trim()||n.parentElement.closest('svg,style,.katex'))continue
        range.selectNodeContents(n)
        for(let r of range.getClientRects())put(r)
      }
      for(const e of article.querySelectorAll('h1,h2,h3,h4,h5,h6,img,svg,.diagram,eqn,pre,blockquote,tr,table,.katex,li,p'))put(e.getBoundingClientRect(),/^H[1-6]$/.test(e.tagName)?58:0)
      const height=Math.max(4,Math.ceil(article.getBoundingClientRect().bottom)+3)
      const cuts=[0];boxes.sort((a,b)=>a[0]-b[0])
      let i=0
      while(cuts.at(-1)<height&&cuts.length<=1500) {
        const start=cuts.at(-1),limit=Math.min(start+page,height)
        let y=limit
        while(i<boxes.length&&boxes[i][1]<=start)i++
        if(limit!==height){
          let old
          do {
            old=y
            for(let j=i;j<boxes.length&&boxes[j][0]<y;j++){
              const [a,b]=boxes[j]
              if(b>y&&a-start>140)y=a
            }
          }while(old!==y)
        }
        cuts.push(y)
      }
      if(cuts.at(-1)<height)throw Error("页数超过上限")
      return cuts
      """
    w.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { [weak self] result in
      guard let self else { return }
      do {
        guard let breaks = try result.get() as? [NSNumber], breaks.count > 1 else {
          throw CocoaError(.fileWriteUnknown)
        }
        let data = NSMutableData()
        var rect = CGRect(x: 0, y: 0, width: 595.28, height: 841.89)
        guard let consumer = CGDataConsumer(data: data),
          let pdf = CGContext(consumer: consumer, mediaBox: &rect, nil)
        else { throw CocoaError(.fileWriteUnknown) }
        self.capture(w, breaks, 1, pdf, data)
      } catch { self.failedPDF(error) }
    }
  }
  func failedPDF(_ error: Error) {
    printView = nil
    exporting = nil
    _ = dialog("无法完成 PDF 排版", error.localizedDescription)
  }
  func capture(
    _ w: WKWebView, _ breaks: [NSNumber], _ i: Int, _ pdf: CGContext, _ data: NSMutableData
  ) {
    let y = CGFloat(breaks[i - 1].doubleValue)
    let h = CGFloat(breaks[i].doubleValue) - y
    let config = WKPDFConfiguration()
    config.rect = CGRect(x: 0, y: y, width: w.bounds.width, height: h)
    w.createPDF(configuration: config) { [weak self] result in
      guard let self else { return }
      do {
        guard let provider = CGDataProvider(data: try result.get() as CFData),
          let doc = CGPDFDocument(provider), let page = doc.page(at: 1)
        else { throw CocoaError(.fileWriteUnknown) }
        let box = page.getBoxRect(.mediaBox)
        let scale = 507.28 / max(box.width, 1)
        pdf.beginPDFPage(nil)
        pdf.saveGState()
        pdf.translateBy(x: 44, y: 841.89 - 47 - box.height * scale)
        pdf.clip(to: CGRect(x: 0, y: 0, width: 507.28, height: box.height * scale))
        pdf.scaleBy(x: scale, y: scale)
        pdf.translateBy(x: -box.minX, y: -box.minY)
        pdf.drawPDFPage(page)
        pdf.restoreGState()
        pdf.endPDFPage()
        if i + 1 < breaks.count {
          self.capture(w, breaks, i + 1, pdf, data)
        } else {
          pdf.closePDF()
          self.printView = nil
          if let target = self.exporting {
            try (data as Data).write(to: target, options: .atomic)
            self.exporting = nil
            self.send("toast", "已导出 PDF · \(i) 页")
          } else if let doc = PDFDocument(data: data as Data),
            let op = doc.printOperation(
              for: NSPrintInfo.shared, scalingMode: .pageScaleDownToFit, autoRotate: true)
          {
            op.jobTitle = self.displayName
            op.showsPrintPanel = true
            op.runModal(for: self.window, delegate: nil, didRun: nil, contextInfo: nil)
          }
        }
      } catch { self.failedPDF(error) }
    }
  }
}
