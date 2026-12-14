import SwiftUI

/** Drawing for the festival shows: the sky, the banner and each kind of
 piece, the same shapes as the web's `festival-scene/draw.ts`. */
extension FestivalShow {
  func draw(in ctx: inout GraphicsContext, size: CGSize) {
    let out = fadeOut
    if let sky = look.sky {
      let a = fxRamp(clock, 0, 0.6) * (1 - fxRamp(clock, FX_SHOW, FX_SHOW + 1)) * out
      if a > 0 {
        var g = ctx
        g.opacity = a
        g.fill(Path(CGRect(origin: .zero, size: size)), with: .linearGradient(
          Gradient(colors: sky), startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
      }
    }
    for p in particles where p.age >= 0 { draw(p, in: ctx, out: out) }
    drawBanner(in: ctx, out: out)
  }

  private func circle(_ x: Double, _ y: Double, _ r: Double) -> Path {
    Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2))
  }

  /** Long-lived pieces (diyas, the moon) fade in and out at their ends. */
  private func lifeFade(_ p: FestivalParticle) -> Double {
    min(1, p.age / 0.4) * min(1, (p.ttl - p.age) / 0.6)
  }

  private func draw(_ p: FestivalParticle, in base: GraphicsContext, out: Double) {
    var g = base
    let t = p.age / p.ttl
    let fade = 1 - t * t
    switch p.kind {
    case .streak, .rocket:
      // Dash length follows speed, so it shrinks as the shell slows.
      let k = p.kind == .rocket ? 0.05 : 0.07
      g.opacity = out * (p.kind == .rocket ? 1 : fade)
      var line = Path()
      line.move(to: CGPoint(x: p.x, y: p.y))
      line.addLine(to: CGPoint(x: p.x - p.vx * k, y: p.y - p.vy * k))
      g.stroke(line, with: .color(p.color), style: StrokeStyle(lineWidth: p.size, lineCap: .round))
    case .spark, .glitter:
      g.opacity = out * fade * (p.kind == .glitter ? fxRand(0, 1) : fxRand(0.6, 1))
      g.fill(circle(p.x, p.y, p.size), with: .color(p.color))
    case .confetti:
      g.opacity = out * min(1, (1 - t) * 4)
      g.translateBy(x: p.x, y: p.y)
      g.rotate(by: .radians(p.rot))
      // Flip around its long side, like a paper strip tumbling.
      g.scaleBy(x: 1, y: max(0.05, abs(cos(p.rot * 1.7))))
      g.fill(Path(CGRect(x: -p.size / 2, y: -p.size / 4, width: p.size, height: p.size / 2)),
             with: .color(p.color))
    case .puff:
      // A cloud of colour powder: grows fast, then thins out.
      let e = 1 - pow(1 - t, 3)
      let r = p.size * (0.35 + 0.9 * e)
      g.opacity = out * (1 - t) * 0.85
      g.fill(circle(p.x, p.y, r), with: .radialGradient(
        Gradient(stops: [.init(color: p.color, location: 0), .init(color: p.color, location: 0.55),
                         .init(color: p.color.opacity(0), location: 1)]),
        center: CGPoint(x: p.x, y: p.y), startRadius: 0, endRadius: r))
    case .star:
      // Twinkle: grow in, shimmer, fade.
      let s = t < 0.2 ? t / 0.2 : 1
      g.opacity = out * fade * (0.65 + 0.35 * sin(p.age * 12 + p.big))
      g.translateBy(x: p.x, y: p.y)
      g.rotate(by: .radians(p.rot))
      var star = Path()
      for i in 0..<8 {
        let rr = i % 2 == 0 ? p.size * s : p.size * s * 0.35
        let a = Double(i) / 8 * .pi * 2
        let pt = CGPoint(x: cos(a) * rr, y: sin(a) * rr)
        if i == 0 { star.move(to: pt) } else { star.addLine(to: pt) }
      }
      star.closeSubpath()
      g.fill(star, with: .color(p.color))
    case .diya:
      g.opacity = out * lifeFade(p)
      drawDiya(p, in: g)
    case .moon:
      g.opacity = out * lifeFade(p)
      drawMoon(p, in: g)
    case .fountain:
      break
    }
  }

