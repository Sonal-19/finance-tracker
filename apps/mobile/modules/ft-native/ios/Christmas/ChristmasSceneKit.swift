import SceneKit
import UIKit

enum ChristmasSceneKit {
  private static var view: SCNView?
  private static var overlay: GiftTapView?
  private static var playing: TreeScene?

  private static var scene: UIWindowScene? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first
  }

  static func play(force: Bool) {
    if !force && UIAccessibility.isReduceMotionEnabled { return }
    if playing != nil { return }
    guard let scene, let host = appWindow(scene) else { return }

    let taps = GiftTapView(frame: host.bounds)
    taps.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    taps.backgroundColor = .clear
    let v = SCNView(frame: taps.bounds, options: [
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
    taps.isGift = { [weak r] in r?.gift(at: $0) != nil }
    taps.onTap = { [weak r] in
      guard let r, let id = r.gift(at: $0) else { return }
      r.open(id)
      UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }
    let hint = HintLabel()
    r.onSay = { [weak hint] in hint?.say($0) }
    v.scene = r.scene
    v.pointOfView = r.camera
    v.delegate = r
    taps.addSubview(v)
    taps.addSubview(hint)
    host.addSubview(taps)
    v.alpha = 0
    UIView.animate(withDuration: 0.5) { v.alpha = 1 }

    view = v
    overlay = taps
    playing = r
    SceneTune.play("christmas")
  }

  static func stop() {
    guard let all = overlay else { return }
    SceneTune.stop()
    playing?.onDone = nil
    all.isUserInteractionEnabled = false
    UIView.animate(withDuration: 0.45, animations: { all.alpha = 0 }) { _ in
      finish()
    }
  }

  private static func finish() {
    SceneTune.stop()
    view?.delegate = nil
    view?.scene = nil
    overlay?.removeFromSuperview()
    view = nil
    overlay = nil
    playing = nil
  }
}

func appWindow(_ scene: UIWindowScene) -> UIWindow? {
  let normal = scene.windows.filter { $0.windowLevel == .normal && !$0.isHidden }
  return normal.first(where: \.isKeyWindow) ?? normal.first
}

private final class GiftTapView: UIView {
  var isGift: (CGPoint) -> Bool = { _ in false }
  var onTap: (CGPoint) -> Void = { _ in }

  // Touches anywhere but on a gift go on to the app underneath.
  override func point(inside point: CGPoint, with event: UIEvent?) -> Bool { isGift(point) }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
    for t in touches { onTap(t.location(in: self)) }
  }
}

private final class HintLabel: UILabel {
  init() {
    super.init(frame: .zero)
    backgroundColor = color(0xb71c1c)
    textColor = .white
    font = .systemFont(ofSize: 15, weight: .semibold)
    textAlignment = .center
    clipsToBounds = true
    alpha = 0
    isAccessibilityElement = false
  }

  required init?(coder: NSCoder) { nil }

  func say(_ line: String?) {
    if let line, let area = superview?.bounds {
      text = line
      let fit = sizeThatFits(area.size)
      let size = CGSize(width: fit.width + 36, height: fit.height + 18)
      bounds = CGRect(origin: .zero, size: size)
      center = CGPoint(x: area.midX, y: area.height * 0.61)
      layer.cornerRadius = size.height / 2
    }
    UIView.animate(withDuration: 0.3) { self.alpha = line == nil ? 0 : 1 }
  }
}

// MARK: - The scene

private let treeIn: [Double] = [0.15, 0.4]
private let treeInFor = 1.2
private let giftIn = 1.05
private let giftStep = 0.16
private let giftInFor = 0.75
private let outAt = 7.4

private let dropAt: [Double] = [2.4, 3.3, 4.2, 5.1, 6]
private let dropAtNarrow: [Double] = [2.6, 4.2, 5.8]
private let dropFor = 2.4
private let dropsOutAt = 15.0
private let openFor = 2.8
private let dropZ = 6.0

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

