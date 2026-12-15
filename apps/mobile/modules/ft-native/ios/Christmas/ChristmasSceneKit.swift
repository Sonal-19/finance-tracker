import SceneKit
import UIKit

/**
 Christmas scene (System Config → Christmas Scene): two real 3D Christmas
 trees rise from the bottom corners of Home, one on each side, wrapped
 gifts pop up between them, everything idles for a few seconds (the trees
 turn and rock, the fairy lights twinkle), then it all sinks back down out
 of sight. Snow crystals fall the whole time, and Santa flies across in his
 sleigh pulled by two reindeer, stopping over the middle to wave
 (SantaKit.swift). SceneKit with physically based materials (metal
 ornaments, glossy wrapping, glowing lights) in a transparent pass-through
 window above the app; touches go straight through. The window exists only
 while the scene plays.

 Same timeline as the website's `components/christmas-scene/scene.ts` and
 the Android ChristmasSceneKit.kt.
 */
enum ChristmasSceneKit {
  private static var window: UIWindow?
  private static var view: SCNView?
  private static var playing: TreeScene?

  private static var scene: UIWindowScene? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first
  }

  static func play(force: Bool) {
    if !force && UIAccessibility.isReduceMotionEnabled { return }
    if playing != nil { return }
    guard let scene else { return }

    let w = SceneWindow(windowScene: scene)
    // Over the app and its tab bar, under alerts.
    w.windowLevel = .normal + 1
    w.backgroundColor = .clear
    w.isUserInteractionEnabled = false
    let vc = UIViewController()
    vc.view.backgroundColor = .clear
    vc.view.isUserInteractionEnabled = false

    let v = SCNView(frame: scene.screen.bounds, options: [
      SCNView.Option.preferredRenderingAPI.rawValue: SCNRenderingAPI.metal.rawValue,
    ])
    v.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    v.backgroundColor = .clear
    v.isOpaque = false
    v.isUserInteractionEnabled = false
    v.antialiasingMode = .multisampling4X
    v.preferredFramesPerSecond = 60
    v.rendersContinuously = true
    v.isAccessibilityElement = false
    v.accessibilityElementsHidden = true

    let r = TreeScene(size: scene.screen.bounds.size)
    r.onDone = { ChristmasSceneKit.finish() }
    v.scene = r.scene
    v.pointOfView = r.camera
    v.delegate = r
    vc.view.addSubview(v)
    w.rootViewController = vc
    w.isHidden = false
    v.alpha = 0
    UIView.animate(withDuration: 0.5) { v.alpha = 1 }

    window = w
    view = v
    playing = r
    ChristmasTune.play()
  }

  /** Fades it out early: Home left or the app went to the background. */
  static func stop() {
    guard let v = view else { return }
    ChristmasTune.stop()
    playing?.onDone = nil
    UIView.animate(withDuration: 0.45, animations: { v.alpha = 0 }) { _ in
      finish()
    }
  }

  private static func finish() {
    ChristmasTune.stop()
    view?.delegate = nil
    view?.scene = nil
    view?.removeFromSuperview()
    window?.isHidden = true
    window = nil
    view = nil
    playing = nil
  }
}

private final class SceneWindow: UIWindow {
  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? { nil }
}

// MARK: - The scene

// The timeline, in seconds (same on every platform).
/** Left tree starts rising; the right one follows. */
private let treeIn: [Double] = [0.15, 0.4]
private let treeInFor = 1.2
/** First gift pops up; the rest follow, from the middle outwards. */
private let giftIn = 1.05
private let giftStep = 0.16
private let giftInFor = 0.75
/** Everything goes back down from here (gone about 1.5 s later). */
private let outAt = 7.4

private func rand(_ a: Double, _ b: Double) -> Double { Double.random(in: a..<b) }

private func color(_ hex: UInt32) -> UIColor {
  UIColor(
    red: CGFloat((hex >> 16) & 0xff) / 255,
    green: CGFloat((hex >> 8) & 0xff) / 255,
    blue: CGFloat(hex & 0xff) / 255,
    alpha: 1)
}

private func pbr(_ hex: UInt32, metal: CGFloat, rough: CGFloat) -> SCNMaterial {
  let m = SCNMaterial()
  m.lightingModel = .physicallyBased
  m.diffuse.contents = color(hex)
  m.metalness.contents = metal
  m.roughness.contents = rough
  return m
}

