import SceneKit
import UIKit

/**
 Santa Claus in his sleigh, pulled by two reindeer, for the Christmas scene
 (ChristmasSceneKit): built from simple solids listed in one table of
 parts. The table is the website's
 `components/christmas-scene/santa-parts.ts`, copied in by
 `bun scripts/santa-table.ts`; the flight is a copy of `santa.ts` (and of
 Android's SantaKit.kt): change all three together.

 Santa faces +z in his own group, the team faces +x, and a part's rotation
 is R = Ry · Rx · Rz, after its size and before its position.
 */
final class SantaTeam {
  /** The whole team; `update` places, turns and scales it. */
  let root = SCNNode()
  private let groups: [SCNNode]

  // The flight, in seconds (same on every platform).
  static let inAt = 1.5
  static let stopAt = 3.3
  static let goAt = 5.3
  static let goneAt = 7.3
  // The team's extent, from the sleigh's back to the lead reindeer's nose.
  static let back = -1.15
  static let front = 6.0
  static let low = -0.68
  static let high = 2.45

  /** Each group's parent and place: sleigh, Santa, his arm, two reindeer. */
  private static let groupDefs: [(parent: Int, x: Float, y: Float, z: Float)] = [
    (-1, 0, 0, 0), (0, 0.15, 0, 0), (1, 0.46, 1.12, 0), (0, 2.7, 0.3, 0), (0, 4.7, 0.5, 0),
  ]

  init() {
    groups = Self.groupDefs.map { d in
      let n = SCNNode()
      n.position = SCNVector3(d.x, d.y, d.z)
      return n
    }
    for (i, d) in Self.groupDefs.enumerated() where d.parent >= 0 {
      groups[d.parent].addChildNode(groups[i])
    }
    root.addChildNode(groups[0])
    root.isHidden = true

    var mats: [String: SCNMaterial] = [:]
    func material(_ fin: Int, _ hex: UInt32) -> SCNMaterial {
      let key = "\(fin):\(hex)"
      if let m = mats[key] { return m }
      let m = SCNMaterial()
      m.lightingModel = .physicallyBased
      m.diffuse.contents = UIColor(
        red: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255,
        blue: CGFloat(hex & 0xff) / 255, alpha: 1)
      m.metalness.contents = 0.0
      switch fin {
      case FUR: m.roughness.contents = 1.0
      case SKIN: m.roughness.contents = 0.55
      case GLOSS:
        m.roughness.contents = 0.3
        m.clearCoat.contents = 0.8
        m.clearCoatRoughness.contents = 0.2
      case METAL:
        m.roughness.contents = 0.25
        m.metalness.contents = 1.0
        m.emission.contents = UIColor(red: 0.35, green: 0.23, blue: 0, alpha: 1)
        m.emission.intensity = 0.3
      default: m.roughness.contents = 0.82
      }
      mats[key] = m
      return m
    }
    let sphere = SCNSphere(radius: 1)
    sphere.segmentCount = 24
    let cyl = SCNCylinder(radius: 1, height: 1)
    cyl.radialSegmentCount = 20
    let cone = SCNCone(topRadius: 0, bottomRadius: 1, height: 1)
    cone.radialSegmentCount = 24
    let box = SCNBox(width: 1, height: 1, length: 1, chamferRadius: 0)
    var tori: [Double: SCNGeometry] = [:]

    // Build each group's solids in a holder, then flatten it into one node
    // (one draw per material instead of one per part).
    let holders = groups.map { _ in SCNNode() }
    for p in Self.parts() {
      var geo: SCNGeometry
      switch p.kind {
      case TOR:
        let ratio = p.sx / p.sy
        if tori[ratio] == nil {
          let t = SCNTorus(ringRadius: CGFloat(ratio), pipeRadius: 1)
          t.ringSegmentCount = 32
          t.pipeSegmentCount = 12
          tori[ratio] = t
        }
        geo = tori[ratio] ?? sphere
      case CYL: geo = cyl
      case CONE: geo = cone
      case BOX: geo = box
      default: geo = sphere
      }
      geo = (geo.copy() as? SCNGeometry) ?? geo
      geo.materials = [material(p.fin, p.color)]
      let solid = SCNNode(geometry: geo)
      solid.scale = p.kind == TOR
        ? SCNVector3(Float(p.sy), Float(p.sy), Float(p.sy * p.sz / p.sx))
        : SCNVector3(Float(p.sx), Float(p.sy), Float(p.sz))
      let q = Self.turn(p.rx, p.ry, p.rz)
      solid.simdOrientation = q
      var at = SIMD3<Float>(Float(p.x), Float(p.y), Float(p.z))
      // SceneKit's cone is centred; ours stands on its base, so move it up
      // its own axis by half its height (a pivot is lost when flattened).
      if p.kind == CONE { at += q.act(SIMD3(0, Float(p.sy) / 2, 0)) }
      solid.simdPosition = at
      holders[p.g].addChildNode(solid)
    }
    for (i, h) in holders.enumerated() {
      groups[i].addChildNode(h.flattenedClone())
    }
  }