private func clamp01(_ x: Double) -> Double { min(1, max(0, x)) }
private func outBack(_ x: Double, _ k: Double = 1.5) -> Double {
  let t = clamp01(x) - 1
  return 1 + (k + 1) * t * t * t + k * t * t
}
private func inBack(_ x: Double, _ k: Double = 1.4) -> Double {
  let t = clamp01(x)
  return (k + 1) * t * t * t - k * t * t
}
private func cube(_ x: Double) -> SCNVector3 { SCNVector3(Float(x), Float(x), Float(x)) }

private final class OpenableGift {
  let node: SCNNode
  var openedAt: Double?
  private let lid: SCNNode?
  private let lidY: Double
  private let surprise: SCNNode
  private let toss: Double = Bool.random() ? 1 : -1

  init(node: SCNNode, surprise: SCNNode) {
    self.node = node
    self.surprise = surprise
    lid = node.childNode(withName: "lid", recursively: true)
    lidY = Double(lid?.position.y ?? 0.6)
    surprise.isHidden = true
    node.addChildNode(surprise)
  }

  func update(_ t: Double) {
    guard let openedAt, t >= openedAt else { return }
    let p = t - openedAt
    if let lid {
      lid.isHidden = p >= 0.9
      lid.position = SCNVector3(Float(toss * p * 3.2), Float(lidY + p * 7 - p * p * 7), Float(p * 0.8))
      lid.simdOrientation = SantaTeam.turn(p * 4, 0, -toss * p * 7)
      lid.scale = cube(max(0.001, 1 - clamp01((p - 0.5) / 0.4)))
    }
    let up = outBack(p / 0.6, 1.8)
    surprise.isHidden = false
    surprise.position = SCNVector3(0, Float(lidY + up * 1.55 + sin(p * 2.6) * 0.08), 0)
    surprise.simdOrientation = SantaTeam.turn(0, p * 2.4, 0)
    surprise.scale = cube(max(0.001, up) * 1.25)
  }
}

private struct Drop {
  let gift: OpenableGift
  let chute: SCNNode
  let at: Double
  let index: Int
  let scale: Double
  let held: Double
  let hang: Double
  let from: SIMD3<Double>
  let to: SIMD3<Double>
  let push: Double
  let hideY: Double
  let yaw: Double
}

private struct Actor {
  let node: SCNNode
  let gift: OpenableGift?
  let tree: Bool
  let side: Double
  let index: Int
  let x: Double
  let z: Double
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
  var onSay: ((String?) -> Void)?

  private var parachute = SCNNode()
  private var surprises: [SCNNode] = []
  private var drops: [Drop] = []
  private let dropTimes: [Double]
  private var dropsOut = dropsOutAt
  private var said: String?
  private let lock = NSLock()
  private var targets: [(id: Int, at: CGPoint, half: CGFloat)] = []
  private var tapped: [Int] = []
  private let size: CGSize

  private var trees: [SCNNode] = []
  private var gifts: [SCNNode] = []
  private var bulbs: [SCNMaterial] = []
  private var actors: [Actor] = []
  private let snow = SCNParticleSystem()
  private let santa = SantaTeam()
  private let santaZ = -2.0
  private var start: TimeInterval?
  private var lastT = 0.0
  private var done = false
  private let halfW: Double
  private let halfH: Double
  private let camZ: Double
  private let small: Bool

  init(size: CGSize) {
    let aspect = Double(size.width / max(size.height, 1))
    small = size.width < 640
    self.size = size
    dropTimes = small ? dropAtNarrow : dropAt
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
    scene.rootNode.addChildNode(santa.root)
    layOut()
  }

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

  private static func tier(radius: Double, height: Double) -> SCNGeometry {
    let steps = 14
    return lathe(
      [(0.001, -height * 0.04), (radius * 0.92, -height * 0.05)]
        + (0...steps).map { i in
          let t = Double(i) / Double(steps)
          return (max(radius * pow(1 - t, 1.25), 0.001), t * height)
        },
      ruffle: 0.045)
  }

