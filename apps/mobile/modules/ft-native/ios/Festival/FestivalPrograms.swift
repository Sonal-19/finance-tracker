import SwiftUI

/**
 What each festival show schedules (FestivalKit.swift runs it): the same
 programmes, timings and colours as the web's `festival-scene/programmes.ts`.
 Every piece is added at the start with a negative age.
 */
private let GOLD = ["#fff3b0", "#ffd166", "#f4a259"].map { fxHex($0) }
private let CONFETTI = ["#ffd166", "#ff4d6d", "#4cc9f0", "#c77dff", "#80ed99", "#ff9f1c"].map { fxHex($0) }
private let HOLI = ["#ff2e93", "#ffd400", "#00c853", "#2979ff", "#aa00ff", "#ff6d00"].map { fxHex($0) }

private func shells(_ list: [[String]]) -> [[Color]] { list.map { $0.map { fxHex($0) } } }

/** A rocket from below the bottom edge to a point in the sky. */
private func rocket(_ s: FestivalShow, _ delay: Double, _ shells: [[Color]], big: Bool = false) {
  let x = fxRand(s.width * 0.1, s.width * 0.9)
  let tx = x + fxRand(-0.08, 0.08) * s.width
  let ty = fxRand(s.height * 0.08, s.height * (big ? 0.3 : 0.45))
  let y = s.height + 10
  let ttl = min(1.1, max(0.6, (y - ty) / 750))
  s.add(FestivalParticle(kind: .rocket, x: x, y: y, vx: (tx - x) / ttl, vy: (ty - y) / ttl, age: -delay, ttl: ttl,
                         size: 2.2 * s.unit, color: fxHex("#fff1c1"), colors: fxPick(shells), big: big ? 1.4 : 1))
}

/** Paper strips (or powder) fired up and inwards from a bottom corner. */
private func cannon(_ s: FestivalShow, left: Bool, _ count: Int, _ delay: Double, _ colors: [Color], powder: Bool = false) {
  let u = s.unit
  for _ in 0..<count {
    let a = -Double.pi / 2 + (left ? 1 : -1) * fxRand(0.12, 0.6)
    let v = fxRand(520, 900) * u * min(1.3, s.height / 700) * (powder ? 0.8 : 1)
    s.add(FestivalParticle(
      kind: powder ? .spark : .confetti, x: left ? -5 : s.width + 5, y: s.height + 5,
      vx: cos(a) * v, vy: sin(a) * v, age: -delay - fxRand(0, 0.15),
      ttl: powder ? fxRand(1.4, 2) : fxRand(2.2, 3),
      size: powder ? fxRand(2.5, 4.5) * u : fxRand(6, 10) * u, color: fxPick(colors),
      rot: fxRand(0, 6.3), vr: fxRand(-12, 12), drag: powder ? 0.3 : 0.25, gravity: (powder ? 380 : 420) * u))
  }
}

private func newYear(_ year: Int) -> FestivalLook {
  let sh = shells([
    ["#ffd166", "#ff9f1c", "#ffffff"], ["#ff4d6d", "#ffd6e0", "#ffd166"],
    ["#4cc9f0", "#caf0f8", "#ffffff"], ["#c77dff", "#ff4d6d", "#ffd166"],
    ["#80ed99", "#4cc9f0", "#ffffff"],
  ])
  return FestivalLook(
    sky: [fxHex("#06081e", 0.9), fxHex("#200e3a", 0.78)],
    banner: FestivalBanner(small: "Happy New Year", big: String(year), smallColor: fxHex("#fff7e0"),
                           fill: GOLD, glow: fxHex("#ffbe46", 0.75)),
    programme: { s in
      for i in 0..<16 { rocket(s, 0.25 + Double(i) * 0.32 + fxRand(0, 0.12), sh, big: i % 4 == 3) }
      for i in 0..<4 { rocket(s, 4.9 + Double(i) * 0.08, sh, big: true) }
      cannon(s, left: true, 55, 0.9, CONFETTI)
      cannon(s, left: false, 55, 0.95, CONFETTI)
      cannon(s, left: true, 35, 3.6, CONFETTI)
      cannon(s, left: false, 35, 3.65, CONFETTI)
    })
}