  /** R = Ry · Rx · Rz. */
  static func turn(_ rx: Double, _ ry: Double, _ rz: Double) -> simd_quatf {
    simd_quatf(angle: Float(ry), axis: SIMD3(0, 1, 0))
      * simd_quatf(angle: Float(rx), axis: SIMD3(1, 0, 0))
      * simd_quatf(angle: Float(rz), axis: SIMD3(0, 0, 1))
  }

  /** How big the team is drawn, given half the view (w, h) at its depth. */
  static func scale(w: Double, h: Double) -> Double {
    min(2 * w * 0.72 / (front - back), 2 * h * 0.24 / (high - low))
  }

  /**
   Flies the team at time t: in from the left, slows over the middle while
   Santa turns to the camera and waves, then off to the right. `w`, `h` are
   half the view at depth `z`, `s` the scale.
   */
  func update(t: Double, w: Double, h: Double, s: Double, z: Double) {
    func c01(_ x: Double) -> Double { min(1, max(0, x)) }
    func outCubic(_ x: Double) -> Double { 1 - pow(1 - c01(x), 3) }
    func inCubic(_ x: Double) -> Double { pow(c01(x), 3) }
    func smooth(_ x: Double) -> Double { let v = c01(x); return v * v * (3 - 2 * v) }
    let k = SantaTeam.self
    let centre = -((k.back + k.front) / 2) * s
    let startX = -w - k.front * s - 0.5
    let endX = w - k.back * s + 0.5
    let pIn = c01((t - k.inAt) / (k.stopAt - k.inAt))
    let pHold = c01((t - k.stopAt) / (k.goAt - k.stopAt))
    let pOut = c01((t - k.goAt) / (k.goneAt - k.goAt))
    let drift = 0.8 * s
    let x: Double
    if pHold <= 0 {
      x = startX + (centre - startX) * outCubic(pIn)
    } else if pOut <= 0 {
      x = centre + drift * pHold
    } else {
      x = centre + drift + (endX - centre - drift) * inCubic(pOut)
    }
    let y = h * 0.42 + (1 - outCubic(pIn)) * h * 0.18 + inCubic(pOut) * h * 0.3
      + sin(t * 2.6) * 0.12 * s
    // Nose down coming in, up going out.
    let pitch = -0.14 * (1 - outCubic(pIn)) + 0.22 * inCubic(pOut)
    // Turned three-quarters to the camera, more while he waves.
    let facing = smooth(pHold * 4) * (1 - smooth(pOut * 3))
    let yaw = -0.3 - 0.25 * facing
    let santaYaw = 1.2 - 0.65 * facing
    let wave = c01((t - k.stopAt + 0.1) / 0.4) * (1 - c01((t - k.goAt) / 0.4))
    let arm = -2.75 + (2.2 + sin(t * 9) * 0.35) * smooth(wave)

    root.isHidden = !(t > k.inAt && t < k.goneAt)
    root.scale = SCNVector3(Float(s), Float(s), Float(s))
    root.position = SCNVector3(Float(x), Float(y), Float(z))
    root.simdOrientation = Self.turn(0, yaw, pitch)
    groups[1].simdOrientation = Self.turn(0, santaYaw, 0)
    groups[2].simdOrientation = Self.turn(0, 0, arm)
    // The reindeer gallop through the air, out of step.
    for (i, d) in [3, 4].enumerated() {
      let ph = t * 7 + Double(i) * 1.6
      groups[d].position.y = Float((i == 1 ? 0.5 : 0.3) + sin(ph) * 0.05)
      groups[d].simdOrientation = Self.turn(0, 0, sin(ph + 0.8) * 0.07)
    }
  }

