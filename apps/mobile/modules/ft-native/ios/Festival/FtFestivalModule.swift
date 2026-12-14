import ExpoModulesCore

/// The festival shows over the app (FestivalKit.swift). JS: `FtFestival`
/// (src/festival.ts).
public class FtFestivalModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtFestival")

    /// theme: new_year | diwali | holi | eid; force = play under Reduce
    /// Motion too.
    Function("play") { (theme: String, year: Int, force: Bool) in
      DispatchQueue.main.async { FestivalKit.play(theme: theme, year: year, force: force) }
    }

    Function("stop") {
      DispatchQueue.main.async { FestivalKit.stop() }
    }
  }
}
