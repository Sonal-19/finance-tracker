import ExpoModulesCore
import UIKit

/// Shared elements across a push / pop (Telegram-style). Wrap the same
/// thing on both screens in `<Morph id="txn-5-icon">` (components/morph.tsx):
/// when a screen holding one comes in, and the screen going out holds the
/// same id, both real views hide and a
/// flyer (a picture of each, cross-faded) moves from the old place to the
/// new one on the transition's own clock. The rest of the screen does
/// whatever the transition does (the zoom from `Link.AppleZoom`), so the
/// icon, title and amount land in place instead of growing with the page.
///
/// How it finds the moment: a navigation controller takes the outgoing
/// screen's view out of the window after a push and puts it back for the
/// pop, so a morph view entering a window while its controller has a
/// `transitionCoordinator` is on the incoming screen. Its partner is the
/// view with the same id in the outgoing screen. When a finger drives it
/// (swipe back, drag down on a zoomed screen) the outgoing view rides its
/// page under the finger and only flies once the finger lets go and the
/// screen closes, from wherever it shows at that moment.
public class FtMorphModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtMorph")

    View(FtMorphView.self) {
      Prop("morphId") { (view: FtMorphView, id: String) in
        view.morphId = id
      }
    }
  }
}

final class FtMorphView: ExpoView {
  /// Every mounted morph view by id (weak).
  private static var registry: [String: NSHashTable<FtMorphView>] = [:]

  var morphId = "" {
    didSet {
      guard morphId != oldValue else { return }
      Self.registry[oldValue]?.remove(self)
      guard !morphId.isEmpty else { return }
      // Not `registry[id, default: …].add(self)`: a method call on the
      // default reads it without storing it back.
      let table = Self.registry[morphId] ?? .weakObjects()
      table.add(self)
      Self.registry[morphId] = table
    }
  }

  /// Set while a flyer stands in for this view.
  private var morphing = false

  /// Hidden because the screen it's on is covered by one holding its
  /// partner (the row under an open transaction). The zoom takes its own
  /// picture of the row when it closes and fades it in over the shrinking
  /// page; with the pieces hidden that picture holds no second copy of them.
  private var parked = false

  /// Set while a flyer is drawn in this view's place.
  private var flying = false

  /// Brings a hidden view back if nothing stands in for it any more (see
  /// `armWatchdog`).
  private var watchdog: MorphDriver?

