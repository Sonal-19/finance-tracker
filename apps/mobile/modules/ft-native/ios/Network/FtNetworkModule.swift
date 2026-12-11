import ExpoModulesCore
import Network

/// Whether the phone has a usable connection, and a "change" event when that flips. JS: `FtNetwork` (src/network.ts).
public class FtNetworkModule: Module {
  private let monitor = NWPathMonitor()

  public func definition() -> ModuleDefinition {
    Name("FtNetwork")
    Events("change")

    OnCreate {
      self.monitor.pathUpdateHandler = { [weak self] path in
        self?.sendEvent("change", ["online": path.status == .satisfied])
      }
      self.monitor.start(queue: DispatchQueue(label: "lol.u4.ft.network"))
    }

    OnDestroy { self.monitor.cancel() }

    Function("isOnline") { self.monitor.currentPath.status == .satisfied }
  }
}
