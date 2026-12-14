import ExpoModulesCore

/// 3D Christmas trees and gifts rising over the app (ChristmasSceneKit.swift).
/// JS: `FtChristmas` (src/christmas.ts).
public class FtChristmasModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtChristmas")

    /// force = play under Reduce Motion too.
    Function("play") { (force: Bool) in
      DispatchQueue.main.async { ChristmasSceneKit.play(force: force) }
    }

    Function("stop") {
      DispatchQueue.main.async { ChristmasSceneKit.stop() }
    }
  }
}