  private static func lathe(_ profile: [(Double, Double)], ruffle: Double = 0) -> SCNGeometry {
    let segs = 28
    var verts: [SCNVector3] = []
    var normals: [SCNVector3] = []
    for (j, p) in profile.enumerated() {
      let prev = profile[max(j - 1, 0)]
      let next = profile[min(j + 1, profile.count - 1)]
      let dr = next.0 - prev.0
      let dy = next.1 - prev.1
      for s in 0...segs {
        let a = Double(s) / Double(segs) * 2 * .pi
        let k = 1 + sin(a * 9) * ruffle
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
      for i in 0..<70 {
        let t = Double(i) / 69
        let y = 3.55 - t * 3.3
        let r = 0.25 + t * 1.25
        let a = t * .pi * 2 * 3.2
        _ = add(bead, SCNVector3(Float(cos(a) * r), Float(y), Float(sin(a) * r)))
      }
      _ = add(starG, SCNVector3(0, 3.72, 0))
      let flat = inner.flattenedClone()
      flat.position = SCNVector3(0, -1.6, 0)
      tree.addChildNode(flat)
      return tree
    }

    let giftColors: [(UInt32, UInt32)] = [
      (0xc62828, 0xf6c344), (0x1b7f3b, 0xf3f3f3), (0x1f4fbf, 0xf6c344),
      (0xf6c344, 0xc62828), (0x7b2cbf, 0xf3f3f3), (0xf3f3f3, 0xd62839),
      (0xe85d04, 0x1b7f3b),
    ]

    let glow = SCNMaterial()
    glow.lightingModel = .constant
    glow.diffuse.contents = color(0xffe08a)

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
      let top = SCNNode()
      top.addChildNode(SCNNode(geometry: lid))
      let inside = SCNBox(width: w * 0.86, height: 0.02, length: w * 0.86, chamferRadius: 0)
      inside.firstMaterial = glow
      let insideNode = SCNNode(geometry: inside)
      insideNode.position = SCNVector3(0, Float(h / 2 + 0.005), 0)
      g.addChildNode(insideNode)

      for (sx, sz) in [(0.24, w + 0.14), (w + 0.14, 0.24)] {
        let s = SCNBox(width: sx, height: h + 0.11, length: sz, chamferRadius: 0.02)
        s.firstMaterial = ribbon
        let sn = SCNNode(geometry: s)
        sn.position = SCNVector3(0, -0.065, 0)
        g.addChildNode(sn)
        let over = SCNBox(width: sx, height: 0.34, length: sz, chamferRadius: 0.02)
        over.firstMaterial = ribbon
        let on = SCNNode(geometry: over)
        on.position = SCNVector3(0, 0.03, 0)
        top.addChildNode(on)
      }

      let loop = SCNTorus(ringRadius: 0.26, pipeRadius: 0.075)
      loop.firstMaterial = ribbon
      let tail = SCNBox(width: 0.16, height: 0.5, length: 0.03, chamferRadius: 0.01)
      tail.firstMaterial = ribbon
      for side: Float in [-1, 1] {
        let b = SCNNode(geometry: loop)
        b.position = SCNVector3(side * 0.22, 0.36, 0)
        b.eulerAngles = SCNVector3(.pi / 2, 0, side * 0.55)
        b.scale = SCNVector3(1, 1, 1.15)
        top.addChildNode(b)
        let t = SCNNode(geometry: tail)
        t.position = SCNVector3(side * 0.16, 0.22, 0.18)
        t.eulerAngles = SCNVector3(-1.2, 0, side * 0.6)
        top.addChildNode(t)
      }
      let knot = SCNSphere(radius: 0.13)
      knot.firstMaterial = ribbon
      let k = SCNNode(geometry: knot)
      k.position = SCNVector3(0, 0.28, 0)
      top.addChildNode(k)
      let gift = SCNNode()
      gift.addChildNode(g.flattenedClone())
      let lidNode = SCNNode()
      lidNode.name = "lid"
      lidNode.position = SCNVector3(0, Float(h / 2), 0)
      lidNode.addChildNode(top.flattenedClone())
      gift.addChildNode(lidNode)
      gift.scale = SCNVector3(0.85, 0.85, 0.85)
      return gift
    }

    trees = [makeTree(snowy: true), makeTree(snowy: false)]
    gifts = giftColors.enumerated().map { i, c in makeGift(c.0, c.1, tall: i % 3 == 2) }
    parachute = Self.makeParachute()
    surprises = Self.makeSurprises(gold: gold)
  }