private let diwali = FestivalLook(
  sky: [fxHex("#180802", 0.9), fxHex("#461606", 0.8)],
  banner: FestivalBanner(small: "Happy", big: "Diwali", smallColor: fxHex("#fff1d6"),
                         fill: GOLD, glow: fxHex("#ff9628", 0.8)),
  programme: { s in
    let sh = shells([
      ["#ffb300", "#ff7a00", "#fff3c4"], ["#e11d48", "#ffb300", "#ffffff"],
      ["#d946ef", "#ff7a00", "#ffd166"], ["#ffd166", "#ffffff", "#ff9f1c"],
    ])
    let ground = s.height * 0.86
    // A row of diyas along the bottom, lit one after another.
    let n = min(14, max(5, Int((s.width / 64).rounded())))
    for i in 0..<n {
      s.add(FestivalParticle(kind: .diya, x: (Double(i) + 0.5) * s.width / Double(n), y: ground,
                             age: -0.1 - Double(i) * 0.07, ttl: FX_SHOW + 0.6, size: 12 * s.unit, rot: fxRand(0, 6)))
    }
    // Flower pots (anar): fountains of sparks between them.
    let sparks = ["#ffd166", "#fff3c4", "#ff9f1c", "#ffffff"].map { fxHex($0) }
    for (fx, at) in [(0.5, 0.6), (0.22, 1.2), (0.78, 1.2), (0.36, 3.8), (0.64, 3.8)] {
      s.add(FestivalParticle(kind: .fountain, x: s.width * fx, y: ground - 6 * s.unit, age: -at, ttl: 2, colors: sparks))
    }
    for i in 0..<12 { rocket(s, 0.4 + Double(i) * 0.4 + fxRand(0, 0.12), sh, big: i % 4 == 3) }
    for i in 0..<3 { rocket(s, 4.9 + Double(i) * 0.1, sh, big: true) }
  })

private let holi = FestivalLook(
  sky: nil,
  banner: FestivalBanner(small: "Happy", big: "Holi", smallColor: fxHex("#ff2e93"),
                         fill: ["#ff2e93", "#ff9f1c", "#ffd400", "#00c853", "#2979ff", "#aa00ff"].map { fxHex($0) },
                         across: true, glow: Color.white.opacity(0.95)),
  programme: { s in
    let u = s.unit
    // Clouds of gulal bursting all over the screen.
    for i in 0..<18 {
      let x = fxRand(s.width * 0.05, s.width * 0.95)
      let y = fxRand(s.height * 0.08, s.height * 0.92)
      let color = fxPick(HOLI)
      let delay = 0.15 + Double(i) * 0.3 + fxRand(0, 0.1)
      s.add(FestivalParticle(kind: .puff, x: x, y: y, age: -delay, ttl: fxRand(1.4, 1.9), size: fxRand(80, 140) * u, color: color))
      for _ in 0..<22 {
        let a = fxRand(0, .pi * 2)
        let v = fxRand(150, 380) * u
        s.add(FestivalParticle(kind: .spark, x: x, y: y, vx: cos(a) * v, vy: sin(a) * v, age: -delay,
                               ttl: fxRand(0.6, 1.1), size: fxRand(2, 4) * u, color: color, drag: 0.05, gravity: 220 * u))
      }
    }
    // Handfuls of powder thrown up from both corners.
    cannon(s, left: true, 60, 0.7, HOLI, powder: true)
    cannon(s, left: false, 60, 0.75, HOLI, powder: true)
    cannon(s, left: true, 45, 3.3, HOLI, powder: true)
    cannon(s, left: false, 45, 3.35, HOLI, powder: true)
  })

private let eid = FestivalLook(
  sky: [fxHex("#02101e", 0.9), fxHex("#062e2e", 0.8)],
  banner: FestivalBanner(small: "Eid", big: "Mubarak", smallColor: fxHex("#fff6d5"),
                         fill: GOLD, glow: fxHex("#f5c542", 0.75)),
  programme: { s in
    let sh = shells([
      ["#d4a017", "#f5c542", "#fff6d5"], ["#16a34a", "#f5c542", "#ffffff"], ["#0f766e", "#d4a017", "#f5c542"],
    ])
    s.add(FestivalParticle(kind: .moon, x: s.width * 0.74, y: s.height * 0.16, age: -0.2, ttl: FX_SHOW + 0.6,
                           size: min(64, s.width * 0.15)))
    // Stars twinkling in and out across the sky.
    let stars = ["#fff6d5", "#f5c542", "#ffffff"].map { fxHex($0) }
    for _ in 0..<45 {
      s.add(FestivalParticle(kind: .star, x: fxRand(0, s.width), y: fxRand(s.height * 0.03, s.height * 0.62),
                             age: -fxRand(0, FX_SHOW - 1.5), ttl: fxRand(1.5, 3.5), size: fxRand(1.5, 4) * s.unit,
                             color: fxPick(stars), rot: fxRand(0, .pi), big: fxRand(0, 6)))
    }
    for i in 0..<9 { rocket(s, 0.5 + Double(i) * 0.55 + fxRand(0, 0.12), sh, big: i % 3 == 2) }
  })

/** The show for a theme from `$/lib/utils/festivals`; New Year otherwise. */
func lookFor(_ theme: String, year: Int) -> FestivalLook {
  switch theme {
  case "diwali": return diwali
  case "holi": return holi
  case "eid": return eid
  default: return newYear(year)
  }
}
