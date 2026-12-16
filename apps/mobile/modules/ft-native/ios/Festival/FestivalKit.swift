import SwiftUI
import UIKit

/**
 The festival shows (web System config → New Year / Diwali / Holi / Eid
 scene), drawn natively over the whole app: a SwiftUI `Canvas` in a
 `TimelineView(.animation)`, laid on top of the app's own window (under
 menus, sheets and alerts that open later); touches go straight through.

 About 8 seconds each: the festival's programme (FestivalPrograms.swift)
 under an optional night sky, with its banner in the middle. The same shows
 as the web's `components/festival-scene/` and Android's FestivalKit.kt;
 drawing is in FestivalDraw.swift.
 */
enum FestivalKit {
  private static var host: UIViewController?
  private static var show: FestivalShow?

  private static var scene: UIWindowScene? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first
  }

  static func play(theme: String, year: Int, force: Bool) {
    if !force && UIAccessibility.isReduceMotionEnabled { return }
    guard let scene, let w = appWindow(scene) else { return }
    // A show still fading out (the scene just changed) makes way at once.
    remove()
    let s = FestivalShow(size: scene.screen.bounds.size, look: lookFor(theme, year: year))
    let h = UIHostingController(rootView: FestivalCanvas(show: s) {
      FestivalKit.finish(s)
    })
    h.view.backgroundColor = .clear
    h.view.isUserInteractionEnabled = false
    h.view.accessibilityElementsHidden = true
    h.view.frame = w.bounds
    h.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    // The app window's top view: over the screens, tab bar and "+", under
    // whatever UIKit presents later (menus, sheets, alerts). Only the view:
    // made a child of the root controller while sitting in the window
    // itself, UIKit throws (the hierarchy is inconsistent) and the app dies.
    w.addSubview(h.view)
    host = h
    show = s
    SceneTune.play(theme)
  }

  /** Fades it out early (leaving Home). */
  static func stop() {
    show?.stop()
    SceneTune.stop()
  }

  private static func finish(_ s: FestivalShow) {
    guard show === s else { return }
    SceneTune.stop()
    remove()
  }

  private static func remove() {
    host?.view.removeFromSuperview()
    host = nil
    show = nil
  }
}

private struct FestivalCanvas: View {
  let show: FestivalShow
  let onDone: () -> Void