  private static func makeParachute() -> SCNNode {
    let g = SCNNode()
    let panels = 8
    let r = 1.7
    let top = 2.2
    let edge = Double.pi * 0.42
    let mats = [pbr(0xd62839, metal: 0, rough: 0.7), pbr(0xffffff, metal: 0, rough: 0.7)]
    mats.forEach { $0.isDoubleSided = true }
    let cord = pbr(0xc9a66b, metal: 0, rough: 0.8)
    let knot = SIMD3<Float>(0, 1.1, 0)
    let nu = 4, nv = 8
    for i in 0..<panels {
      let a0 = Double(i) / Double(panels) * 2 * .pi
      var verts: [SCNVector3] = []
      var normals: [SCNVector3] = []
      for v in 0...nv {
        let th = Double(v) / Double(nv) * edge
        for u in 0...nu {
          let a = a0 + Double(u) / Double(nu) * 2 * .pi / Double(panels)
          let n = SIMD3(sin(th) * cos(a), cos(th), sin(th) * sin(a))
          normals.append(SCNVector3(Float(n.x), Float(n.y), Float(n.z)))
          verts.append(SCNVector3(Float(n.x * r), Float(top + n.y * r), Float(n.z * r)))
        }
      }
      var idx: [Int32] = []
      for v in 0..<nv {
        for u in 0..<nu {
          let a = Int32(v * (nu + 1) + u), b = a + 1
          let c = a + Int32(nu + 1), d = c + 1
          idx += [a, b, c, b, d, c]
        }
      }
      let geo = SCNGeometry(
        sources: [SCNGeometrySource(vertices: verts), SCNGeometrySource(normals: normals)],
        elements: [SCNGeometryElement(indices: idx, primitiveType: .triangles)])
      geo.firstMaterial = mats[i % 2]
      g.addChildNode(SCNNode(geometry: geo))

      let rim = SIMD3<Float>(Float(cos(a0) * r * sin(edge)), Float(top + r * cos(edge)),
                             Float(sin(a0) * r * sin(edge)))
      let along = rim - knot
      let string = SCNCylinder(radius: 0.02, height: CGFloat(simd_length(along)))
      string.radialSegmentCount = 5
      string.firstMaterial = cord
      let s = SCNNode(geometry: string)
      s.simdPosition = knot + along / 2
      s.simdOrientation = simd_quatf(from: SIMD3(0, 1, 0), to: simd_normalize(along))
      g.addChildNode(s)
    }
    let out = SCNNode()
    out.addChildNode(g.flattenedClone())
    return out
  }