  deinit {
    // NSHashTable drops it by itself; nothing to restore.
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    guard !morphId.isEmpty else { return }
    guard window != nil else {
      // The covering screen went away without a morph (popped to root,
      // replaced): show the parked partners again.
      if !morphing { unparkPeers() }
      return
    }
    if !startMorph() {
      // Some pushes hand out the coordinator a turn later.
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        if !self.startMorph(), self.parked { self.showAfterMorph() }
      }
    }
  }

  private func unparkPeers() {
    for peer in Self.registry[morphId]?.allObjects ?? []
    where peer !== self && peer.parked && !peer.morphing {
      peer.showAfterMorph()
    }
  }

  /// True once there was a transition to look at (whether or not it morphed).
  @discardableResult
  private func startMorph() -> Bool {
    let tc = transitionCoordinator()
    guard !morphing, window != nil, let tc else { return false }
    guard tc.isAnimated,
      let toVC = tc.viewController(forKey: .to),
      let fromVC = tc.viewController(forKey: .from),
      let toView = toVC.view, let fromView = fromVC.view,
      isDescendant(of: toView)
    else {
      if parked { showAfterMorph() }
      return true
    }

    let partner = (Self.registry[morphId]?.allObjects ?? []).first {
      $0 !== self && !$0.morphing && $0.window != nil && $0.isDescendant(of: fromView)
        && !$0.isDescendant(of: toView)
    }
    guard let partner, partner.bounds.width > 0, partner.bounds.height > 0,
      let fromImage = partner.picture(), let toImage = picture()
    else {
      if parked { showAfterMorph() }
      return true
    }

    let container = tc.containerView
    // Runs on the transition's own clock (its duration and curve, and the
    // finger while one drives it): the flyer reads its progress from this
    // view's alpha each frame.
    let clock = UIView(frame: CGRect(x: 0, y: 0, width: 1, height: 1))
    clock.isUserInteractionEnabled = false
    clock.alpha = 0
    container.addSubview(clock)
    let clockTime = { [weak clock] () -> CGFloat in
      guard let clock else { return 1 }
      return CGFloat(clock.layer.presentation()?.opacity ?? Float(clock.alpha))
    }

    morphing = true
    partner.morphing = true
    var flight: (flyer: MorphFlyer, driver: MorphDriver)?
    // The transition can end before the finger's release is reported.
    var done = false

    // A pop (the outgoing screen has already left the stack) follows the
    // shrinking page; a push mustn't: the growing page matches that search.
    let closing = !((toVC.navigationController ?? fromVC.navigationController)?
      .viewControllers.contains(fromVC) ?? true)

    // A finger-driven close hands over to a flight of its own on release.
    var freeFlying = false

    if tc.isInteractive {
      // A finger drives it (drag down, swipe from the edge): the partner
      // stays in its page and rides it under the finger as the page
      // shrinks. Let go and it closes: from where it shows in that small
      // page, it drops into place on a short flight of its own (the zoom's
      // clock jumps once the finger is gone). Let go and it stays: nothing.
      hideForMorph()
      // The zoom doesn't report the release through
      // `notifyWhenInteractionChanges`, so watch for it each frame.
      var watch: MorphDriver?
      watch = MorphDriver { [weak self, weak partner] in
        if done {
          watch?.stop()
          watch = nil
          return
        }
        guard !tc.isInteractive else { return }
        watch?.stop()
        watch = nil
        guard let self, let partner else { return }
        guard !tc.isCancelled,
          let start = partner.shownFrame(onPage: fromView)
        else {
          // Cancelled, or the shrinking page can't be found: no flight,
          // the row shows as it is.
          if !tc.isCancelled { self.showAfterMorph() }
          return
        }
        freeFlying = true
        self.dropIn(
          from: start, fromImage: fromImage, toImage: toImage, screen: toView,
          live: { [weak partner] in partner?.shownFrame(onPage: fromView) }
        ) {
          freeFlying = false
        }
        partner.hideForMorph()
      }
    } else {
      flight = flyAcross(
        from: partner.convert(partner.bounds, to: container), partner: partner,
        fromImage: fromImage, toImage: toImage, container: container,
        fromView: fromView, toView: toView, closing: closing, clock: clockTime)
    }

    tc.animate(
      alongsideTransition: { _ in clock.alpha = 1 },
      completion: { [weak self, weak partner, weak toVC, weak fromVC] ctx in
        done = true
        flight?.driver.stop()
        flight?.flyer.removeFromSuperview()
        flight = nil
        partner?.flying = false
        if !freeFlying { self?.flying = false }
        clock.removeFromSuperview()
        // The screen left underneath keeps its pieces hidden (parked):
        // after a push the outgoing one, after a cancelled close the one
        // that was coming back.
        let stack = (toVC?.navigationController ?? fromVC?.navigationController)?
          .viewControllers ?? []
        let covered: FtMorphView? =
          ctx.isCancelled
          ? (toVC.map { stack.contains($0) } == true ? self : nil)
          : (fromVC.map { stack.contains($0) } == true ? partner : nil)
        for v in [self, partner].compactMap({ $0 }) {
          if v === covered {
            v.park()
          } else if v !== self || !freeFlying {
            // A drop-in still running shows this view when it lands.
            v.showAfterMorph()
          }
        }
      })
    return true
  }

  /// A tapped push / pop: the flight from `first` (where the partner shows
  /// now, in `container`) to where this view rests, on the transition's
  /// clock. The target is read again every frame: the incoming screen can
  /// still be settling. `closing` follows the shrinking page.
  ///
  /// A method with plain arguments, not a local closure with `[weak …]`
  /// captures: the optimizer inlined that closure into `startMorph` and
  /// destroyed its weak `partner` slot before reading it, which crashed
  /// every tap on a real iPhone (Release, TestFlight build 34).
  private func flyAcross(
    from first: CGRect, partner: FtMorphView, fromImage: UIImage, toImage: UIImage,
    container: UIView, fromView: UIView, toView: UIView, closing: Bool,
    clock: @escaping () -> CGFloat
  ) -> (flyer: MorphFlyer, driver: MorphDriver)? {
    guard first.width > 0, first.height > 0 else { return nil }
    let flyer = MorphFlyer(from: fromImage, to: toImage)
    flyer.frame = first
    flyer.layoutIfNeeded()
    container.addSubview(flyer)
    flying = true
    partner.flying = true
    hideForMorph()
    partner.hideForMorph()
    var start = first
    let driver = MorphDriver { [weak self, weak flyer, weak partner, weak container] in
      guard let self, let flyer, let container else { return }
      // Closing: the page shrinks into the row, so the piece starts from
      // where it shows in that page now and stays with it while it
      // lands, instead of leaving it behind.
      if closing, let partner, let live = partner.shownFrame(onPage: fromView) {
        start = container.convert(live, from: nil)
      }
      let p = min(max(clock(), 0), 1)
      let to = self.restingFrame(in: toView)
      flyer.frame = CGRect(
        x: start.minX + (to.minX - start.minX) * p,
        y: start.minY + (to.minY - start.minY) * p,
        width: start.width + (to.width - start.width) * p,
        height: start.height + (to.height - start.height) * p)
      flyer.progress = p
      self.hideForMorph()
      partner?.hideForMorph()
    }
    driver.tick()
    return (flyer, driver)
  }

  /// Where this view shows inside the zoom's shrinking page, in window
  /// space. The page on screen isn't this view's own tree (UIKit draws it
  /// through a portal in a morph container on the window, scaled), so the
  /// view's own frame never moves: find that scaled page and place this
  /// view in it. Nil when there's no such page.
  fileprivate func shownFrame(onPage page: UIView) -> CGRect? {
    guard let window,
      let shrunk = Self.shrunkPage(in: window.layer, size: page.bounds.size, depth: 0)
    else { return nil }
    let pres = shrunk.presentation() ?? shrunk
    let shown = pres.convert(pres.bounds, to: window.layer)
    let scale = shown.width / max(page.bounds.width, 1)
    let local = convert(bounds, to: page)
    return CGRect(
      x: shown.minX + local.minX * scale, y: shown.minY + local.minY * scale,
      width: local.width * scale, height: local.height * scale)
  }

  /// The layer the zoom scales to draw the closing page: one of the
  /// page's own size, scaled below 1. Skips React Native's own trees.
  private static func shrunkPage(in layer: CALayer, size: CGSize, depth: Int) -> CALayer? {
    guard depth < 14 else { return nil }
    let scale = (layer.presentation() ?? layer).transform.m11
    if scale > 0.05, scale < 0.995,
      abs(layer.bounds.width - size.width) < 1, abs(layer.bounds.height - size.height) < 1
    {
      return layer
    }
    if let owner = layer.delegate, String(describing: type(of: owner)).hasPrefix("RCT") {
      return nil
    }
    for sub in layer.sublayers ?? [] {
      if let hit = shrunkPage(in: sub, size: size, depth: depth + 1) { return hit }
    }
    return nil
  }

  /// After a finger-driven close: from `start` (window space, inside the
  /// small page) down onto this view's place, eased out, on the window so
  /// it outlives the transition's container. Shows this view on landing.
  private func dropIn(
    from first: CGRect, fromImage: UIImage, toImage: UIImage, screen: UIView,
    live: @escaping () -> CGRect?, landed: @escaping () -> Void
  ) {
    guard let window else {
      flying = false
      showAfterMorph()
      landed()
      return
    }
    let flyer = MorphFlyer(from: fromImage, to: toImage)
    flyer.frame = first
    flyer.layoutIfNeeded()
    window.addSubview(flyer)
    flying = true
    hideForMorph()
    var start = first
    let began = CACurrentMediaTime()
    let duration: CFTimeInterval = 0.45
    var driver: MorphDriver?
    driver = MorphDriver { [weak self, weak flyer] in
      guard let self, let flyer else {
        driver?.stop()
        driver = nil
        return
      }
      // Rides the shrinking page while it can still be found, so the
      // piece is carried down with it (like a window into the Dock)
      // rather than leaving it in mid-air.
      if let now = live() { start = now }
      let t = CGFloat(min((CACurrentMediaTime() - began) / duration, 1))
      // Ease in-out: stays with the page at first, settles at the end.
      let p = t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2
      let rest = self.restingFrame(in: screen)
      let to = window.convert(rest, from: nil)
      flyer.frame = CGRect(
        x: start.minX + (to.minX - start.minX) * p,
        y: start.minY + (to.minY - start.minY) * p,
        width: start.width + (to.width - start.width) * p,
        height: start.height + (to.height - start.height) * p)
      flyer.progress = p
      self.hideForMorph()
      if t >= 1 {
        driver?.stop()
        driver = nil
        flyer.removeFromSuperview()
        self.flying = false
        self.showAfterMorph()
        landed()
      }
    }
    driver?.tick()
  }

  /// Hidden with `isHidden`, not `alpha` or a mask: React Native sets the
  /// opacity and the mask again whenever the incoming screen re-renders
  /// mid-transition, and the real view then showed under the flyer. Each
  /// frame of the flight hides it again, in case.
  fileprivate func hideForMorph() {
    if !isHidden { isHidden = true }
    armWatchdog()
  }

  /// A hidden morph view must never stay hidden by mistake (a drag-down
  /// close that never reported its end left the row blank). Each frame:
  /// it may stay hidden while a flyer stands in for it, while a
  /// transition is running, or while parked under a screen that still
  /// shows its partner. Otherwise it shows.
  private func armWatchdog() {
    guard watchdog == nil else { return }
    // A slow check (10 a second): it runs as long as the screen above stays
    // open, and at the screen's full rate it kept ProMotion from idling.
    watchdog = MorphDriver(slow: true) { [weak self] in
      guard let self else { return }
      let keep: Bool
      if !self.isHidden {
        keep = false
      } else if self.flying {
        keep = true
      } else if self.window != nil, self.transitionCoordinator() != nil {
        keep = true
      } else if self.parked {
        keep = (Self.registry[self.morphId]?.allObjects ?? []).contains {
          $0 !== self && $0.window != nil
        }
      } else {
        keep = false
      }
      guard !keep else { return }
      self.watchdog?.stop()
      self.watchdog = nil
      if self.isHidden { self.showAfterMorph() }
    }
  }

  fileprivate func showAfterMorph() {
    isHidden = false
    morphing = false
    parked = false
  }

  fileprivate func park() {
    isHidden = true
    morphing = false
    flying = false
    parked = true
    armWatchdog()
  }

  /// Where this view is once `screen` stands still: its place inside the
  /// screen, so the zoom's transform on the screen doesn't count.
  private func restingFrame(in screen: UIView) -> CGRect {
    convert(bounds, to: screen).offsetBy(
      dx: screen.center.x - screen.bounds.width / 2,
      dy: screen.center.y - screen.bounds.height / 2)
  }

  /// The running push / pop this view's screen takes part in. The nearest
  /// controller can be one that isn't in the navigation tree (a row inside
  /// a SwiftUI List sits in a hosting controller), so walk up to the first
  /// one that has a coordinator.
  private func transitionCoordinator() -> UIViewControllerTransitionCoordinator? {
    var r: UIResponder? = self
    while let next = r?.next {
      if let vc = next as? UIViewController, let tc = vc.transitionCoordinator {
        return tc
      }
      r = next
    }
    return nil
  }

  /// This view as drawn, at screen scale (works off screen, unlike a
  /// snapshot view, which can come back blank before its first frame).
  /// Drawn even while hidden: a row parked under the screen that closes
  /// is hidden, and `render(in:)` draws a hidden layer as nothing, so the
  /// flight back faded into an empty picture and the row stayed blank
  /// until the transition ended.
  private func picture() -> UIImage? {
    guard bounds.width > 0, bounds.height > 0 else { return nil }
    let wasHidden = layer.isHidden
    layer.isHidden = false
    defer { layer.isHidden = wasHidden }
    let format = UIGraphicsImageRendererFormat()
    format.scale = window?.screen.scale ?? 3
    format.opaque = false
    return UIGraphicsImageRenderer(bounds: bounds, format: format).image { ctx in
      layer.render(in: ctx.cgContext)
    }
  }
}

