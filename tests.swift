import AppKit
import Foundation
import PDFKit
import WebKit

enum TestFailure: Error {
  case check(String)
}

// Run inside an isolated local bundle so the renderer, AppKit bridge and
// filesystem use exactly the same protocols as the desktop application.
@MainActor func checkPage(_ p: Page) {
  let temp = URL(fileURLWithPath: CommandLine.arguments[1])
  Task { @MainActor in
    @MainActor func js(_ s: String) async throws -> Any? {
      return try await withCheckedThrowingContinuation { cont in
        p.web.callAsyncJavaScript(s, arguments: [:], in: nil, in: .page) { cont.resume(with: $0) }
      }
    }
    func pause(_ ms: UInt64 = 250) async throws {
      try await Task.sleep(nanoseconds: ms * 1_000_000)
    }
    @MainActor func until(_ label: String, _ ready: @MainActor () async throws -> Bool) async throws
    {
      for _ in 0..<100 {
        if try await ready() {
          print("PASS", label)
          return
        }
        try await pause(100)
      }
      throw TestFailure.check(label)
    }
    @MainActor func capture(_ name: String) async throws {
      guard ProcessInfo.processInfo.environment["INKPAGE_SCREENSHOTS"] == "1" else { return }
      try await pause(400)
      let config = WKSnapshotConfiguration()
      config.snapshotWidth = NSNumber(value: 600)
      let image: NSImage = try await withCheckedThrowingContinuation { cont in
        p.web.takeSnapshot(with: config) { image, error in
          if let image {
            cont.resume(returning: image)
          } else {
            cont.resume(throwing: error ?? TestFailure.check("snapshot"))
          }
        }
      }
      guard let bytes = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: bytes),
        let data = bitmap.representation(using: .png, properties: [:])
      else { throw TestFailure.check("PNG") }
      try data.write(to: temp.appendingPathComponent(name + ".png"))
    }
    do {
      p.window.setContentSize(NSSize(width: 1200, height: 760))
      p.send("prefs", #"{"theme":"day","toc":true}"#)
      p.open(docs.appendingPathComponent(builtin[1]))
      try await until("Local image, footnotes, math, Chinese diagram labels") {
        try await js(
          """
          return document.querySelector('.diagram svg')?.textContent.includes('西岸')
            && document.querySelectorAll('article .katex').length >= 4
            && document.querySelector('article img')?.naturalWidth > 0
            && !!document.querySelector('article .footnote-ref')
          """) as? Bool == true
      }
      try await capture("reading")
      p.send("prefs", #"{"theme":"night","side":false}"#)
      try await pause()
      try await until("Dark window") { p.window.appearance?.name == .darkAqua }
      _ = try await js(
        "document.querySelector('article h3').scrollIntoView({block:'start'});document.querySelector('#read').scrollTop -= 24"
      )
      try await capture("night")
      p.send("prefs", #"{"theme":"auto","side":true}"#)
      try await until("Automatic appearance") { p.window.appearance == nil }
      let pdf = temp.appendingPathComponent("test.pdf")
      let html = temp.appendingPathComponent("test.html")
      for file in [pdf, html] where FileManager.default.fileExists(atPath: file.path) {
        try FileManager.default.removeItem(at: file)
      }
      p.act("pdf")
      try await until("PDF export") {
        p.printView == nil && FileManager.default.fileExists(atPath: pdf.path)
      }
      guard let doc = PDFDocument(url: pdf), (1...8).contains(doc.pageCount),
        (0..<doc.pageCount).allSatisfy({ !(doc.page(at: $0)?.string ?? "").isEmpty })
      else { throw TestFailure.check("PDF pages") }
      p.act("html")
      try await until("Offline HTML export") {
        guard let data = try? String(contentsOf: html, encoding: .utf8) else { return false }
        return data.contains("data:image/svg+xml;base64,")
          && data.contains("data:font/woff2;base64,") && !data.contains("<script")
      }
      p.act("mode1")
      try await until("Live editor") {
        try await js("return document.querySelectorAll('.previewWidget').length>1") as? Bool == true
      }
      p.act("mode2")
      p.act("top")
      try await until("Source mode") {
        try await js("return document.querySelector('.cm-content').innerText.includes('# 湖上手记')")
          as? Bool == true
      }
      let sample = temp.appendingPathComponent("roundtrip.md")
      let src = "\u{feff}中文示例\r\n\r\n## 标题\r\n\r\n段落 **加粗**\r\n"
      try src.write(to: sample, atomically: true, encoding: .utf8)
      p.open(sample)
      p.act("mode1")
      try await until("Open editable sample") { p.mode == 1 && p.content.hasPrefix("中文示例") }
      p.act("bold")
      try await until("Native formatting command") { p.changed }
      guard p.save(false) else { throw TestFailure.check("Save") }
      let saved = String(decoding: try Data(contentsOf: sample), as: UTF8.self)
      guard saved == src.replacingOccurrences(of: "中文示例", with: "****中文示例") else {
        throw TestFailure.check("BOM and CRLF")
      }
      p.act("undo")
      try await until("Undo") { p.changed && p.content.hasPrefix("中文示例") }
      try "文稿已更新".write(to: sample, atomically: true, encoding: .utf8)
      p.watch()
      guard p.conflicted, p.content.hasPrefix("中文示例") else { throw TestFailure.check("Conflict") }
      p.load(sample)
      try await pause()
      try "自动更新".write(to: sample, atomically: true, encoding: .utf8)
      p.watch()
      guard p.content == "自动更新" else { throw TestFailure.check("Auto-reload") }
      print("PASS UTF-8 BOM, CRLF, conflict detection and external refresh")
      prefs.removePersistentDomain(forName: testSuite)
      exit(0)
    } catch {
      print(error)
      exit(1)
    }
  }
}