  private static func makeSurprises(gold: SCNMaterial) -> [SCNNode] {
    func gloss(_ hex: UInt32) -> SCNMaterial {
      let m = pbr(hex, metal: 0, rough: 0.25)
      m.clearCoat.contents = 0.8
      m.clearCoatRoughness.contents = 0.2
      return m
    }
    let white = gloss(0xffffff)
    let red = gloss(0xd62839)
    func ball(_ m: SCNMaterial, _ at: SIMD3<Float>, _ size: SIMD3<Float>, _ rz: Double = 0) -> SCNNode {
      let s = SCNSphere(radius: 1)
      s.segmentCount = 20
      s.firstMaterial = m
      let n = SCNNode(geometry: s)
      n.simdPosition = at
      n.simdScale = size
      n.simdOrientation = SantaTeam.turn(0, 0, rz)
      return n
    }
    func dot(_ m: SCNMaterial, _ at: SIMD3<Float>, _ r: Float) -> SCNNode {
      ball(m, at, SIMD3(repeating: r))
    }
    func group(_ parts: [SCNNode]) -> SCNNode {
      let g = SCNNode()
      parts.forEach { g.addChildNode($0) }
      let out = SCNNode()
      out.addChildNode(g.flattenedClone())
      return out
    }

    let starG = star(outer: 0.71, inner: 0.31, depth: 0.2)
    starG.firstMaterial = gold

    let cane = (0..<46).map { i -> SCNNode in
      let d = Double(i) / 45 * 2.0
      let at: SIMD2<Double>
      if d < 0.9 {
        at = SIMD2(0, d - 0.9)
      } else if d < 0.9 + 0.3 * .pi {
        let a = (d - 0.9) / 0.3
        at = SIMD2(cos(a) * 0.3 - 0.3, sin(a) * 0.3)
      } else {
        at = SIMD2(-0.6, -(d - 0.9 - 0.3 * .pi))
      }
      return dot((i / 4) % 2 == 0 ? red : white, SIMD3(Float(at.x + 0.25), Float(at.y + 0.25), 0), 0.115)
    }

    let biscuit = pbr(0xa8602c, metal: 0, rough: 0.85)
    var man = [
      ball(biscuit, SIMD3(0, 0.5, 0), SIMD3(0.36, 0.36, 0.13)),
      ball(biscuit, SIMD3(0, -0.08, 0), SIMD3(0.33, 0.42, 0.13)),
      ball(biscuit, SIMD3(-0.38, 0.06, 0), SIMD3(0.32, 0.13, 0.11), 0.35),
      ball(biscuit, SIMD3(0.38, 0.06, 0), SIMD3(0.32, 0.13, 0.11), -0.35),
      ball(biscuit, SIMD3(-0.2, -0.58, 0), SIMD3(0.15, 0.34, 0.11), -0.2),
      ball(biscuit, SIMD3(0.2, -0.58, 0), SIMD3(0.15, 0.34, 0.11), 0.2),
    ]
    for side: Float in [-1, 1] {
      man += [
        ball(white, SIMD3(-0.13, 0.57, side * 0.12), SIMD3(0.045, 0.045, 0.03)),
        ball(white, SIMD3(0.13, 0.57, side * 0.12), SIMD3(0.045, 0.045, 0.03)),
        ball(white, SIMD3(0, 0.38, side * 0.12), SIMD3(0.13, 0.03, 0.03)),
        ball(red, SIMD3(0, 0.08, side * 0.13), SIMD3(0.055, 0.055, 0.03)),
        ball(red, SIMD3(0, -0.14, side * 0.13), SIMD3(0.055, 0.055, 0.03)),
      ]
    }

    let bellG = lathe([
      (0.001, -0.36), (0.58, -0.46), (0.62, -0.42), (0.44, -0.22),
      (0.37, 0.05), (0.32, 0.36), (0.2, 0.52), (0.001, 0.55),
    ])
    bellG.firstMaterial = gold
    let bell = [
      SCNNode(geometry: bellG),
      dot(gold, SIMD3(0, -0.5, 0), 0.14),
      ball(red, SIMD3(-0.2, 0.64, 0), SIMD3(0.24, 0.13, 0.1), -0.35),
      ball(red, SIMD3(0.2, 0.64, 0), SIMD3(0.24, 0.13, 0.1), 0.35),
      dot(red, SIMD3(0, 0.6, 0.03), 0.1),
    ]

    let band = SCNTorus(ringRadius: 0.55, pipeRadius: 0.05)
    band.firstMaterial = gold
    let capG = SCNCylinder(radius: 0.14, height: 0.16)
    capG.firstMaterial = gold
    let cap = SCNNode(geometry: capG)
    cap.position = SCNVector3(0, 0.6, 0)
    let bauble = [dot(gloss(0x2b59c3), .zero, 0.56), SCNNode(geometry: band), cap]

    return [group([SCNNode(geometry: starG)]), group(cane), group(man), group(bell), group(bauble)]
  }

