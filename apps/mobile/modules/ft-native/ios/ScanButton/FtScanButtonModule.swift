import ExpoModulesCore
import UIKit

/// The AI scan button in the nav bar of Home and Transactions: a clear
/// Liquid Glass circle with a tinted sparkle (bordered gray before iOS 26).
/// Tap: a native menu, Scan with camera · Choose a photo. Touch and hold:
/// straight into the camera (Photos where there's no camera).
///
/// UIKit's own bar-button menus work the other way round (tap = action,
/// hold = menu, or the menu opens on touch-down so a hold can't be told
/// apart), so this is a small view of its own, placed with
/// `Stack.Toolbar.View`. The visible button takes the touches; the menu
/// belongs to a second button behind it, opened with
/// `performPrimaryAction()` on a tap. A hold cancels the tap.
///
/// JS: `<ScanButtonView>` in components/scan-button.tsx; `FtScanButton`
/// (src/scan-button.ts) only says whether this build has it.
public class FtScanButtonModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtScanButton")

    View(FtScanButtonView.self) {
      /// `{ source: "camera" | "photos", held: boolean }`
      Events("onPick")

      Prop("color") { (view: FtScanButtonView, color: UIColor) in
        view.color = color
      }
      /// False where there's no camera (the Simulator): Photos only.
      Prop("camera") { (view: FtScanButtonView, on: Bool) in
        view.camera = on
      }
      Prop("label") { (view: FtScanButtonView, label: String) in
        view.button.accessibilityLabel = label
      }
    }
  }
}

final class FtScanButtonView: ExpoView {
  let onPick = EventDispatcher()
  let button = UIButton(type: .system)
  /// Holds the menu; sits behind `button`, so it never gets a touch itself.
  private let menuHost = UIButton(type: .custom)

  var color: UIColor = .systemPurple { didSet { restyle() } }
  var camera = true { didSet { menuHost.menu = makeMenu() } }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    menuHost.showsMenuAsPrimaryAction = true
    menuHost.menu = makeMenu()
    addSubview(menuHost)
    addSubview(button)

    button.accessibilityLabel = "Scan a bill with AI"
    button.accessibilityHint = "Touch and hold to open the camera"
    button.addAction(UIAction { [weak self] _ in self?.showMenu() }, for: .primaryActionTriggered)
    let hold = UILongPressGestureRecognizer(target: self, action: #selector(held(_:)))
    hold.minimumPressDuration = 0.4
    button.addGestureRecognizer(hold)
    restyle()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    button.frame = bounds
    menuHost.frame = bounds
  }

  private func restyle() {
    var cfg: UIButton.Configuration
    if #available(iOS 26.0, *) {
      cfg = .glass()
    } else {
      cfg = .gray()
    }
    cfg.cornerStyle = .capsule
    // In its own colour: the glass style would otherwise draw it white.
    cfg.image = UIImage(
      systemName: "sparkles",
      withConfiguration: UIImage.SymbolConfiguration(pointSize: 17, weight: .semibold)
    )?.withTintColor(color, renderingMode: .alwaysOriginal)
    cfg.baseForegroundColor = color
    cfg.contentInsets = .zero
    button.configuration = cfg
    button.tintColor = color
  }

  private func makeMenu() -> UIMenu {
    var items: [UIMenuElement] = []
    if camera {
      items.append(
        UIAction(title: "Scan with camera", image: UIImage(systemName: "doc.viewfinder")) {
          [weak self] _ in self?.pick("camera", held: false)
        })
    }
    items.append(
      UIAction(title: "Choose a photo", image: UIImage(systemName: "photo.on.rectangle")) {
        [weak self] _ in self?.pick("photos", held: false)
      })
    return UIMenu(children: items)
  }

  private func showMenu() {
    if #available(iOS 17.4, *) {
      menuHost.performPrimaryAction()
    } else {
      pick(camera ? "camera" : "photos", held: false)
    }
  }

  @objc private func held(_ g: UILongPressGestureRecognizer) {
    guard g.state == .began else { return }
    UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
    pick(camera ? "camera" : "photos", held: true)
  }

  private func pick(_ source: String, held: Bool) {
    onPick(["source": source, "held": held])
  }
}
