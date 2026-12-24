import AVFoundation

enum SceneTune {
  private static var player: AVAudioPlayer?
  private static var sessionReady = false

  static func play(_ scene: String) {
    stop()
    if !sessionReady {
      try? AVAudioSession.sharedInstance().setCategory(.ambient, options: [.mixWithOthers])
      sessionReady = true
    }
    let name = "festive_\(scene)"
    guard
      let url = Bundle.main.url(forResource: name, withExtension: "m4a")
        ?? Bundle(for: Token.self).url(forResource: name, withExtension: "m4a"),
      let p = try? AVAudioPlayer(contentsOf: url)
    else { return }
    p.volume = 1
    p.play()
    player = p
  }

  static func stop() {
    guard let p = player else { return }
    player = nil
    p.setVolume(0, fadeDuration: 0.4)
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { p.stop() }
  }
}

private final class Token {}