  /** A clay lamp: a bowl with a glowing, flickering flame. */
  private func drawDiya(_ p: FestivalParticle, in g: GraphicsContext) {
    let s = p.size
    let x = p.x, y = p.y
    g.fill(circle(x, y - s, s * 3), with: .radialGradient(
      Gradient(colors: [fxHex("#ffc450", 0.55), fxHex("#ff8c00", 0)]),
      center: CGPoint(x: x, y: y - s), startRadius: 0, endRadius: s * 3))
    var bowl = Path()
    bowl.move(to: CGPoint(x: x - s * 1.25, y: y))
    bowl.addQuadCurve(to: CGPoint(x: x + s * 1.25, y: y), control: CGPoint(x: x, y: y + s * 1.4))
    bowl.closeSubpath()
    g.fill(bowl, with: .color(fxHex("#b4441a")))
    g.fill(Path(CGRect(x: x - s * 1.25, y: y - s * 0.12, width: s * 2.5, height: s * 0.24)),
           with: .color(fxHex("#f59e0b")))
    let f = 1 + sin(p.age * 19 + p.rot) * 0.08 + fxRand(0, 0.06)
    let top = y - s * 1.9 * f
    var flame = Path()
    flame.move(to: CGPoint(x: x, y: top))
    flame.addQuadCurve(to: CGPoint(x: x, y: y - s * 0.2), control: CGPoint(x: x + s * 0.55, y: y - s * 0.6))
    flame.addQuadCurve(to: CGPoint(x: x, y: top), control: CGPoint(x: x - s * 0.55, y: y - s * 0.6))
    g.fill(flame, with: .color(fxHex("#ffd166")))
    g.fill(Path(ellipseIn: CGRect(x: x - s * 0.16, y: y - s * 0.92, width: s * 0.32, height: s * 0.64)),
           with: .color(fxHex("#fff6d5")))
  }

  /** A crescent moon with a soft halo: the full disc with a second, offset
   one cut out of it. */
  private func drawMoon(_ p: FestivalParticle, in base: GraphicsContext) {
    let r = p.size
    base.fill(circle(p.x, p.y, r * 2.2), with: .radialGradient(
      Gradient(colors: [fxHex("#ffe696", 0.35), fxHex("#ffe696", 0)]),
      center: CGPoint(x: p.x, y: p.y), startRadius: r * 0.6, endRadius: r * 2.2))
    var g = base
    g.clip(to: circle(p.x + r * 0.45, p.y - r * 0.2, r * 0.85), options: .inverse)
    g.fill(circle(p.x, p.y, r), with: .linearGradient(
      Gradient(colors: [fxHex("#fff3b0"), fxHex("#f5c542")]),
      startPoint: CGPoint(x: p.x - r, y: p.y - r), endPoint: CGPoint(x: p.x + r, y: p.y + r)))
  }

  private func drawBanner(in base: GraphicsContext, out: Double) {
    guard clock >= FX_BANNER_IN else { return }
    let b = look.banner
    let local = clock - FX_BANNER_IN
    let pop = local < 0.35
      ? 1.15 * sin(local / 0.35 * .pi / 2)
      : 1 + 0.15 * max(0, 1 - (local - 0.35) / 0.25)
    let alpha = min(1, local / 0.25) * (1 - fxRamp(clock, FX_BANNER_OUT, FX_BANNER_OUT + 0.6)) * out
    guard alpha > 0 else { return }
    let bigSize = min(130, width * 0.96 / Double(max(4, b.big.count)))
    let smallSize = min(39, width * 0.072)
    var g = base
    g.opacity = alpha
    g.translateBy(x: width / 2, y: height * 0.4)
    g.scaleBy(x: max(pop, 0.01), y: max(pop, 0.01))
    g.addFilter(.shadow(color: b.glow, radius: 11))
    g.draw(
      Text(b.small)
        .font(.system(size: smallSize, weight: .semibold, design: .rounded))
        .foregroundStyle(b.smallColor),
      at: CGPoint(x: 0, y: -bigSize * 0.25 - smallSize))
    // The word as a mask filled by a gradient sized to it: a Text's own
    // gradient spans the whole canvas, so most of a short word got one colour.
    let word = g.resolve(
      Text(verbatim: b.big).font(.system(size: bigSize, weight: .heavy, design: .rounded))
        .foregroundStyle(.white))
    let box = word.measure(in: CGSize(width: CGFloat.infinity, height: .infinity))
    let centre = CGPoint(x: 0, y: bigSize * 0.32)
    let rect = CGRect(x: -box.width / 2, y: centre.y - box.height / 2, width: box.width, height: box.height)
    g.drawLayer { layer in
      layer.draw(word, at: centre)
      layer.blendMode = .sourceIn
      layer.fill(Path(rect), with: .linearGradient(
        Gradient(colors: b.fill),
        startPoint: b.across ? CGPoint(x: rect.minX, y: 0) : CGPoint(x: 0, y: rect.minY),
        endPoint: b.across ? CGPoint(x: rect.maxX, y: 0) : CGPoint(x: 0, y: rect.maxY)))
    }
  }
}