private struct Actor {
  let node: SCNNode
  let tree: Bool
  /** -1 left, 1 right (trees). */
  let side: Double
  let index: Int
  let x: Double
  let z: Double
  /** Resting height, and how far below the screen it starts and ends. */
  let restY: Double
  let hideY: Double
  let inAt: Double
  let inFor: Double
  let outAt: Double
  let outFor: Double
  let yaw: Double
  let tumble: SIMD3<Double>
}

private final class TreeScene: NSObject, SCNSceneRendererDelegate {
  let scene = SCNScene()
  let camera = SCNNode()
  var onDone: (() -> Void)?

  private var trees: [SCNNode] = []
  private var gifts: [SCNNode] = []
  private var bulbs: [SCNMaterial] = []
  private var actors: [Actor] = []
  private let snow = SCNParticleSystem()
  private let santa = SantaTeam()
  /** Santa's sleigh flies at this depth. */
  private let santaZ = -2.0
  private var start: TimeInterval?
  private var done = false
  private let halfW: Double
  private let halfH: Double
  private let camZ: Double
  private let small: Bool

  init(size: CGSize) {
    let aspect = Double(size.width / max(size.height, 1))
    small = size.width < 640
    camZ = small ? 40 : 34
    let fov = 35.0
    halfH = tan(fov / 2 * .pi / 180) * camZ
    halfW = halfH * aspect
    super.init()

    scene.background.contents = UIColor.clear
    scene.lightingEnvironment.contents = Self.environment()
    scene.lightingEnvironment.intensity = 0.8

    let cam = SCNCamera()
    cam.fieldOfView = fov
    cam.projectionDirection = .vertical
    cam.zNear = 0.1
    cam.zFar = 200
    // No HDR / bloom: over a white screen it washed the colours out and
    // turned every snowflake into a glowing blob.
    cam.wantsHDR = false
    camera.camera = cam
    camera.position = SCNVector3(0, 0, Float(camZ))
    scene.rootNode.addChildNode(camera)

    let key = SCNLight()
    key.type = .directional
    key.color = color(0xfff1d6)
    key.intensity = 950
    let keyNode = SCNNode()
    keyNode.light = key
    keyNode.position = SCNVector3(6, 10, 12)
    keyNode.look(at: SCNVector3(0, 0, 0))
    scene.rootNode.addChildNode(keyNode)

    let rim = SCNLight()
    rim.type = .directional
    rim.color = color(0x9fc4ff)
    rim.intensity = 380
    let rimNode = SCNNode()
    rimNode.light = rim
    rimNode.position = SCNVector3(-8, 4, -6)
    rimNode.look(at: SCNVector3(0, 0, 0))
    scene.rootNode.addChildNode(rimNode)

    let amb = SCNLight()
    amb.type = .ambient
    amb.color = color(0xfff4e0)
    amb.intensity = 160
    let ambNode = SCNNode()
    ambNode.light = amb
    scene.rootNode.addChildNode(ambNode)

    buildKit()
    setUpSnow()
    layOut()
    scene.rootNode.addChildNode(santa.root)
  }