  private struct Bit {
    let node: SCNNode
    var at: SIMD3<Double>
    var speed: SIMD3<Double>
    let spin: SIMD3<Double>
    var life: Double
    let size: Double
  }
  private var bits: [Bit] = []
  private static let paper: [SCNGeometry] = [
    0xd62839, 0xf6c344, 0x2bb35a, 0x3f7fe0, 0xffffff, 0xff8a65,
  ].map { (hex: UInt32) -> SCNGeometry in
    let g = SCNPlane(width: 0.2, height: 0.13)
    let m = SCNMaterial()
    m.lightingModel = .constant
    m.diffuse.contents = color(hex)
    m.isDoubleSided = true
    g.firstMaterial = m
    return g
  }

  private func confetti(at p: SCNVector3, size: Double) {
    for i in 0..<40 {
      let node = SCNNode(geometry: Self.paper[i % Self.paper.count])
      scene.rootNode.addChildNode(node)
      let a = rand(0, 2 * .pi)
      let out = rand(0.5, 4.2)
      bits.append(Bit(
        node: node, at: SIMD3(Double(p.x), Double(p.y), Double(p.z)),
        speed: SIMD3(cos(a) * out, rand(5, 11), sin(a) * out * 0.6),
        spin: SIMD3(rand(-9, 9), rand(-9, 9), rand(-9, 9)),
        life: rand(1.2, 1.9), size: size * rand(0.8, 1.4)))
    }
  }

  private func updateConfetti(_ dt: Double) {
    for i in bits.indices {
      bits[i].life -= dt
      bits[i].speed.y -= 11 * dt
      bits[i].speed *= 1 - 0.9 * dt
      bits[i].at += bits[i].speed * dt
      let b = bits[i]
      b.node.simdPosition = SIMD3<Float>(b.at)
      let turn = b.spin * b.life
      b.node.simdOrientation = SantaTeam.turn(turn.x, turn.y, turn.z)
      b.node.scale = cube(max(0.001, b.size * clamp01(b.life / 0.4)))
      if b.life <= 0 { b.node.removeFromParentNode() }
    }
    bits.removeAll { $0.life <= 0 }
  }

  // MARK: Taps

  func gift(at p: CGPoint) -> Int? {
    lock.lock()
    defer { lock.unlock() }
    return targets.last { abs($0.at.x - p.x) <= $0.half && abs($0.at.y - p.y) <= $0.half }?.id
  }

  func open(_ id: Int) {
    lock.lock()
    defer { lock.unlock() }
    tapped.append(id)
    targets.removeAll { $0.id == id }
  }

  // MARK: Motion

  private let treeBottom = 2.33
  private let treeH = 4.87
  private let treeHalfW = 1.6
  private func giftBottom(_ i: Int) -> Double {
    ((i % 3 == 2 ? 1.7 : 1.2) / 2 + 0.12) * 0.85
  }