  struct Part {
    let g: Int, kind: Int, fin: Int, color: UInt32
    let sx: Double, sy: Double, sz: Double
    let x: Double, y: Double, z: Double
    let rx: Double, ry: Double, rz: Double
  }

  // swiftlint:disable function_body_length
  static func parts() -> [Part] {
    var parts: [Part] = []
    func P(_ g: Int, _ kind: Int, _ fin: Int, _ color: UInt32,
           _ sx: Double, _ sy: Double, _ sz: Double,
           _ x: Double, _ y: Double, _ z: Double,
           _ rx: Double, _ ry: Double, _ rz: Double) {
      parts.append(Part(g: g, kind: kind, fin: fin, color: color, sx: sx, sy: sy, sz: sz,
                        x: x, y: y, z: z, rx: rx, ry: ry, rz: rz))
    }
    /** A rod of radius r from a to b. */
    func ROD(_ g: Int, _ fin: Int, _ color: UInt32, _ r: Double,
             _ ax: Double, _ ay: Double, _ az: Double,
             _ bx: Double, _ by: Double, _ bz: Double) {
      let dx = bx - ax, dy = by - ay, dz = bz - az
      let l = (dx * dx + dy * dy + dz * dz).squareRoot()
      P(g, CYL, fin, color, r, l, r, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2,
        0, atan2(dz, -dx), acos(dy / l))
    }
    // ROWS:SANTA
    // The sleigh.
    P(0, BOX, GLOSS, S_SLEIGH, 2.1, 0.75, 1.15, 0.0, 0.12, 0.0, 0.0, 0.0, 0.0)
    P(0, BOX, GLOSS, S_SLEIGH, 0.28, 1.0, 1.15, -0.98, 0.6, 0.0, 0.0, 0.0, 0.12)
    P(0, BOX, GLOSS, S_SLEIGH, 0.14, 0.95, 1.15, 1.1, 0.28, 0.0, 0.0, 0.0, -0.3)
    P(0, TOR, METAL, S_GOLD, 0.2, 0.07, 0.2, 1.32, 0.62, 0.0, 1.5708, 0.0, 0.0)
    P(0, BOX, METAL, S_GOLD, 2.1, 0.07, 0.05, 0.0, 0.5, 0.59, 0.0, 0.0, 0.0)
    P(0, BOX, METAL, S_GOLD, 2.1, 0.07, 0.05, 0.0, 0.5, -0.59, 0.0, 0.0, 0.0)
    P(0, BOX, METAL, S_GOLD, 2.1, 0.06, 0.05, 0.0, -0.24, 0.59, 0.0, 0.0, 0.0)
    P(0, BOX, METAL, S_GOLD, 2.1, 0.06, 0.05, 0.0, -0.24, -0.59, 0.0, 0.0, 0.0)
    P(0, TOR, METAL, S_GOLD, 0.16, 0.035, 0.16, 0.05, 0.13, 0.59, 1.5708, 0.0, 0.0)
    P(0, TOR, METAL, S_GOLD, 0.16, 0.035, 0.16, 0.05, 0.13, -0.59, 1.5708, 0.0, 0.0)
    ROD(0, METAL, S_GOLD, 0.055, -1.2, -0.62, 0.45, 1.4, -0.62, 0.45)
    ROD(0, METAL, S_GOLD, 0.055, -1.2, -0.62, -0.45, 1.4, -0.62, -0.45)
    P(0, TOR, METAL, S_GOLD, 0.22, 0.055, 0.22, 1.4, -0.4, 0.45, 1.5708, 0.0, 0.0)
    P(0, TOR, METAL, S_GOLD, 0.22, 0.055, 0.22, 1.4, -0.4, -0.45, 1.5708, 0.0, 0.0)
    ROD(0, METAL, S_GOLD, 0.04, -0.6, -0.62, 0.45, -0.6, -0.24, 0.45)
    ROD(0, METAL, S_GOLD, 0.04, 0.6, -0.62, 0.45, 0.6, -0.24, 0.45)
    ROD(0, METAL, S_GOLD, 0.04, -0.6, -0.62, -0.45, -0.6, -0.24, -0.45)
    ROD(0, METAL, S_GOLD, 0.04, 0.6, -0.62, -0.45, 0.6, -0.24, -0.45)
    // The sack of presents behind Santa.
    P(0, ELL, CLOTH, S_SACK, 0.45, 0.5, 0.45, -0.85, 1.05, 0.0, 0.0, 0.0, 0.2)
    P(0, ELL, CLOTH, S_SACK, 0.16, 0.14, 0.16, -0.95, 1.55, 0.0, 0.0, 0.0, 0.2)
    P(0, BOX, GLOSS, S_GREEN, 0.36, 0.36, 0.36, -0.62, 1.42, 0.22, 0.2, 0.5, 0.1)
    P(0, BOX, GLOSS, S_BLUE, 0.3, 0.3, 0.3, -0.75, 1.48, -0.25, -0.2, 0.3, -0.15)
    // Reins to the reindeer.
    ROD(0, CLOTH, S_REIN, 0.025, 1.15, 0.45, 0.3, 3.25, 0.6, 0.2)
    ROD(0, CLOTH, S_REIN, 0.025, 1.15, 0.45, -0.3, 3.25, 0.6, -0.2)
    ROD(0, CLOTH, S_REIN, 0.025, 3.4, 0.35, 0.3, 5.25, 0.8, 0.2)
    ROD(0, CLOTH, S_REIN, 0.025, 3.4, 0.35, -0.3, 5.25, 0.8, -0.2)
    // Santa.
    P(1, ELL, CLOTH, S_RED, 0.62, 0.72, 0.55, 0.0, 0.75, 0.0, 0.0, 0.0, 0.0)
    P(1, CYL, GLOSS, S_BLACK, 0.61, 0.13, 0.545, 0.0, 0.55, 0.0, 0.0, 0.0, 0.0)
    P(1, BOX, METAL, S_GOLD, 0.22, 0.17, 0.05, 0.0, 0.55, 0.55, 0.0, 0.0, 0.0)
    P(1, BOX, GLOSS, S_BLACK, 0.12, 0.08, 0.02, 0.0, 0.55, 0.58, 0.0, 0.0, 0.0)
    P(1, ELL, CLOTH, S_RED, 0.3, 0.22, 0.3, -0.42, 1.12, 0.0, 0.0, 0.0, 0.4)
    P(1, ELL, CLOTH, S_RED, 0.3, 0.22, 0.3, 0.42, 1.12, 0.0, 0.0, 0.0, -0.4)
    P(1, ELL, CLOTH, S_RED, 0.16, 0.38, 0.17, -0.62, 0.82, 0.12, -0.35, 0.0, -0.25)
    P(1, TOR, FUR, S_FUR, 0.15, 0.065, 0.15, -0.71, 0.49, 0.24, -0.35, 0.0, -0.25)
    P(1, ELL, CLOTH, S_GLOVE, 0.13, 0.15, 0.12, -0.73, 0.38, 0.28, 0.0, 0.0, 0.0)
    P(1, ELL, FUR, S_FUR, 0.31, 0.26, 0.27, 0.0, 1.6, -0.06, 0.0, 0.0, 0.0)
    P(1, ELL, SKIN, S_SKIN, 0.29, 0.31, 0.28, 0.0, 1.63, 0.03, 0.0, 0.0, 0.0)
    P(1, ELL, FUR, S_FUR, 0.36, 0.36, 0.27, 0.0, 1.3, 0.12, 0.0, 0.0, 0.0)
    P(1, ELL, FUR, S_FUR, 0.24, 0.28, 0.19, 0.0, 1.05, 0.2, 0.25, 0.0, 0.0)
    P(1, ELL, FUR, S_FUR, 0.16, 0.065, 0.08, -0.11, 1.535, 0.29, 0.0, 0.0, 0.35)
    P(1, ELL, FUR, S_FUR, 0.16, 0.065, 0.08, 0.11, 1.535, 0.29, 0.0, 0.0, -0.35)
    P(1, ELL, SKIN, S_NOSE, 0.07, 0.065, 0.07, 0.0, 1.6, 0.31, 0.0, 0.0, 0.0)
    P(1, ELL, SKIN, S_CHEEK, 0.08, 0.06, 0.05, -0.15, 1.6, 0.25, 0.0, 0.0, 0.0)
    P(1, ELL, SKIN, S_CHEEK, 0.08, 0.06, 0.05, 0.15, 1.6, 0.25, 0.0, 0.0, 0.0)
    P(1, ELL, GLOSS, S_EYE, 0.035, 0.04, 0.03, -0.1, 1.69, 0.28, 0.0, 0.0, 0.0)
    P(1, ELL, GLOSS, S_EYE, 0.035, 0.04, 0.03, 0.1, 1.69, 0.28, 0.0, 0.0, 0.0)
    P(1, ELL, FUR, S_FUR, 0.09, 0.03, 0.04, -0.11, 1.775, 0.27, 0.0, 0.0, 0.2)
    P(1, ELL, FUR, S_FUR, 0.09, 0.03, 0.04, 0.11, 1.775, 0.27, 0.0, 0.0, -0.2)
    P(1, TOR, FUR, S_FUR, 0.29, 0.085, 0.29, 0.0, 1.84, -0.02, -0.18, 0.0, 0.0)
    P(1, CONE, CLOTH, S_RED, 0.28, 0.62, 0.28, 0.0, 1.86, -0.04, -0.75, 0.6, 0.0)
    P(1, ELL, FUR, S_FUR, 0.1, 0.1, 0.1, -0.25, 2.29, -0.39, 0.0, 0.0, 0.0)
    // His waving arm, from the shoulder, pointing up.
    P(2, ELL, CLOTH, S_RED, 0.16, 0.36, 0.16, 0.0, 0.3, 0.0, 0.0, 0.0, 0.0)
    P(2, TOR, FUR, S_FUR, 0.15, 0.065, 0.15, 0.0, 0.64, 0.0, 0.0, 0.0, 0.0)
    P(2, ELL, CLOTH, S_GLOVE, 0.13, 0.16, 0.11, 0.0, 0.8, 0.0, 0.0, 0.0, 0.0)
    P(2, ELL, CLOTH, S_GLOVE, 0.05, 0.08, 0.05, -0.1, 0.78, 0.03, 0.0, 0.0, 0.5)
    // END ROWS
    for g in [3, 4] {
      // ROWS:DEER
      P(g, ELL, CLOTH, S_DEER, 0.72, 0.36, 0.32, 0.0, 0.0, 0.0, 0.0, 0.0, 0.05)
      P(g, ELL, CLOTH, S_LIGHT, 0.55, 0.22, 0.27, 0.05, -0.13, 0.0, 0.0, 0.0, 0.05)
      P(g, ELL, CLOTH, S_DEER, 0.2, 0.42, 0.19, 0.58, 0.3, 0.0, 0.0, 0.0, -0.55)
      P(g, ELL, CLOTH, S_DEER, 0.3, 0.17, 0.16, 0.9, 0.68, 0.0, 0.0, 0.0, -0.25)
      P(g, ELL, CLOTH, S_LIGHT, 0.15, 0.12, 0.13, 1.12, 0.6, 0.0, 0.0, 0.0, -0.25)
      P(g, ELL, GLOSS, S_DARK, 0.06, 0.055, 0.065, 1.25, 0.58, 0.0, 0.0, 0.0, 0.0)
      P(g, ELL, GLOSS, S_DARK, 0.035, 0.04, 0.03, 0.96, 0.75, 0.13, 0.0, 0.0, 0.0)
      P(g, ELL, GLOSS, S_DARK, 0.035, 0.04, 0.03, 0.96, 0.75, -0.13, 0.0, 0.0, 0.0)
      P(g, ELL, CLOTH, S_DEER, 0.11, 0.045, 0.05, 0.78, 0.82, 0.15, 0.5, 0.0, 0.4)
      P(g, ELL, CLOTH, S_DEER, 0.11, 0.045, 0.05, 0.78, 0.82, -0.15, -0.5, 0.0, 0.4)
      ROD(g, CLOTH, S_ANTLER, 0.03, 0.82, 0.82, 0.08, 0.7, 1.25, 0.25)
      ROD(g, CLOTH, S_ANTLER, 0.025, 0.76, 1.04, 0.17, 0.92, 1.22, 0.2)
      ROD(g, CLOTH, S_ANTLER, 0.022, 0.73, 1.15, 0.21, 0.6, 1.32, 0.27)
      ROD(g, CLOTH, S_ANTLER, 0.022, 0.7, 1.25, 0.25, 0.82, 1.4, 0.3)
      ROD(g, CLOTH, S_ANTLER, 0.03, 0.82, 0.82, -0.08, 0.7, 1.25, -0.25)
      ROD(g, CLOTH, S_ANTLER, 0.025, 0.76, 1.04, -0.17, 0.92, 1.22, -0.2)
      ROD(g, CLOTH, S_ANTLER, 0.022, 0.73, 1.15, -0.21, 0.6, 1.32, -0.27)
      ROD(g, CLOTH, S_ANTLER, 0.022, 0.7, 1.25, -0.25, 0.82, 1.4, -0.3)
      ROD(g, CLOTH, S_DEER, 0.07, 0.45, -0.18, 0.15, 0.72, -0.5, 0.15)
      ROD(g, CLOTH, S_DEER, 0.055, 0.72, -0.5, 0.15, 1.0, -0.42, 0.15)
      ROD(g, CLOTH, S_DEER, 0.07, 0.45, -0.18, -0.15, 0.72, -0.5, -0.15)
      ROD(g, CLOTH, S_DEER, 0.055, 0.72, -0.5, -0.15, 1.0, -0.42, -0.15)
      ROD(g, CLOTH, S_DEER, 0.075, -0.45, -0.18, 0.15, -0.8, -0.45, 0.15)
      ROD(g, CLOTH, S_DEER, 0.055, -0.8, -0.45, 0.15, -1.15, -0.4, 0.15)
      ROD(g, CLOTH, S_DEER, 0.075, -0.45, -0.18, -0.15, -0.8, -0.45, -0.15)
      ROD(g, CLOTH, S_DEER, 0.055, -0.8, -0.45, -0.15, -1.15, -0.4, -0.15)
      P(g, ELL, GLOSS, S_DARK, 0.07, 0.06, 0.07, 1.02, -0.42, 0.15, 0.0, 0.0, 0.0)
      P(g, ELL, GLOSS, S_DARK, 0.07, 0.06, 0.07, 1.02, -0.42, -0.15, 0.0, 0.0, 0.0)
      P(g, ELL, GLOSS, S_DARK, 0.07, 0.06, 0.07, -1.17, -0.4, 0.15, 0.0, 0.0, 0.0)
      P(g, ELL, GLOSS, S_DARK, 0.07, 0.06, 0.07, -1.17, -0.4, -0.15, 0.0, 0.0, 0.0)
      P(g, ELL, FUR, S_FUR, 0.09, 0.12, 0.08, -0.74, 0.18, 0.0, 0.0, 0.0, 0.6)
      P(g, TOR, CLOTH, S_SLEIGH, 0.2, 0.05, 0.19, 0.52, 0.22, 0.0, 0.0, 0.0, -0.55)
      P(g, ELL, METAL, S_GOLD, 0.06, 0.06, 0.06, 0.71, 0.1, 0.0, 0.0, 0.0, 0.0)
      P(g, TOR, CLOTH, S_SLEIGH, 0.345, 0.045, 0.31, 0.25, 0.0, 0.0, 0.0, 0.0, 1.5708)
      P(g, ELL, METAL, S_GOLD, 0.05, 0.05, 0.05, 0.25, 0.15, 0.3, 0.0, 0.0, 0.0)
      P(g, ELL, METAL, S_GOLD, 0.05, 0.05, 0.05, 0.25, -0.15, 0.3, 0.0, 0.0, 0.0)
      // END ROWS
    }
    return parts
  }
}