  /** A soft sky-to-ground gradient for reflections on the metal. */
  private static func environment() -> UIImage {
    let size = CGSize(width: 64, height: 32)
    return UIGraphicsImageRenderer(size: size).image { ctx in
      let colors = [color(0xffffff).cgColor, color(0xfff3dc).cgColor,
                    color(0x8a9a8a).cgColor, color(0x2a3a2e).cgColor]
      let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors as CFArray,
                         locations: [0, 0.45, 0.55, 1])!
      ctx.cgContext.drawLinearGradient(g, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])
    }
  }

  /** A six-armed snow crystal with a soft glow, edged in a faint blue so it
   still shows over a white screen. */
  private static func flake() -> UIImage {
    let s = CGSize(width: 64, height: 64)
    return UIGraphicsImageRenderer(size: s).image { ctx in
      let c = ctx.cgContext
      let colors = [UIColor.white.withAlphaComponent(0.9).cgColor,
                    UIColor.white.withAlphaComponent(0.35).cgColor,
                    UIColor.white.withAlphaComponent(0).cgColor]
      let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors as CFArray,
                         locations: [0, 0.3, 1])!
      c.drawRadialGradient(g, startCenter: CGPoint(x: 32, y: 32), startRadius: 0,
                           endCenter: CGPoint(x: 32, y: 32), endRadius: 32, options: [])
      c.translateBy(x: 32, y: 32)
      c.setLineCap(.round)
      func arms(_ width: CGFloat, _ color: UIColor) {
        c.setStrokeColor(color.cgColor)
        c.setLineWidth(width)
        for i in 0..<6 {
          c.saveGState()
          c.rotate(by: CGFloat(i) * .pi / 3)
          c.move(to: .zero)
          c.addLine(to: CGPoint(x: 0, y: -25))
          // Two pairs of branches on each arm.
          for (at, len) in [(10.0, 7.0), (17.0, 5.0)] {
            c.move(to: CGPoint(x: 0, y: -at))
            c.addLine(to: CGPoint(x: -len, y: -at - len))
            c.move(to: CGPoint(x: 0, y: -at))
            c.addLine(to: CGPoint(x: len, y: -at - len))
          }
          c.strokePath()
          c.restoreGState()
        }
      }
      arms(4.5, UIColor(red: 110 / 255, green: 145 / 255, blue: 190 / 255, alpha: 0.55))
      arms(2.5, .white)
      c.setFillColor(UIColor.white.cgColor)
      c.fillEllipse(in: CGRect(x: -3.5, y: -3.5, width: 7, height: 7))
    }
  }

  /** Flakes are born all over the view (so it snows at once, top to
   bottom), fade in and out over their short lives, sway and spin. */
  private func setUpSnow() {
    snow.particleImage = Self.flake()
    snow.birthRate = 0
    snow.birthLocation = .volume
    snow.particleLifeSpan = 4.5
    snow.particleLifeSpanVariation = 1.5
    snow.particleSize = 0.16
    snow.particleSizeVariation = 0.1
    snow.particleColor = color(0xd6e6f8)
    snow.particleVelocity = 2.2
    snow.particleVelocityVariation = 0.9
    snow.emittingDirection = SCNVector3(0, -1, 0)
    snow.spreadingAngle = 14
    snow.acceleration = SCNVector3(0.25, 0, 0)
    snow.particleAngleVariation = 180
    snow.particleAngularVelocity = 30
    snow.particleAngularVelocityVariation = 80
    snow.blendMode = .alpha
    snow.isAffectedByGravity = false
    snow.isLightingEnabled = false
    let fade = CAKeyframeAnimation()
    fade.values = [0, 0.95, 0.95, 0]
    fade.keyTimes = [0, 0.15, 0.8, 1]
    snow.propertyControllers = [.opacity: SCNParticlePropertyController(animation: fade)]
    let volume = SCNBox(width: CGFloat(halfW * 2.6), height: CGFloat(halfH * 2.5), length: 24, chamferRadius: 0)
    snow.emitterShape = volume
    let emitter = SCNNode()
    emitter.position = SCNVector3(0, Float(halfH * 0.1), -2)
    emitter.addParticleSystem(snow)
    scene.rootNode.addChildNode(emitter)
  }

  // MARK: Models

  /** One tier of the tree: a lathe with concave sides and a ruffled hem. */
  private static func tier(radius: Double, height: Double) -> SCNGeometry {
    var profile: [(Double, Double)] = [(0.001, -height * 0.04), (radius * 0.92, -height * 0.05)]
    let steps = 14
    for i in 0...steps {
      let t = Double(i) / Double(steps)
      profile.append((max(radius * pow(1 - t, 1.25), 0.001), t * height))
    }
    let segs = 28
    var verts: [SCNVector3] = []
    var normals: [SCNVector3] = []
    for (j, p) in profile.enumerated() {
      // The profile's slope gives the normal's tilt.
      let prev = profile[max(j - 1, 0)]
      let next = profile[min(j + 1, profile.count - 1)]
      let dr = next.0 - prev.0
      let dy = next.1 - prev.1
      for s in 0...segs {
        let a = Double(s) / Double(segs) * 2 * .pi
        let k = 1 + sin(a * 9) * 0.045
        let r = p.0 * k
        verts.append(SCNVector3(Float(cos(a) * r), Float(p.1), Float(sin(a) * r)))
        let nx = dy * cos(a)
        let nz = dy * sin(a)
        let ny = -dr
        let len = max(sqrt(nx * nx + ny * ny + nz * nz), 1e-6)
        normals.append(SCNVector3(Float(nx / len), Float(ny / len), Float(nz / len)))
      }
    }
    var idx: [Int32] = []
    let row = segs + 1
    for j in 0..<(profile.count - 1) {
      for s in 0..<segs {
        let a = Int32(j * row + s), b = Int32(j * row + s + 1)
        let c = Int32((j + 1) * row + s), d = Int32((j + 1) * row + s + 1)
        idx += [a, c, b, b, c, d]
      }
    }
    let g = SCNGeometry(
      sources: [SCNGeometrySource(vertices: verts), SCNGeometrySource(normals: normals)],
      elements: [SCNGeometryElement(indices: idx, primitiveType: .triangles)])
    return g
  }

  private static func star(outer: CGFloat, inner: CGFloat, depth: CGFloat) -> SCNGeometry {
    let path = UIBezierPath()
    for i in 0..<10 {
      let r = i % 2 == 0 ? outer : inner
      let a = CGFloat(i) / 10 * 2 * .pi + .pi / 2
      let p = CGPoint(x: cos(a) * r, y: sin(a) * r)
      if i == 0 { path.move(to: p) } else { path.addLine(to: p) }
    }
    path.close()
    path.flatness = 0.005
    let s = SCNShape(path: path, extrusionDepth: depth)
    s.chamferRadius = depth * 0.35
    return s
  }

  private func buildKit() {
    let needles = pbr(0x1f7a3a, metal: 0.05, rough: 0.62)
    let needlesDark = pbr(0x165c2c, metal: 0.05, rough: 0.7)
    let snowMat = pbr(0xffffff, metal: 0, rough: 0.9)
    let bark = pbr(0x6b4226, metal: 0, rough: 0.85)
    let potMat = pbr(0xb71c1c, metal: 0.2, rough: 0.35)
    let gold = pbr(0xf6c344, metal: 1, rough: 0.22)
    gold.emission.contents = color(0x7a5200)
    gold.emission.intensity = 0.35
    let ornaments = [0xd62839, 0xf6c344, 0x2b59c3, 0xe5e5e5, 0xb5179e].map {
      pbr(UInt32($0), metal: 0.85, rough: 0.16)
    }
    bulbs = [0xfff1a8, 0xff8a65, 0x8fd3ff, 0xfff1a8].map {
      let m = SCNMaterial()
      m.lightingModel = .constant
      m.diffuse.contents = color(UInt32($0))
      m.emission.contents = color(UInt32($0))
      return m
    }

    let radii = [1.55, 1.2, 0.85]
    let heights = [1.7, 1.5, 1.3]
    let bases = [0.2, 1.25, 2.2]
    let tiers = zip(radii, heights).map { Self.tier(radius: $0, height: $1) }
    let ball = SCNSphere(radius: 0.13)
    ball.segmentCount = 20
    let bulb = SCNSphere(radius: 0.055)
    bulb.segmentCount = 10
    bulb.firstMaterial = bulbs[0]
    let bead = SCNSphere(radius: 0.045)
    bead.segmentCount = 8
    bead.firstMaterial = gold
    let cap = SCNSphere(radius: 0.2)
    cap.segmentCount = 12
    cap.firstMaterial = snowMat
    let trunk = SCNCylinder(radius: 0.25, height: 0.6)
    trunk.firstMaterial = bark
    let pot = SCNCone(topRadius: 0.55, bottomRadius: 0.42, height: 0.55)
    pot.firstMaterial = potMat
    let rimG = SCNTorus(ringRadius: 0.55, pipeRadius: 0.06)
    rimG.firstMaterial = gold
    let starG = Self.star(outer: 0.42, inner: 0.18, depth: 0.12)
    starG.firstMaterial = gold

    func makeTree(snowy: Bool) -> SCNNode {
      let tree = SCNNode()
      let inner = SCNNode()
      func add(_ g: SCNGeometry, _ p: SCNVector3, _ m: SCNMaterial? = nil) -> SCNNode {
        let n = SCNNode(geometry: m == nil ? g : (g.copy() as! SCNGeometry))
        if let m { n.geometry?.firstMaterial = m }
        n.position = p
        inner.addChildNode(n)
        return n
      }
      _ = add(trunk, SCNVector3(0, -0.05, 0))
      _ = add(pot, SCNVector3(0, -0.45, 0))
      _ = add(rimG, SCNVector3(0, -0.18, 0))
      for i in 0..<3 {
        let g = tiers[i].copy() as! SCNGeometry
        g.firstMaterial = i % 2 == 1 ? needlesDark : needles
        _ = add(g, SCNVector3(0, Float(bases[i]), 0))
      }
      func surface(_ tier: Int, _ along: Double, _ angle: Double, _ out: Double) -> SCNVector3 {
        let r = radii[tier] * pow(1 - along, 1.25) * out
        return SCNVector3(Float(cos(angle) * r), Float(bases[tier] + along * heights[tier]),
                          Float(sin(angle) * r))
      }
      for t in 0..<3 {
        let n = [9, 7, 5][t]
        for i in 0..<n {
          let a = Double(i) / Double(n) * 2 * .pi + rand(-0.2, 0.2)
          _ = add(ball, surface(t, rand(0.08, 0.32), a, 1.04), ornaments.randomElement())
        }
        let lights = [14, 11, 8][t]
        for i in 0..<lights {
          let a = Double(i) / Double(lights) * 2 * .pi + rand(-0.15, 0.15)
          _ = add(bulb, surface(t, rand(0.35, 0.75), a, 1.03), bulbs[i % bulbs.count])
        }
        if snowy {
          for _ in 0..<6 {
            let c = add(cap, surface(t, rand(0.02, 0.12), rand(0, 2 * .pi), 0.96))
            c.scale = SCNVector3(1.3, 0.45, 1.1)
          }
        }
      }
      // A bead garland spiralling down the tree.
      for i in 0..<70 {
        let t = Double(i) / 69
        let y = 3.55 - t * 3.3
        let r = 0.25 + t * 1.25
        let a = t * .pi * 2 * 3.2
        _ = add(bead, SCNVector3(Float(cos(a) * r), Float(y), Float(sin(a) * r)))
      }
      _ = add(starG, SCNVector3(0, 3.72, 0))
      // One node with one geometry (an element per material): ~150 parts
      // become a handful of draw calls. Materials stay shared, so the
      // fairy lights still twinkle.
      let flat = inner.flattenedClone()
      // Centred on its middle so it turns about its own heart.
      flat.position = SCNVector3(0, -1.6, 0)
      tree.addChildNode(flat)
      return tree
    }

    let giftColors: [(UInt32, UInt32)] = [
      (0xc62828, 0xf6c344), (0x1b7f3b, 0xf3f3f3), (0x1f4fbf, 0xf6c344),
      (0xf6c344, 0xc62828), (0x7b2cbf, 0xf3f3f3), (0xf3f3f3, 0xd62839),
      (0xe85d04, 0x1b7f3b),
    ]

    func makeGift(_ boxColor: UInt32, _ ribbonColor: UInt32, tall: Bool) -> SCNNode {
      let wrap = pbr(boxColor, metal: 0.08, rough: 0.38)
      wrap.clearCoat.contents = 0.6
      wrap.clearCoatRoughness.contents = 0.25
      let ribbon = pbr(ribbonColor, metal: ribbonColor == 0xf6c344 ? 0.9 : 0.15, rough: 0.25)
      let w: CGFloat = tall ? 1.2 : 1.6
      let h: CGFloat = tall ? 1.7 : 1.2
      let g = SCNNode()
      let box = SCNBox(width: w, height: h, length: w, chamferRadius: 0.09)
      box.firstMaterial = wrap
      g.addChildNode(SCNNode(geometry: box))
      let lid = SCNBox(width: w + 0.12, height: 0.26, length: w + 0.12, chamferRadius: 0.07)
      lid.firstMaterial = wrap
      let lidNode = SCNNode(geometry: lid)
      lidNode.position = SCNVector3(0, Float(h / 2), 0)
      g.addChildNode(lidNode)

      let s1 = SCNBox(width: 0.24, height: h + 0.32, length: w + 0.14, chamferRadius: 0.02)
      s1.firstMaterial = ribbon
      let s1n = SCNNode(geometry: s1)
      s1n.position = SCNVector3(0, 0.04, 0)
      g.addChildNode(s1n)
      let s2 = SCNBox(width: w + 0.14, height: h + 0.32, length: 0.24, chamferRadius: 0.02)
      s2.firstMaterial = ribbon
      let s2n = SCNNode(geometry: s2)
      s2n.position = SCNVector3(0, 0.04, 0)
      g.addChildNode(s2n)

      let topY = Float(h / 2 + 0.2)
      let loop = SCNTorus(ringRadius: 0.26, pipeRadius: 0.075)
      loop.firstMaterial = ribbon
      let tail = SCNBox(width: 0.16, height: 0.5, length: 0.03, chamferRadius: 0.01)
      tail.firstMaterial = ribbon
      for side: Float in [-1, 1] {
        let b = SCNNode(geometry: loop)
        b.position = SCNVector3(side * 0.22, topY + 0.16, 0)
        // Stand the ring up and lean it out, like a bow's loop.
        b.eulerAngles = SCNVector3(.pi / 2, 0, side * 0.55)
        b.scale = SCNVector3(1, 1, 1.15)
        g.addChildNode(b)
        let t = SCNNode(geometry: tail)
        t.position = SCNVector3(side * 0.16, topY + 0.02, 0.18)
        t.eulerAngles = SCNVector3(-1.2, 0, side * 0.6)
        g.addChildNode(t)
      }
      let knot = SCNSphere(radius: 0.13)
      knot.firstMaterial = ribbon
      let k = SCNNode(geometry: knot)
      k.position = SCNVector3(0, topY + 0.08, 0)
      g.addChildNode(k)
      let gift = SCNNode()
      gift.addChildNode(g.flattenedClone())
      gift.scale = SCNVector3(0.85, 0.85, 0.85)
      return gift
    }

    trees = [makeTree(snowy: true), makeTree(snowy: false)]
    gifts = giftColors.enumerated().map { i, c in makeGift(c.0, c.1, tall: i % 3 == 2) }
  }

  // MARK: Motion

  private func clamp01(_ x: Double) -> Double { min(1, max(0, x)) }
  /** Overshoots a little and settles, like a spring. */
  private func outBack(_ x: Double, _ k: Double = 1.5) -> Double {
    let t = clamp01(x) - 1
    return 1 + (k + 1) * t * t * t + k * t * t
  }
  /** Pulls back a touch before it goes. */
  private func inBack(_ x: Double, _ k: Double = 1.4) -> Double {
    let t = clamp01(x)
    return (k + 1) * t * t * t - k * t * t
  }

  // Sizes of the models as built in buildKit(), in their own units.
  // (SceneKit reports an empty bounding box for the flattened meshes.)
  /** Tree: pot bottom at -2.33, star tip at +2.54 (after the -1.6 centring). */
  private let treeBottom = 2.33
  private let treeH = 4.87
  private let treeHalfW = 1.6
  /** Gift i: half its box plus the ribbon below, at the gift's own scale. */
  private func giftBottom(_ i: Int) -> Double {
    ((i % 3 == 2 ? 1.7 : 1.2) / 2 + 0.12) * 0.85
  }

  /** Half the view's height and width at depth z. */
  private func view(at z: Double) -> (h: Double, w: Double) {
    let k = (camZ - z) / camZ
    return (halfH * k, halfW * k)
  }

  /** Two trees in the bottom corners and a row of gifts in front. */
  private func layOut() {
    let tv = view(at: 0)
    let ts = min(tv.h * 2 * 0.38 / treeH, tv.w * 1.05 / treeHalfW)
    for (i, start) in treeIn.enumerated() {
      let side: Double = i == 0 ? -1 : 1
      let node = trees[i].clone()
      node.scale = SCNVector3(Float(ts), Float(ts), Float(ts))
      let restY = -tv.h + treeBottom * ts * 0.94
      node.isHidden = true
      scene.rootNode.addChildNode(node)
      actors.append(Actor(
        node: node, tree: true, side: side, index: i,
        x: side * (tv.w - treeHalfW * ts * 0.62), z: 0,
        restY: restY, hideY: restY - treeH * ts - 2,
        inAt: start, inFor: treeInFor,
        outAt: outAt + 0.35 + Double(i) * 0.15, outFor: 0.95,
        yaw: side * 0.35, tumble: .zero))
    }

    let gz = 3.0
    let gv = view(at: gz)
    let n = gv.w > 12 ? 6 : 4
    let order = gifts.indices.shuffled()
    for i in 0..<n {
      let g = order[i % order.count]
      let template = gifts[g]
      let node = template.clone()
      let gs = ts * rand(0.5, 0.62)
      let base = Double(template.scale.x)
      node.scale = SCNVector3(Float(base * gs), Float(base * gs), Float(base * gs))
      let restY = -gv.h + giftBottom(g) * gs
      let span = gv.w * 0.66
      let x = -span + 2 * span * Double(i) / Double(n - 1) + rand(-0.25, 0.25)
      node.isHidden = true
      scene.rootNode.addChildNode(node)
      actors.append(Actor(
        node: node, tree: false, side: 0, index: i, x: x, z: gz,
        restY: restY, hideY: restY - 2.5 * gs - 2,
        // From the middle outwards, so it reads as one burst.
        inAt: giftIn + abs(Double(i) - Double(n - 1) / 2) * giftStep * 1.6,
        inFor: giftInFor,
        outAt: outAt + Double(i) * 0.06, outFor: 0.55,
        yaw: rand(-0.7, 0.7),
        tumble: SIMD3(rand(-2.2, 2.2), rand(-2, 2), rand(-1.6, 1.6))))
    }
  }

  func renderer(_ renderer: SCNSceneRenderer, updateAtTime time: TimeInterval) {
    if done { return }
    if start == nil { start = time }
    let t = time - (start ?? time)

    for a in actors {
      let inP = clamp01((t - a.inAt) / a.inFor)
      let outP = clamp01((t - a.outAt) / a.outFor)
      let up = outBack(inP, a.tree ? 1.2 : 1.9) * (1 - inBack(outP))
      let n = a.node
      n.isHidden = !(inP > 0 && outP < 1)
      var y = a.hideY + (a.restY - a.hideY) * up
      let di = Double(a.index)
      if a.tree {
        // Spins in from the side, then keeps turning and rocking gently;
        // spins away again on the way down.
        let spinIn = (1 - outBack(inP, 1.2)) * -a.side * 2.2
        let spinOut = inBack(outP) * a.side * 1.6
        n.eulerAngles = SCNVector3(
          Float(sin(t * 0.9 + di) * 0.04),
          Float(a.yaw + spinIn + spinOut + sin(t * 0.7 + di * 2) * 0.32),
          Float(sin(t * 1.1 + di) * 0.035 * (1 - outP)))
      } else {
        // Pops up tumbling and lands square; bobs a little while it waits.
        let loose = 1 - outBack(inP, 1.2) + inBack(outP)
        n.eulerAngles = SCNVector3(
          Float(a.tumble.x * loose + sin(t * 2.2 + di) * 0.05),
          Float(a.yaw + a.tumble.y * loose + sin(t * 0.9 + di) * 0.12),
          Float(a.tumble.z * loose + cos(t * 2 + di) * 0.05))
        y += sin(t * 2.4 + di * 1.3) * 0.06 * up
      }
      n.position = SCNVector3(Float(a.x), Float(y), Float(a.z))
    }

    // Fairy lights twinkle out of step with each other.
    for (i, m) in bulbs.enumerated() {
      m.emission.intensity = CGFloat(1.1 + sin(t * 5 + Double(i) * 1.7) * 0.9)
    }

    // Santa flies across, slows over the middle and waves.
    let sv = view(at: santaZ)
    santa.update(t: t, w: sv.w, h: sv.h, s: SantaTeam.scale(w: sv.w, h: sv.h), z: santaZ)

    // Snow comes in with the trees and goes with them.
    let snowOn = min(clamp01(t / 1), 1 - clamp01((t - outAt) / 1))
    snow.birthRate = CGFloat((small ? 55 : 80) * snowOn)

    if actors.allSatisfy({ t > $0.outAt + $0.outFor }) {
      done = true
      DispatchQueue.main.async { [weak self] in self?.onDone?() }
    }
  }
}
