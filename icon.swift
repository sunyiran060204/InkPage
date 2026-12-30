import AppKit

let out = CommandLine.arguments[1]
func color(_ hex: Int) -> NSColor {
  NSColor(
    srgbRed: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255,
    blue: CGFloat(hex & 255) / 255, alpha: 1)
}
func rounded(_ x: Int, _ y: Int, _ w: Int, _ h: Int, _ r: CGFloat) -> NSBezierPath {
  NSBezierPath(roundedRect: NSRect(x: x, y: y, width: w, height: h), xRadius: r, yRadius: r)
}
func shape(_ points: [(Int, Int)], _ hex: Int) {
  let path = NSBezierPath()
  for (i, p) in points.enumerated() {
    let pt = NSPoint(x: p.0, y: p.1)
    if i == 0 { path.move(to: pt) } else { path.line(to: pt) }
  }
  path.close()
  color(hex).setFill()
  path.fill()
}
for n in [16, 32, 128, 256, 512] {
  for scale in 1...2 {
    let px = n * scale
    let b = NSBitmapImageRep(
      bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4,
      hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: b)
    let t = NSAffineTransform()
    t.scale(by: CGFloat(px) / 1024)
    t.concat()
    let outer = rounded(100, 100, 824, 824, 188)
    let shadow = NSShadow()
    shadow.shadowBlurRadius = 20
    shadow.shadowOffset = NSSize(width: 0, height: -9)
    shadow.shadowColor = NSColor.black.withAlphaComponent(0.24)
    shadow.set()
    color(0x205347).setFill()
    outer.fill()
    let clear = NSShadow()
    clear.shadowColor = .clear
    clear.set()
    NSGradient(starting: color(0x0e403e), ending: color(0x408e80))!.draw(in: outer, angle: 79)
    shadow.shadowBlurRadius = 28
    shadow.set()
    let page = rounded(262, 208, 500, 612, 56)
    color(0xfff9eb).setFill()
    page.fill()
    clear.set()
    page.addClip()
    color(0xe18358).setFill()
    NSBezierPath(ovalIn: NSRect(x: 524, y: 542, width: 150, height: 150)).fill()
    shape([(230, 345), (403, 612), (573, 415), (759, 554), (780, 170), (238, 170)], 0x98bfb0)
    shape([(240, 506), (380, 451), (536, 313), (765, 489), (780, 170), (238, 170)], 0x499383)
    shape(
      [
        (232, 380), (340, 340), (421, 372), (513, 311), (605, 348), (788, 395), (785, 180),
        (232, 180),
      ], 0x1e625a)
    shape(
      [(276, 240), (391, 262), (584, 258), (720, 288), (762, 250), (762, 200), (262, 200)], 0x174744
    )
    shape([(300, 820), (339, 820), (339, 180), (300, 180)], 0xe8e3d6)
    shape([(396, 820), (472, 820), (472, 669), (434, 707), (396, 669)], 0x194d47)
    NSGraphicsContext.restoreGraphicsState()
    try b.representation(using: .png, properties: [:])!.write(
      to: URL(fileURLWithPath: "\(out)/icon_\(n)x\(n)\(scale==2 ? "@2x" : "").png"))
  }
}