// Solids and finishes used by the table.
private let ELL = 0, CYL = 1, CONE = 2, TOR = 3, BOX = 4
private let CLOTH = 0, FUR = 1, SKIN = 2, GLOSS = 3, METAL = 4
// COLOURS
private let S_RED: UInt32 = 0xb3121f
private let S_FUR: UInt32 = 0xf7f4ee
private let S_SKIN: UInt32 = 0xf0c09a
private let S_NOSE: UInt32 = 0xe99a86
private let S_CHEEK: UInt32 = 0xe48a78
private let S_EYE: UInt32 = 0x2b1d14
private let S_BLACK: UInt32 = 0x1d1d1f
private let S_GOLD: UInt32 = 0xe0b040
private let S_GLOVE: UInt32 = 0xf2f2f2
private let S_SLEIGH: UInt32 = 0x9e1020
private let S_SACK: UInt32 = 0x7a5232
private let S_GREEN: UInt32 = 0x1b7f3b
private let S_BLUE: UInt32 = 0x1f4fbf
private let S_REIN: UInt32 = 0x5a1a12
private let S_DEER: UInt32 = 0x8a5a33
private let S_LIGHT: UInt32 = 0xd8b48a
private let S_DARK: UInt32 = 0x3b2616
private let S_ANTLER: UInt32 = 0x6b4a2b
// END COLOURS
