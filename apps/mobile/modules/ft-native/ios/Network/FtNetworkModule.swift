import ExpoModulesCore
import Network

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
