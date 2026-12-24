import AudioToolbox
import Foundation

final class Sounds {
  private var ids: [String: SystemSoundID] = [:]

  func play(_ name: String) {
    guard name == "income" || name == "expense", let id = id(for: name) else { return }
    AudioServicesPlaySystemSound(id)
  }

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
