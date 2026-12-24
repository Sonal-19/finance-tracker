import ExpoModulesCore

public class FtChristmasModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtChristmas")

    Function("play") { (force: Bool) in
      DispatchQueue.main.async { ChristmasSceneKit.play(force: force) }
    }

    Function("stop") {
      DispatchQueue.main.async { ChristmasSceneKit.stop() }
    }
  }
}
