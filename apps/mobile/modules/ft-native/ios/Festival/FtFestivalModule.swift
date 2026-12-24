import ExpoModulesCore

public class FtFestivalModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtFestival")

    Function("play") { (theme: String, year: Int, force: Bool) in
      DispatchQueue.main.async { FestivalKit.play(theme: theme, year: year, force: force) }
    }

    Function("stop") {
      DispatchQueue.main.async { FestivalKit.stop() }
    }
  }
}
