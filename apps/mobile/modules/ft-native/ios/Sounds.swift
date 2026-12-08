import AudioToolbox
import Foundation

/**
 The short "saved" chimes (sounds/, made by scripts/make-sounds.ts) as
 system sounds, Apple's API for interface sounds: silent with the
 Ring/Silent switch, mixed over music, no audio session to manage.
 Twin of Sounds.kt.
 */
final class Sounds {
  private var ids: [String: SystemSoundID] = [:]

  func play(_ name: String) {
    guard name == "income" || name == "expense", let id = id(for: name) else { return }
    AudioServicesPlaySystemSound(id)
  }

  /// Loaded once per sound; system sounds stay registered for the app's life.
  private func id(for name: String) -> SystemSoundID? {
    if let id = ids[name] { return id }
    let file = "saved_\(name)"
    guard
      let url = Bundle.main.url(forResource: file, withExtension: "wav")
        ?? Bundle(for: Sounds.self).url(forResource: file, withExtension: "wav")
    else { return nil }
    var id: SystemSoundID = 0
    guard AudioServicesCreateSystemSoundID(url as CFURL, &id) == kAudioServicesNoError else {
      return nil
    }
    ids[name] = id
    return id
  }
}
