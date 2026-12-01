import AVFoundation

/// Configures the shared audio session for recording, and puts back what the app had before.
final class AudioSessionManager {
  private struct Configuration {
    let category: AVAudioSession.Category
    let mode: AVAudioSession.Mode
    let options: AVAudioSession.CategoryOptions
  }

  private let session = AVAudioSession.sharedInstance()
  private var previous: Configuration?

  func activate() throws {
    previous = Configuration(
      category: session.category,
      mode: session.mode,
      options: session.categoryOptions
    )
    try session.setCategory(
      .playAndRecord,
      mode: .measurement,
      options: [.defaultToSpeaker, .allowBluetoothHFP]
    )
    try session.setActive(true, options: .notifyOthersOnDeactivation)
  }

  func restore() {
    guard let previous else {
      return
    }
    self.previous = nil
    // Best effort: this fails when the app is still playing audio, which must not be cut off.
    // Deactivating lets other apps resume theirs.
    try? session.setActive(false, options: .notifyOthersOnDeactivation)
    try? session.setCategory(previous.category, mode: previous.mode, options: previous.options)
  }
}
