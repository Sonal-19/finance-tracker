import ExpoModulesCore
import UIKit

public class FtTabBarModule: Module {
  private weak var bar: UITabBar?
  private var watches: [NSKeyValueObservation] = []
  private var minimized = false
  private var tries = 0

  public func definition() -> ModuleDefinition {
    Name("FtTabBar")
    Events("onChange")

    AsyncFunction("watch") { () -> Bool in
      self.tries = 0
      self.attach()
      return self.minimized
    }.runOnQueue(.main)

    OnDestroy {
      DispatchQueue.main.async { self.detach() }
    }
  }

  private func attach() {
    if let bar, bar.window != nil {
      if watches.count != bar.subviews.count { watch(bar) }
      return
    }
    guard let found = Self.findBar() else {
      tries += 1
      if tries <= 20 {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
          self?.attach()
        }
      }
      return
    }
    watch(found)
  }

  private func watch(_ found: UITabBar) {
    detach()
    bar = found
    guard #available(iOS 26.0, *) else { return }
    watches = found.subviews.map { platter in
      platter.observe(\.isHidden, options: [.new]) { [weak self] view, change in
        guard change.newValue == false, let self, let bar = self.bar else { return }
        self.set(minimized: view.bounds.width <= bar.bounds.width / 2)
      }
    }
    set(minimized: Self.isMinimized(found), force: true)
  }

  private func detach() {
    watches.forEach { $0.invalidate() }
    watches = []
  }

  private func set(minimized now: Bool, force: Bool = false) {
    if now == minimized && !force { return }
    minimized = now
    sendEvent("onChange", ["minimized": now])
  }

  private static func isMinimized(_ bar: UITabBar) -> Bool {
    let half = bar.bounds.width / 2
    let shown = bar.subviews.filter { !$0.isHidden && $0.alpha > 0.01 }
    let wide = bar.subviews.filter { $0.bounds.width > half }
    guard !wide.isEmpty else { return false }
    return wide.allSatisfy { $0.isHidden } && shown.contains { $0.bounds.width <= half }
  }

  private static func findBar() -> UITabBar? {
    let windows = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
      .sorted { a, _ in a.isKeyWindow }
    for window in windows {
      if let bar = search(window) { return bar }
    }
    return nil
  }

  private static func search(_ view: UIView) -> UITabBar? {
    if let bar = view as? UITabBar { return bar }
    for sub in view.subviews {
      if let bar = search(sub) { return bar }
    }
    return nil
  }
}