  var body: some View {
    TimelineView(.animation) { timeline in
      Canvas(rendersAsynchronously: false) { ctx, size in
        show.step(to: timeline.date)
        show.draw(in: &ctx, size: size)
        if show.done { DispatchQueue.main.async(execute: onDone) }
      }
    }
    .ignoresSafeArea()
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

// MARK: - Model

enum FestivalKind { case streak, spark, confetti, rocket, glitter, puff, star, diya, moon, fountain }

struct FestivalParticle {
  var kind: FestivalKind
  var x: Double
  var y: Double
  var vx = 0.0
  var vy = 0.0
  /** Seconds lived; negative while waiting to start. */
  var age = 0.0
  var ttl = 1.0
  var size = 2.0
  var color: Color = .white
  var rot = 0.0
  var vr = 0.0
  /** Velocity kept per second (0...1); 1 = no drag. */
  var drag = 1.0
  var gravity = 0.0
  /** Rockets: the shell's colours (burst where they end, `big` its size);
   fountains: the colours of the sparks they throw; stars: `big` = phase. */
  var colors: [Color]? = nil
  var big = 1.0
}

struct FestivalBanner {
  var small: String
  var big: String
  var smallColor: Color
  /** The big line's gradient: top to bottom, or left to right if `across`. */
  var fill: [Color]
  var across = false
  var glow: Color
}

struct FestivalLook {
  /** A night sky dimmed over the app (top, bottom), or none. */
  var sky: [Color]?
  var banner: FestivalBanner
  var programme: (FestivalShow) -> Void
}

func fxHex(_ s: String, _ alpha: Double = 1) -> Color {
  var v: UInt64 = 0
  Scanner(string: s.replacingOccurrences(of: "#", with: "")).scanHexInt64(&v)
  return Color(
    red: Double((v >> 16) & 0xFF) / 255,
    green: Double((v >> 8) & 0xFF) / 255,
    blue: Double(v & 0xFF) / 255).opacity(alpha)
}

func fxRand(_ a: Double, _ b: Double) -> Double { Double.random(in: a..<b) }
func fxPick<T>(_ list: [T]) -> T { list[Int.random(in: 0..<list.count)] }
func fxRamp(_ t: Double, _ a: Double, _ b: Double) -> Double { min(1, max(0, (t - a) / (b - a))) }

/** When the sky starts to clear; the last pieces fade by FX_SHOW + 1. */
let FX_SHOW = 6.6
let FX_BANNER_IN = 1.1
let FX_BANNER_OUT = 5.6
private let MAX_PARTICLES = 1100
private let TRAIL = fxHex("#ffd9a0")
private let GLITTER = fxHex("#fff6d5")

// MARK: - Show

final class FestivalShow {
  let width: Double
  let height: Double
  let look: FestivalLook
  private(set) var particles: [FestivalParticle] = []
  private var born: [FestivalParticle] = []
  private(set) var clock = 0.0
  private var last: Date?
  /** Wall-clock start: a frame advances the show 0.05 s at most, so on a
   struggling phone it would crawl on for minutes; this ends it anyway. */
  private var startedAt: Date?
  private var stopAt: Double?
  private(set) var done = false

  /** Scale with the screen so a piece reads the same on every phone. */
  let unit: Double

  init(size: CGSize, look: FestivalLook) {
    width = size.width
    height = size.height
    unit = min(1.6, max(0.85, min(size.width, size.height) / 420))
    self.look = look
    look.programme(self)
    particles = born
    born = []
  }

  func stop() { if stopAt == nil { stopAt = clock } }

  func add(_ p: FestivalParticle) {
    if particles.count + born.count < MAX_PARTICLES { born.append(p) }
  }

  /** A firework shell: a ring of streaks, slow embers, then glitter. */
  private func burst(_ x: Double, _ y: Double, _ colors: [Color], scale: Double) {
    let u = unit * scale
    let count = Int((34 * min(1.3, scale + 0.15)).rounded())
    let offset = fxRand(0, .pi * 2)
    for i in 0..<count {
      let a = offset + Double(i) / Double(count) * .pi * 2 + fxRand(-0.06, 0.06)
      let s = 290 * u * fxRand(0.75, 1.05)
      add(FestivalParticle(kind: .streak, x: x, y: y, vx: cos(a) * s, vy: sin(a) * s, ttl: fxRand(0.8, 1.05),
                           size: fxRand(2, 3) * unit, color: fxPick(colors), drag: 0.05, gravity: 70 * u))
    }
    for _ in 0..<(count / 2) {
      let a = fxRand(0, .pi * 2)
      let s = 250 * u * fxRand(0.1, 0.55)
      add(FestivalParticle(kind: .spark, x: x, y: y, vx: cos(a) * s, vy: sin(a) * s, ttl: fxRand(0.8, 1.4),
                           size: fxRand(1.2, 2.2) * unit, color: fxPick(colors), drag: 0.08, gravity: 90 * u))
    }
    for _ in 0..<10 {
      let a = fxRand(0, .pi * 2)
      let d = fxRand(40, 110) * u
      add(FestivalParticle(kind: .glitter, x: x + cos(a) * d, y: y + sin(a) * d, age: -fxRand(0.55, 0.9),
                           ttl: fxRand(0.5, 0.9), size: fxRand(1, 1.8) * unit, color: GLITTER, gravity: 30))
    }
  }

  /** What moving pieces leave behind each frame. */
  private func emit(_ p: FestivalParticle) {
    if p.kind == .rocket && Double.random(in: 0..<1) < 0.7 {
      add(FestivalParticle(kind: .spark, x: p.x, y: p.y, vx: fxRand(-20, 20), vy: fxRand(10, 50),
                           ttl: fxRand(0.25, 0.45), size: fxRand(0.8, 1.5) * unit, color: TRAIL, gravity: 60))
    }
    if p.kind == .fountain, let colors = p.colors {
      for _ in 0..<2 {
        add(FestivalParticle(kind: .spark, x: p.x + fxRand(-3, 3), y: p.y, vx: fxRand(-70, 70) * unit,
                             vy: -fxRand(380, 560) * unit, ttl: fxRand(0.7, 1.1), size: fxRand(1.2, 2.4) * unit,
                             color: fxPick(colors), drag: 0.3, gravity: 520 * unit))
      }
    }
  }

  var fadeOut: Double { stopAt.map { 1 - fxRamp(clock, $0, $0 + 0.4) } ?? 1 }

  func step(to now: Date) {
    let dt = min(0.05, max(0, now.timeIntervalSince(last ?? now)))
    last = now
    if startedAt == nil { startedAt = now }
    if let startedAt, now.timeIntervalSince(startedAt) > FX_SHOW + 2 { stop() }
    clock += dt
    var kept: [FestivalParticle] = []
    kept.reserveCapacity(particles.count)
    for var p in particles {
      p.age += dt
      if p.age < 0 { kept.append(p); continue }
      if p.age >= p.ttl {
        if p.kind == .rocket, let shell = p.colors { burst(p.x, p.y, shell, scale: p.big) }
        continue
      }
      let keep = pow(p.drag, dt)
      p.vx *= keep
      p.vy = p.vy * keep + p.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt
      emit(p)
      kept.append(p)
    }
    particles = kept + born
    born = []
    if fadeOut <= 0 || (clock > FX_SHOW + 1 && particles.isEmpty) { done = true }
  }
}
