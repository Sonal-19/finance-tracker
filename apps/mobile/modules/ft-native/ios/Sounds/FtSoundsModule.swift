import ExpoModulesCore

public class FtSoundsModule: Module {
  private let sounds = Sounds()

  public func definition() -> ModuleDefinition {
    Name("FtSounds")

    Function("playSound") { (name: String) in
      self.sounds.play(name)
    }
  }
}