  private func view(at z: Double) -> (h: Double, w: Double) {
    let k = (camZ - z) / camZ
    return (halfH * k, halfW * k)
  }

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
        node: node, gift: nil, tree: true, side: side, index: i,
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
    var made = 0
    func surprise() -> SCNNode {
      made += 1
      return surprises[(made - 1) % surprises.count].clone()
    }
    let dv = view(at: dropZ)
    let ds = ts * 0.78
    let sv = view(at: santaZ)
    let ss = SantaTeam.scale(w: sv.w, h: sv.h)
    for (i, at) in dropTimes.enumerated() {
      let g = order[i % order.count]
      let node = gifts[g].clone()
      let chute = parachute.clone()
      node.isHidden = true
      chute.isHidden = true
      scene.rootNode.addChildNode(node)
      scene.rootNode.addChildNode(chute)
      let held = 0.34 * ss
      let hang = (giftBottom(g) / 0.85 + 0.35) * held
      poseSanta(at - 0.02)
      let before = Double(santa.root.position.x)
      poseSanta(at - 0.0001)
      let span = dv.w * 0.52
      drops.append(Drop(
        gift: OpenableGift(node: node, surprise: surprise()), chute: chute, at: at, index: i,
        scale: ds, held: held, hang: hang,
        from: santa.handPosition() - SIMD3(0, hang, 0),
        to: SIMD3(-span + 2 * span * Double(i) / Double(max(1, dropTimes.count - 1)),
                  -dv.h + giftBottom(g) * ds + dv.h * 0.03, dropZ),
        push: (Double(santa.root.position.x) - before) / 0.02,
        hideY: -dv.h - 3 * ds, yaw: rand(-0.6, 0.6)))
    }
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
        node: node, gift: OpenableGift(node: node, surprise: surprise()), tree: false, side: 0, index: i, x: x, z: gz,
        restY: restY, hideY: restY - 2.5 * gs - 2,
        inAt: giftIn + abs(Double(i) - Double(n - 1) / 2) * giftStep * 1.6,
        inFor: giftInFor,
        outAt: outAt + Double(i) * 0.06, outFor: 0.55,
        yaw: rand(-0.7, 0.7),
        tumble: SIMD3(rand(-2.2, 2.2), rand(-2, 2), rand(-1.6, 1.6))))
    }
  }

  private func poseSanta(_ t: Double) {
    let sv = view(at: santaZ)
    santa.update(t: t, w: sv.w, h: sv.h, s: SantaTeam.scale(w: sv.w, h: sv.h), z: santaZ, drops: dropTimes)
  }

  private func updateDrop(_ d: Drop, _ t: Double) {
    let n = d.gift.node
    let c = d.chute
    let di = Double(d.index)
    let age = t - d.at
    let out = clamp01((t - dropsOut - di * 0.07) / 0.55)
    n.isHidden = !(age > -SantaTeam.pick && out < 1)
    if age <= 0 {
      if n.isHidden { return }
      n.simdPosition = SIMD3<Float>(santa.handPosition() - SIMD3(0, d.hang, 0))
      n.simdOrientation = SantaTeam.turn(0, d.yaw + 2.4, 0)
      n.scale = cube(d.held * max(0.001, clamp01((age + SantaTeam.pick) / 0.18)))
      return
    }
    let p = clamp01(age / dropFor)
    let landed = age - dropFor
    let swing = sin(age * 3.4 + di) * (1 - pow(p, 4)) * clamp01(age * 2)
    let glide = p * p * (3 - 2 * p)
    var at = d.from + (d.to - d.from) * glide
    at.x += swing * 0.5 * d.scale + d.push * 0.3 * (1 - exp(-age / 0.3)) * (1 - glide)
    let drop = 0.3 * (1 - exp(-pow(age / 0.4, 2))) + 0.45 * p + 0.25 * glide
    at.y = d.from.y + (d.to.y - d.from.y) * drop
    var tilt = swing * 0.2
    if landed > 0 {
      at.y += abs(sin(landed * 7)) * exp(-landed * 4) * d.scale
      if d.gift.openedAt == nil {
        let beat = (landed + di * 0.35).truncatingRemainder(dividingBy: 1.8)
        if landed > 1 && beat < 0.45 {
          let hop = sin(beat / 0.45 * .pi)
          at.y += hop * 0.45 * d.scale
          tilt = sin(beat * 28) * 0.1 * hop
        }
      }
    }
    at.y += (d.hideY - d.to.y) * inBack(out)
    let size = d.held + (0.85 * d.scale - d.held) * clamp01(age / 0.9)
    n.simdPosition = SIMD3<Float>(at)
    n.simdOrientation = SantaTeam.turn(0, d.yaw + (1 - p) * 2.4, tilt)
    n.scale = cube(size)

    let fold = clamp01(landed / 0.45)
    let open = age > 0.3 ? outBack((age - 0.3) / 0.5, 1.6) : 0
    c.isHidden = !(open > 0 && fold < 1)
    c.simdPosition = SIMD3<Float>(at + SIMD3(0, fold * d.scale, -fold * 2.6 * d.scale))
    c.simdOrientation = SantaTeam.turn(0, age * 0.4, swing * 0.2)
    let cs = size * (1 - fold * 0.4)
    c.scale = SCNVector3(Float(max(0.001, cs * open)), Float(max(0.001, size * (1 - fold))),
                         Float(max(0.001, cs * open)))
    d.gift.update(t)
  }

  private func updateTaps(_ t: Double) {
    lock.lock()
    let opened = tapped
    tapped = []
    lock.unlock()
    let row = actors.filter { $0.gift != nil }
    for id in opened {
      let gift = id >= 100 ? row[id - 100].gift : drops[id].gift
      guard let gift, gift.openedAt == nil else { continue }
      gift.openedAt = t
      var at = gift.node.position
      at.y += gift.node.scale.y
      confetti(at: at, size: Double(gift.node.scale.y) * 1.3)
      if drops.allSatisfy({ $0.gift.openedAt != nil }) {
        dropsOut = min(dropsOutAt, max(outAt, t + openFor))
      }
    }

    let focal = Double(size.height) / 2 / (halfH / camZ)
    func target(_ id: Int, _ gift: OpenableGift) -> (id: Int, at: CGPoint, half: CGFloat) {
      let p = gift.node.position
      let k = focal / (camZ - Double(p.z))
      return (id, CGPoint(x: Double(size.width) / 2 + Double(p.x) * k,
                          y: Double(size.height) / 2 - Double(p.y) * k),
              CGFloat(max(26, Double(gift.node.scale.x) * k * 1.15)))
    }
    var now: [(id: Int, at: CGPoint, half: CGFloat)] = []
    for (i, a) in row.enumerated() {
      if let g = a.gift, g.openedAt == nil, t > a.inAt + a.inFor / 2, t < a.outAt { now.append(target(100 + i, g)) }
    }
    for (i, d) in drops.enumerated() where d.gift.openedAt == nil && t > d.at + 0.4 && t < dropsOut {
      now.append(target(i, d.gift))
    }
    lock.lock()
    targets = now.filter { !tapped.contains($0.id) }
    lock.unlock()
  }

  private func updateHint(_ t: Double) {
    let line: String? =
      t >= dropsOut ? nil
      : drops.allSatisfy({ $0.gift.openedAt != nil }) ? "Merry Christmas! 🎄"
      : t > dropTimes[0] + dropFor ? "Tap the gifts to open them 🎁" : nil
    if line == said { return }
    said = line
    DispatchQueue.main.async { [weak self] in self?.onSay?(line) }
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
        let spinIn = (1 - outBack(inP, 1.2)) * -a.side * 2.2
        let spinOut = inBack(outP) * a.side * 1.6
        n.eulerAngles = SCNVector3(
          Float(sin(t * 0.9 + di) * 0.04),
          Float(a.yaw + spinIn + spinOut + sin(t * 0.7 + di * 2) * 0.32),
          Float(sin(t * 1.1 + di) * 0.035 * (1 - outP)))
      } else {
        let loose = 1 - outBack(inP, 1.2) + inBack(outP)
        n.eulerAngles = SCNVector3(
          Float(a.tumble.x * loose + sin(t * 2.2 + di) * 0.05),
          Float(a.yaw + a.tumble.y * loose + sin(t * 0.9 + di) * 0.12),
          Float(a.tumble.z * loose + cos(t * 2 + di) * 0.05))
        y += sin(t * 2.4 + di * 1.3) * 0.06 * up
      }
      n.position = SCNVector3(Float(a.x), Float(y), Float(a.z))
      a.gift?.update(t)
    }

    for (i, m) in bulbs.enumerated() {
      m.emission.intensity = CGFloat(1.1 + sin(t * 5 + Double(i) * 1.7) * 0.9)
    }

    poseSanta(t)
    for d in drops { updateDrop(d, t) }
    updateTaps(t)
    updateConfetti(min(max(t - lastT, 0), 1 / 20))
    lastT = t
    updateHint(t)

    let snowOn = min(clamp01(t / 1), 1 - clamp01((t - outAt) / 1))
    snow.birthRate = CGFloat((small ? 55 : 80) * snowOn)

    if actors.allSatisfy({ t > $0.outAt + $0.outFor }),
       t > dropsOut + Double(drops.count) * 0.07 + 0.6 {
      done = true
      DispatchQueue.main.async { [weak self] in self?.onDone?() }
    }
  }
}
