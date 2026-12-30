import AppKit
import UniformTypeIdentifiers
import WebKit

let app = NSApplication.shared
#if TESTING
  let testSuite = "local.inkpage.tests"
  let prefs = UserDefaults(suiteName: testSuite)!
  prefs.removePersistentDomain(forName: testSuite)
#else
  let prefs = UserDefaults.standard
#endif
let resources = Bundle.main.resourceURL!
let docs = resources.appendingPathComponent("docs")
let fm = FileManager.default
let extensions = ["md", "markdown", "mdown", "mkd", "txt", "mdtxt", "mkdn"]
let builtin = ["初见墨页.md", "湖上手记.md", "快捷键.md"]
let ink = NSColor(srgbRed: 0.115, green: 0.45, blue: 0.408, alpha: 1)
func ordered(_ key: String) -> [String] { prefs.stringArray(forKey: key) ?? [] }
func isGuide(_ u: URL?) -> Bool {
  u?.deletingLastPathComponent().standardizedFileURL.path == docs.standardizedFileURL.path
}
func dialog(_ title: String, _ body: String, _ buttons: [String] = ["好"]) -> Int {
  let a = NSAlert()
  a.messageText = title
  a.informativeText = body
  for b in buttons { a.addButton(withTitle: b) }
  return a.runModal().rawValue - 1000
}
func fileInfo(_ path: String) -> [String: String] {
  let u = URL(fileURLWithPath: path)
  return [
    "path": path, "name": u.lastPathComponent,
    "parent": u.deletingLastPathComponent().lastPathComponent,
  ]
}
func within(_ relative: String, base: URL) -> URL? {
  guard !relative.hasPrefix("/"), !relative.contains("\0"), !relative.contains("://") else {
    return nil
  }
  let dir = base.standardizedFileURL.resolvingSymlinksInPath()
  let dest = dir.appendingPathComponent(relative).standardizedFileURL.resolvingSymlinksInPath()
  return dest.path.hasPrefix(dir.path + "/") ? dest : nil
}
final class Images: NSObject, WKURLSchemeHandler {
  var base: URL?
  func image(_ url: URL) -> (Data, String)? {
    guard let dir = base,
      let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
      let relative = q.first(where: { $0.name == "src" })?.value,
      let u = within(relative, base: dir),
      ["png", "jpg", "jpeg", "gif", "webp", "svg", "heic", "avif", "bmp", "tif", "tiff"].contains(
        u.pathExtension.lowercased()),
      let info = try? u.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey]),
      info.isRegularFile == true, (info.fileSize ?? 0) < 50_000_000,
      let data = try? Data(contentsOf: u)
    else { return nil }
    return (data, UTType(filenameExtension: u.pathExtension)?.preferredMIMEType ?? "image/png")
  }
  func webView(_ webView: WKWebView, start t: WKURLSchemeTask) {
    guard let u = t.request.url, let (data, mime) = image(u) else {
      t.didFailWithError(URLError(.fileDoesNotExist))
      return
    }
    t.didReceive(
      URLResponse(url: u, mimeType: mime, expectedContentLength: data.count, textEncodingName: nil))
    t.didReceive(data)
    t.didFinish()
  }
  func webView(_ webView: WKWebView, stop t: WKURLSchemeTask) {}
}
final class Portal: NSObject, WKScriptMessageHandler {
  weak var owner: Page?
  func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
    guard m.frameInfo.isMainFrame, let p = m.body as? [String: Any], let action = p["a"] as? String
    else { return }
    owner?.receive(action, p["v"])
  }
}
final class PaperWeb: WKWebView {
  weak var host: Page?
  func files(_ sender: NSDraggingInfo) -> [URL] {
    (sender.draggingPasteboard.readObjects(
      forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL]) ?? []
  }
  override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
    files(sender).isEmpty ? super.draggingEntered(sender) : .copy
  }
  override func draggingUpdated(_ sender: NSDraggingInfo) -> NSDragOperation {
    files(sender).isEmpty ? super.draggingUpdated(sender) : .copy
  }
  override func prepareForDragOperation(_ sender: NSDraggingInfo) -> Bool {
    !files(sender).isEmpty || super.prepareForDragOperation(sender)
  }
  override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
    let f = files(sender)
    guard let first = f.first else { return super.performDragOperation(sender) }
    DispatchQueue.main.async { [weak self] in
      self?.host?.open(first)
      f.dropFirst().forEach { manager.show($0) }
    }
    return true
  }
}
final class Page: NSObject, NSWindowDelegate, NSToolbarDelegate, WKNavigationDelegate {
  let window: NSWindow
  let web: PaperWeb
  let images = Images()
  let modeBar = NSSegmentedControl(
    labels: ["阅读", "编辑", "源码"], trackingMode: .selectOne, target: nil, action: nil)
  let titleLabel = NSTextField(labelWithString: "墨页")
  var url: URL?, folder: URL?, disk: Data?, original = "", content = "", fileStamp: Date?,
    timer: Timer?
  var ready = false, changed = false, conflicted = false, mode = 0, groups = Set<String>(),
    allowed = Set<String>()
  var printView: WKWebView?
  var exporting: URL?
  var name: String { url?.lastPathComponent ?? "未命名.md" }
  var displayName: String { isGuide(url) ? String(name.dropLast(3)) : name }
  init(_ location: URL?, empty: Bool = false) {
    let port = Portal()
    let config = WKWebViewConfiguration()
    config.userContentController.add(port, name: "desk")
    config.setURLSchemeHandler(images, forURLScheme: "ink-image")
    config.websiteDataStore = .nonPersistent()
    web = PaperWeb(frame: .zero, configuration: config)
    let usable = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1300, height: 900)
    window = NSWindow(
      contentRect: NSRect(
        x: 0, y: 0, width: min(1170, usable.width - 52), height: min(790, usable.height - 96)),
      styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false
    )
    super.init()
    port.owner = self
    web.host = self
    web.navigationDelegate = self
    web.allowsMagnification = false
    web.allowsBackForwardNavigationGestures = false
    web.registerForDraggedTypes([.fileURL])
    window.isReleasedWhenClosed = false
    window.delegate = self
    window.minSize = NSSize(width: 740, height: 475)
    window.titleVisibility = .hidden
    window.toolbarStyle = .unified
    window.tabbingMode = .disallowed
    window.isRestorable = false
    let tb = NSToolbar(identifier: "InkToolbar")
    tb.delegate = self
    tb.displayMode = .iconOnly
    tb.centeredItemIdentifiers = [.init("title")]
    window.toolbar = tb
    window.contentView = web
    window.center()
    if !manager.pages.isEmpty { window.setFrameTopLeftPoint(manager.cascade()) }
    modeBar.target = self
    modeBar.action = #selector(switchMode(_:))
    modeBar.selectedSegment = 0
    modeBar.setAccessibilityLabel("文稿模式")
    for (i, n) in ["阅读 ⌘1", "实时编辑 ⌘2", "Markdown 源码 ⌘3"].enumerated() {
      modeBar.setToolTip(n, forSegment: i)
      modeBar.setWidth(43, forSegment: i)
    }
    titleLabel.font = .systemFont(ofSize: 13, weight: .semibold)
    titleLabel.lineBreakMode = .byTruncatingMiddle
    titleLabel.maximumNumberOfLines = 1
    titleLabel.alignment = .center
    folder = prefs.string(forKey: "folder").map { URL(fileURLWithPath: $0) }
    if let location, location.hasDirectoryPath { setFolder(location) }
    if empty {
      mode = 1
      refreshTitle()
    } else if !load(
      location?.hasDirectoryPath == false ? location! : docs.appendingPathComponent(builtin[0]))
    {
      _ = load(docs.appendingPathComponent(builtin[0]))
    }
    web.loadFileURL(resources.appendingPathComponent("index.html"), allowingReadAccessTo: resources)
    timer = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { [weak self] _ in
      self?.watch()
    }
  }
  let buttons = [
    "side": ("sidebar.left", "文件侧栏  ⌘\\"), "open": ("folder", "打开文件  ⌘O"),
    "new": ("square.and.pencil", "新建文稿  ⌘N"), "find": ("magnifyingglass", "查找  ⌘F"),
    "toc": ("list.bullet.indent", "文稿目录  ⌘⇧L"), "style": ("textformat.size", "排版与外观  ⌘,"),
    "export": ("square.and.arrow.up", "导出与打印"),
  ]
  func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
    ["side", "open", "new", "*", "title", "*", "mode", "find", "toc", "style", "export"].map {
      $0 == "*" ? .flexibleSpace : .init($0)
    }
  }
  func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
    toolbarDefaultItemIdentifiers(toolbar)
  }
  func toolbar(
    _ toolbar: NSToolbar, itemForItemIdentifier id: NSToolbarItem.Identifier,
    willBeInsertedIntoToolbar flag: Bool
  ) -> NSToolbarItem? {
    let t = NSToolbarItem(itemIdentifier: id)
    let key = id.rawValue
    if key == "mode" {
      t.view = modeBar
      t.label = "文稿模式"
      t.visibilityPriority = .high
    } else if key == "title" {
      t.view = titleLabel
      t.label = "文稿"
      t.visibilityPriority = .low
      t.isBordered = false
    } else if let (symbol, label) = buttons[key] {
      t.image = NSImage(systemSymbolName: symbol, accessibilityDescription: label)
      t.label = label
      t.toolTip = label
      t.target = self
      t.action = #selector(tool(_:))
      t.isBordered = true
    }
    return t
  }
  @objc func switchMode(_ sender: NSSegmentedControl) { send("mode", sender.selectedSegment) }
  @objc func tool(_ sender: NSToolbarItem) { act(sender.itemIdentifier.rawValue) }
  func send(_ a: String, _ v: Any = "") {
    if ready {
      web.callAsyncJavaScript(
        "return window.ink(a,v)", arguments: ["a": a, "v": v], in: nil, in: .page
      ) { result in
        if case .failure(let e) = result { NSLog("墨页 %@", e.localizedDescription) }
      }
    }
  }
  func refreshTitle() {
    changed = content != original
    window.isDocumentEdited = changed
    window.title = displayName
    titleLabel.stringValue =
      (changed ? "●  " : "")
      + (displayName.count > 22
        ? String(displayName.prefix(15)) + "…" + String(displayName.suffix(6)) : displayName)
    titleLabel.toolTip = url?.path ?? "未保存"
    titleLabel.sizeToFit()
    window.representedURL = isGuide(url) ? nil : url
    modeBar.selectedSegment = mode
  }
  func addRecent() {
    guard let u = url, !isGuide(u) else { return }
    var list = ordered("recent").filter { $0 != u.path }
    list.insert(u.path, at: 0)
    prefs.set(Array(list.prefix(35)), forKey: "recent")
    #if !TESTING
      NSDocumentController.shared.noteNewRecentDocumentURL(u)
    #endif
  }
  func stamp(_ u: URL) -> Date? {
    (try? u.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate
  }
  @discardableResult func load(_ u: URL, update: Bool = false) -> Bool {
    guard extensions.contains(u.pathExtension.lowercased()) else {
      _ = dialog("请选择 Markdown 或纯文本文件", u.lastPathComponent)
      return false
    }
    do {
      let info = try u.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey])
      guard info.isRegularFile == true, (info.fileSize ?? 0) <= 24 * 1024 * 1024 else {
        _ = dialog("无法打开此文件", "请使用 24 MB 以内的普通文本文件。")
        return false
      }
      let data = try Data(contentsOf: u)
      guard let str = String(data: data, encoding: .utf8), !str.contains("\0") else {
        _ = dialog("无法读取此文件", "请先将文件转换成 UTF-8 文本。")
        return false
      }
      original = (str.hasPrefix("\u{feff}") ? String(str.dropFirst()) : str).replacingOccurrences(
        of: "\r\n", with: "\n"
      ).replacingOccurrences(of: "\r", with: "\n")
      disk = data
      fileStamp = stamp(u)
      url = u
      images.base = u.deletingLastPathComponent()
      content = original
      conflicted = false
      if !update {
        mode = 0
        addRecent()
      }
      refreshTitle()
      display(update: update)
      return true
    } catch {
      _ = dialog("打开失败", error.localizedDescription)
      return false
    }
  }
  func display(update: Bool = false) {
    guard ready else { return }
    send(
      "load",
      [
        "text": content, "mode": mode, "path": url?.path ?? "", "name": name, "guide": isGuide(url),
        "progress": prefs.double(forKey: "pos." + (url?.path ?? "")), "update": update,
      ] as [String: Any])
    library()
  }
  func watch() {
    guard ready, let u = url, !isGuide(u), !conflicted, window.attachedSheet == nil else { return }
    let mod = stamp(u)
    guard mod != fileStamp else { return }
    if mod != nil, let d = try? Data(contentsOf: u, options: .mappedIfSafe), d == disk {
      fileStamp = mod
      return
    }
    if !changed && mod != nil && load(u, update: true) { return }
    conflicted = true
    send("conflict")
  }
  func open(_ u: URL) {
    if u.hasDirectoryPath {
      setFolder(u)
      return
    }
    if let p = manager.pages.first(where: { $0.url == u && $0 !== self && !isGuide(u) }) {
      p.window.makeKeyAndOrderFront(nil)
      return
    }
    if url == u || !canLeave() { return }
    load(u)
  }
  func canLeave() -> Bool {
    if !changed { return true }
    let answer = dialog("要保存对“\(displayName)”的更改吗？", "关闭后将丢失未保存的修改。", ["保存", "取消", "不保存"])
    return answer == 2 || (answer == 0 && save(false))
  }
  func save(_ copy: Bool) -> Bool {
    var destination = url
    if !copy && !changed && !isGuide(url) && url != nil {
      send("toast", "没有待保存的修改")
      return true
    }
    if !copy, let u = url, !isGuide(u), (try? Data(contentsOf: u)) != disk {
      guard dialog("磁盘上的文件已经变化", "为保留两个版本，请将你的修改另存为新文件。", ["另存为…", "取消"]) == 0 else { return false }
      destination = nil
    }
    if copy || destination == nil || isGuide(destination) {
      let p = NSSavePanel()
      p.title = "保存 Markdown"
      p.nameFieldStringValue = isGuide(url) ? "文稿.md" : name
      p.allowedContentTypes = [UTType(filenameExtension: "md") ?? .plainText, .plainText]
      p.canCreateDirectories = true
      guard p.runModal() == .OK, let chosen = p.url else { return false }
      destination = chosen
    }
    guard let dst = destination, !dst.path.hasPrefix(Bundle.main.bundlePath + "/") else {
      return false
    }
    var str = content
    if let d = disk {
      if d.range(of: Data([13, 10])) != nil {
        str = str.replacingOccurrences(of: "\n", with: "\r\n")
      } else if d.contains(13) {
        str = str.replacingOccurrences(of: "\n", with: "\r")
      }
      if d.starts(with: [0xef, 0xbb, 0xbf]) { str = "\u{feff}" + str }
    }
    do {
      let data = Data(str.utf8)
      if dst == url && (try? Data(contentsOf: dst)) != disk {
        _ = dialog("检测到新的文件版本", "原文件未被覆盖。请另存为其他文件。")
        return false
      }
      try data.write(to: dst, options: .atomic)
      disk = data
      fileStamp = stamp(dst)
      url = dst
      original = content
      images.base = dst.deletingLastPathComponent()
      conflicted = false
      addRecent()
      refreshTitle()
      send("saved", fileInfo(dst.path))
      library()
      return true
    } catch {
      _ = dialog("保存失败", error.localizedDescription)
      return false
    }
  }
  func choose(_ dir: Bool) {
    let p = NSOpenPanel()
    p.canChooseDirectories = dir
    p.canChooseFiles = !dir
    p.allowsMultipleSelection = !dir
    if !dir {
      p.allowedContentTypes = extensions.flatMap {
        UTType.types(tag: $0, tagClass: .filenameExtension, conformingTo: nil)
      }
    }
    p.prompt = dir ? "打开文件夹" : "打开"
    if p.runModal() == .OK, let first = p.urls.first {
      open(first)
      for u in p.urls.dropFirst() { manager.show(u) }
    }
  }
  func setFolder(_ dir: URL?) {
    folder = dir
    prefs.set(dir?.path, forKey: "folder")
    groups.removeAll()
    library()
    send("showSide")
  }
  func library() {
    guard ready else { return }
    let recent = ordered("recent")
    let pins = ordered("pins")
    allowed = Set(recent + pins)
    var rows = [[String: Any]]()
    func list(_ dir: URL, _ depth: Int) {
      guard depth < 14, rows.count < 2500,
        let children = try? fm.contentsOfDirectory(
          at: dir, includingPropertiesForKeys: [.isDirectoryKey, .isSymbolicLinkKey],
          options: [.skipsHiddenFiles, .skipsPackageDescendants])
      else { return }
      for u in children.sorted(by: {
        $0.hasDirectoryPath != $1.hasDirectoryPath
          ? $0.hasDirectoryPath
          : $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending
      }) {
        if rows.count >= 2500 { break }
        if (try? u.resourceValues(forKeys: [.isSymbolicLinkKey]))?.isSymbolicLink != false {
          continue
        }
        if !u.hasDirectoryPath && !extensions.contains(u.pathExtension.lowercased()) { continue }
        allowed.insert(u.path)
        let expanded = groups.contains(u.path)
        rows.append([
          "name": u.lastPathComponent, "path": u.path, "dir": u.hasDirectoryPath, "depth": depth,
          "expanded": expanded,
        ])
        if u.hasDirectoryPath && expanded { list(u, depth + 1) }
      }
    }
    if let d = folder { list(d, 0) }
    send(
      "library",
      [
        "recent": recent.map(fileInfo), "pins": pins.map(fileInfo), "tree": rows,
        "folder": folder?.lastPathComponent ?? "",
        "guides": builtin.map { fileInfo(docs.appendingPathComponent($0).path) },
      ] as [String: Any])
  }
  func act(_ key: String) {
    switch key {
    case "open": choose(false)
    case "folder": choose(true)
    case "new": manager.show(nil, empty: true)
    case "save", "saveAs": _ = save(key == "saveAs")
    case "reveal":
      if let u = url, !isGuide(u) { NSWorkspace.shared.activateFileViewerSelecting([u]) }
    case "guide": open(docs.appendingPathComponent(builtin[0]))
    case "keys": open(docs.appendingPathComponent(builtin[2]))
    case "mode0", "mode1", "mode2": send("mode", Int(key.suffix(1))!)
    case "pdf", "html", "print": send("output", key)
    case "quit": app.terminate(nil)
    default: send(key)
    }
  }
  func receive(_ a: String, _ v: Any?) {
    let s = v as? String ?? ""
    switch a {
    case "ready":
      ready = true
      send("prefs", prefs.string(forKey: "design") ?? "")
      display()
      #if TESTING
        checkPage(self)
      #endif
    case "dirty":
      content = s
      if (content != original) != changed { refreshTitle() }
    case "mode":
      mode = v as? Int ?? 0
      modeBar.selectedSegment = mode
    case "prefs": prefs.set(s, forKey: "design")
    case "theme":
      let appearance: NSAppearance.Name? =
        s == "night" ? .darkAqua : (s == "day" || s == "paper" ? .aqua : nil)
      if window.appearance?.name != appearance {
        window.appearance = appearance.flatMap { NSAppearance(named: $0) }
      }
    case "pos": if let u = url, let r = v as? Double { prefs.set(r, forKey: "pos." + u.path) }
    case "open", "folder", "new", "save", "print", "pdf", "html", "saveAs", "reveal": act(a)
    case "refresh": library()
    case "unset": setFolder(nil)
    case "entry":
      guard
        allowed.contains(s)
          || builtin.contains(where: { docs.appendingPathComponent($0).path == s })
      else { return }
      let u = URL(fileURLWithPath: s)
      if u.hasDirectoryPath {
        if !groups.insert(s).inserted { groups.remove(s) }
        library()
      } else {
        open(u)
      }
    case "pin":
      guard allowed.contains(s) else { return }
      var pins = ordered("pins")
      if pins.contains(s) { pins.removeAll { $0 == s } } else { pins.insert(s, at: 0) }
      prefs.set(pins, forKey: "pins")
      library()
    case "clear":
      prefs.removeObject(forKey: "recent")
      NSDocumentController.shared.clearRecentDocuments(nil)
      library()
    case "link":
      if let u = URL(string: s), ["https", "http", "mailto"].contains(u.scheme?.lowercased() ?? "")
      {
        NSWorkspace.shared.open(u)
      } else if let base = images.base, let u = within(s.removingPercentEncoding ?? s, base: base),
        extensions.contains(u.pathExtension.lowercased())
      {
        open(u)
      } else {
        send("toast", "仅支持网页、邮件及当前目录内的文稿链接")
      }
    case "copy":
      NSPasteboard.general.clearContents()
      NSPasteboard.general.setString(s, forType: .string)
    case "outputReady":
      if let d = v as? [String: String], let html = d["html"], let kind = d["kind"] {
        output(html, kind)
      }
    case "error": NSLog("墨页 JS %@", s)
    default: break
    }
  }
  func output(_ html: String, _ kind: String) {
    if printView != nil {
      send("toast", "上一份文稿还在排版，请稍候")
      return
    }
    var target: URL?
    #if TESTING
      target = URL(fileURLWithPath: CommandLine.arguments[1]).appendingPathComponent("test." + kind)
    #else
      if kind != "print" {
        let p = NSSavePanel()
        p.nameFieldStringValue = (name as NSString).deletingPathExtension + "." + kind
        p.allowedContentTypes = [kind == "pdf" ? .pdf : .html]
        p.prompt = "导出"
        guard p.runModal() == .OK, let dst = p.url else { return }
        target = dst
      }
    #endif
    var final = html
    if let re = try? NSRegularExpression(pattern: "ink-image://asset/[^\"<> ]+") {
      for match in re.matches(in: html, range: NSRange(html.startIndex..., in: html)).reversed() {
        let path = (html as NSString).substring(with: match.range).replacingOccurrences(
          of: "&amp;", with: "&")
        if let u = URL(string: path), let (data, mime) = images.image(u),
          let r = Range(match.range, in: final)
        {
          final.replaceSubrange(r, with: "data:" + mime + ";base64," + data.base64EncodedString())
        }
      }
    }
    if kind == "html", let dst = target {
      do {
        try final.write(to: dst, atomically: true, encoding: .utf8)
        send("toast", "已导出 HTML")
      } catch { _ = dialog("导出失败", error.localizedDescription) }
      return
    }
    exporting = target
    let w = WKWebView(frame: NSRect(x: 0, y: 0, width: 677, height: 1000))
    printView = w
    w.navigationDelegate = self
    w.loadHTMLString(final, baseURL: nil)
  }
  func webView(
    _ w: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    if action.navigationType == .linkActivated {
      decisionHandler(.cancel)
      return
    }
    let u = action.request.url
    decisionHandler(u?.isFileURL == true || u?.scheme == "about" ? .allow : .cancel)
  }
  func webView(_ w: WKWebView, didFinish navigation: WKNavigation!) {
    guard w === printView else { return }
    paginate(w)
  }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    guard webView === web else { return }
    ready = false
    web.reload()
  }
  func windowShouldClose(_ sender: NSWindow) -> Bool { canLeave() }
  func windowWillClose(_ notification: Notification) {
    timer?.invalidate()
    manager.pages.removeAll { $0 === self }
  }
  func windowDidBecomeKey(_ notification: Notification) {
    watch()
    library()
  }
}
final class Manager: NSObject, NSApplicationDelegate {
  var pages = [Page]()
  var current: Page? { pages.first { $0.window.isKeyWindow } ?? pages.last }
  func cascade() -> NSPoint {
    let f = current!.window.frame
    let edge = current!.window.screen?.visibleFrame ?? f
    if f.maxX + 24 > edge.maxX || f.minY - 24 < edge.minY {
      return .init(x: edge.minX + 18, y: edge.maxY - 16)
    }
    return .init(x: f.minX + 24, y: f.maxY - 24)
  }
  func show(_ url: URL?, empty: Bool = false) {
    if let u = url, let p = pages.first(where: { $0.url == u }) {
      p.window.makeKeyAndOrderFront(nil)
      return
    }
    let p = Page(url, empty: empty)
    pages.append(p)
    p.window.makeKeyAndOrderFront(nil)
    app.activate(ignoringOtherApps: true)
  }
  func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }
  func applicationDidFinishLaunching(_ n: Notification) { if pages.isEmpty { show(nil) } }
  func application(_ application: NSApplication, open urls: [URL]) { for u in urls { show(u) } }
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool
  {
    if pages.isEmpty { show(nil) }
    return true
  }
  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    for p in pages where p.changed {
      p.window.makeKeyAndOrderFront(nil)
      if !p.canLeave() { return .terminateCancel }
    }
    return .terminateNow
  }
  @objc func run(_ item: NSMenuItem) {
    guard let key = item.representedObject as? String else { return }
    if key == "new" {
      show(nil, empty: true)
      return
    }
    if current == nil { show(nil) }
    current?.act(key)
  }
  func menu() {
    let top = NSMenu()
    app.mainMenu = top
    func sub(_ text: String) -> NSMenu {
      let m = NSMenu(title: text)
      let i = NSMenuItem()
      i.submenu = m
      top.addItem(i)
      return m
    }
    func add(
      _ m: NSMenu, _ label: String, _ cmd: String, _ key: String = "",
      _ mod: NSEvent.ModifierFlags = .command
    ) {
      let builtinAction = cmd.hasSuffix(":")
      let i = NSMenuItem(
        title: label, action: builtinAction ? NSSelectorFromString(cmd) : #selector(run(_:)),
        keyEquivalent: key)
      i.keyEquivalentModifierMask = mod
      if !builtinAction {
        i.target = self
        i.representedObject = cmd
      }
      m.addItem(i)
    }
    func sep(_ m: NSMenu) { m.addItem(.separator()) }
    let shift: NSEvent.ModifierFlags = [.command, .shift]
    let opt: NSEvent.ModifierFlags = [.command, .option]
    let a = sub("墨页")
    add(a, "关于墨页", "orderFrontStandardAboutPanel:")
    add(a, "排版与外观…", "style", ",")
    sep(a)
    add(a, "隐藏墨页", "hide:", "h")
    add(a, "隐藏其他", "hideOtherApplications:", "h", opt)
    add(a, "全部显示", "unhideAllApplications:")
    sep(a)
    add(a, "退出墨页", "terminate:", "q")
    let f = sub("文件")
    add(f, "新建", "new", "n")
    add(f, "打开…", "open", "o")
    add(f, "打开文件夹…", "folder", "o", shift)
    sep(f)
    add(f, "关闭", "performClose:", "w")
    add(f, "保存", "save", "s")
    add(f, "另存为…", "saveAs", "s", shift)
    add(f, "在访达中显示", "reveal", "r", shift)
    sep(f)
    add(f, "导出为 PDF…", "pdf", "e", shift)
    add(f, "导出为 HTML…", "html")
    add(f, "打印…", "print", "p")
    let e = sub("编辑")
    add(e, "撤销", "undo", "z")
    add(e, "重做", "redo", "z", shift)
    sep(e)
    for (title, cmd, k) in [
      ("剪切", "cut:", "x"), ("拷贝", "copy:", "c"), ("粘贴", "paste:", "v"), ("全选", "selectAll:", "a"),
    ] { add(e, title, cmd, k) }
    sep(e)
    add(e, "查找", "find", "f")
    add(e, "查找下一个", "next", "g")
    add(e, "查找上一个", "prev", "g", shift)
    let b = sub("格式")
    add(b, "粗体", "bold", "b")
    add(b, "斜体", "italic", "i")
    add(b, "删除线", "strike", "x", shift)
    add(b, "高亮", "mark", "m", shift)
    add(b, "行内代码", "code", "e")
    add(b, "插入链接", "link", "k")
    sep(b)
    for i in 1...6 { add(b, "\(i) 级标题", "h\(i)", String(i), opt) }
    add(b, "正文", "h0", "0", opt)
    add(b, "引用", "quote", "q", opt)
    add(b, "无序列表", "bullet", "u", shift)
    add(b, "任务列表", "check", "l", opt)
    add(b, "表格", "table", "t", opt)
    add(b, "代码块", "fence", "c", opt)
    add(b, "公式块", "math", "m", opt)
    let v = sub("显示")
    add(v, "阅读", "mode0", "1")
    add(v, "实时编辑", "mode1", "2")
    add(v, "源码", "mode2", "3")
    sep(v)
    add(v, "文件侧栏", "side", "\\")
    add(v, "文稿目录", "toc", "l", shift)
    add(v, "专注模式", "focus", "f", opt)
    add(v, "打字机模式", "typewriter", "t", shift)
    sep(v)
    add(v, "放大文字", "larger", "=")
    add(v, "缩小文字", "smaller", "-")
    add(v, "实际大小", "reset", "0")
    add(v, "进入全屏幕", "toggleFullScreen:", "f", [.command, .control])
    let w = sub("窗口")
    app.windowsMenu = w
    add(w, "最小化", "performMiniaturize:", "m")
    add(w, "缩放", "performZoom:")
    add(w, "前置全部窗口", "arrangeInFront:")
    let h = sub("帮助")
    add(h, "初见墨页", "guide")
    add(h, "键盘快捷键", "keys", "/", shift)
  }
}
let manager = Manager()
app.setActivationPolicy(.regular)
app.delegate = manager
manager.menu()
app.run()
