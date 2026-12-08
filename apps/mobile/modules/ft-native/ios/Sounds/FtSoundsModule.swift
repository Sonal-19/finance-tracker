import ExpoModulesCore

/// Short interface sounds (Sounds.swift). JS: `FtSounds` (src/sounds.ts).
public class FtSoundsModule: Module {
  private let sounds = Sounds()

  public func definition() -> ModuleDefinition {
    Name("FtSounds")

    /// "income" / "expense": the "saved" chimes.
    Function("playSound") { (name: String) in
      self.sounds.play(name)
    }
  }
}