/// The two pictures, each kept at its own shape (scaled by height, from the
/// leading edge) and cross-faded with `progress`, so text of another size
/// or length grows rather than stretches.
private final class MorphFlyer: UIView {
  private let fromView: UIImageView
  private let toView: UIImageView

  /// The swap is done by halfway: two pictures of one text at different
  /// sizes never line up exactly, so the less time both show, the less it
  /// doubles.
  var progress: CGFloat = 0 {
    didSet {
      let swap = min(max(progress / 0.5, 0), 1)
      fromView.alpha = 1 - swap
      toView.alpha = swap
    }
  }

  init(from: UIImage, to: UIImage) {
    fromView = UIImageView(image: from)
    toView = UIImageView(image: to)
    super.init(frame: .zero)
    isUserInteractionEnabled = false
    toView.alpha = 0
    addSubview(fromView)
    addSubview(toView)
  }

  required init?(coder: NSCoder) { fatalError() }

  override func layoutSubviews() {
    super.layoutSubviews()
    for v in [fromView, toView] {
      guard let size = v.image?.size, size.height > 0 else { continue }
      let h = bounds.height
      let w = h * size.width / size.height
      // From the leading edge, where both texts start.
      v.frame = CGRect(x: 0, y: 0, width: w, height: h)
    }
  }
}

/// Calls `step` every screen frame (or ~10 a second when `slow`) until
/// stopped.
private final class MorphDriver: NSObject {
  private let step: () -> Void
  private var link: CADisplayLink?

  /// `slow`: about 10 calls a second instead of every frame.
  init(slow: Bool = false, step: @escaping () -> Void) {
    self.step = step
    super.init()
    let link = CADisplayLink(target: self, selector: #selector(tick))
    if slow {
      link.preferredFrameRateRange = CAFrameRateRange(minimum: 8, maximum: 15, preferred: 10)
    }
    link.add(to: .main, forMode: .common)
    self.link = link
  }

  /// Kept alive through the step: a step may stop its own driver and drop
  /// the last reference to it (and so to the closure still running).
  @objc func tick() { withExtendedLifetime(self) { step() } }

  func stop() {
    link?.invalidate()
    link = nil
  }
}
