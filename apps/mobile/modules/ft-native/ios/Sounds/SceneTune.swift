import AVFoundation

/**
 A festival scene's tune (`Sounds/festive_<scene>.m4a`, the same tracks as
 the website's `public/sounds/festive-<scene>.mp3`, made by
 `scripts/festive-sounds.ts`), timed to its scene: music and effects only,
 no voice. Ambient session, like the "saved" chimes: it mixes with the
 user's music and the Ring/Silent switch mutes it. ChristmasSceneKit and
 FestivalKit start it only when a scene really plays (not under Reduce
 Motion) and stop it with the scene. Twin of SceneTune.kt.
 */
enum SceneTune {
  private static var player: AVAudioPlayer?
  private static var sessionReady = false

  /** `scene`: christmas, new_year, diwali, holi or eid. */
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

  /** Fades the tune out. */
  static func stop() {
    guard let p = player else { return }
    player = nil
    p.setVolume(0, fadeDuration: 0.4)
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { p.stop() }
  }
}

private final class Token {}
