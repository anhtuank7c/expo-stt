import AVFoundation
import Speech

/// Feeds one `SpeechSession` from the microphone. Only use it from the main queue.
final class SpeechEngine {
  // iOS keeps listening forever. Android and browsers end the utterance themselves, so we do too.
  private static let noSpeechTimeout: TimeInterval = 8
  private static let endOfSpeechTimeout: TimeInterval = 2
  private static let stopTimeout: TimeInterval = 5

  private let options: SpeechOptions
  private let audioSession = AudioSessionManager()
  private let audioEngine = AVAudioEngine()
  private var isTapInstalled = false
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var task: SFSpeechRecognitionTask?
  // The task does not keep its recognizer alive.
  private var recognizer: SFSpeechRecognizer?
  private var observers: [NSObjectProtocol] = []
  private var timer: Timer?
  private weak var session: SpeechSession?

  init(options: SpeechOptions) {
    self.options = options
  }

  func start(_ session: SpeechSession) {
    self.session = session

    let locale = options.locale.map(Locale.init(identifier:)) ?? Locale.current
    guard let recognizer = SFSpeechRecognizer(locale: locale) else {
      session.fail(.languageNotSupported, "Speech recognition does not support \(locale.identifier).")
      return
    }
    if options.requiresOnDeviceRecognition && !recognizer.supportsOnDeviceRecognition {
      session.fail(
        .languageNotSupported,
        "On-device speech recognition is not available for \(locale.identifier)."
      )
      return
    }
    guard recognizer.isAvailable else {
      session.fail(.serviceUnavailable, "Speech recognition is not available right now.")
      return
    }
    self.recognizer = recognizer

    let request = SFSpeechAudioBufferRecognitionRequest()
    // Always on: silence detection relies on it.
    request.shouldReportPartialResults = true
    request.requiresOnDeviceRecognition = options.requiresOnDeviceRecognition
    request.taskHint = .dictation
    self.request = request

    do {
      try audioSession.activate()
      observeAudio()
      try startRecording(into: request)
    } catch {
      session.fail(.audioCapture, error.localizedDescription)
      return
    }

    task = recognizer.recognitionTask(with: request) { [weak self] result, error in
      DispatchQueue.main.async {
        self?.handle(result, error)
      }
    }
    schedule(after: Self.noSpeechTimeout) { [weak self] in
      self?.endUtterance()
    }
    session.started()
  }

  /// Stops recording and waits for the recognizer to deliver its final result.
  func stop() {
    stopRecording()
    request?.endAudio()
    schedule(after: Self.stopTimeout) { [weak self] in
      self?.session?.finish()
    }
  }

  func release() {
    timer?.invalidate()
    timer = nil
    observers.forEach(NotificationCenter.default.removeObserver)
    observers = []
    stopRecording()
    task?.cancel()
    task = nil
    request = nil
    recognizer = nil
    audioSession.restore()
  }

  // MARK: - Recording

  private func startRecording(into request: SFSpeechAudioBufferRecognitionRequest) throws {
    let input = audioEngine.inputNode
    let format = input.outputFormat(forBus: 0)
    // installTap raises an Objective-C exception, which Swift cannot catch, on such a format.
    guard format.sampleRate > 0, format.channelCount > 0 else {
      throw MicrophoneUnavailableError()
    }
    // Captures the request itself: this block runs on an audio thread.
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
      request.append(buffer)
    }
    isTapInstalled = true
    audioEngine.prepare()
    try audioEngine.start()
  }

  private func stopRecording() {
    audioEngine.stop()
    if isTapInstalled {
      audioEngine.inputNode.removeTap(onBus: 0)
      isTapInstalled = false
    }
  }

  private func observeAudio() {
    let center = NotificationCenter.default
    observers.append(
      center.addObserver(
        forName: AVAudioSession.interruptionNotification,
        object: nil,
        queue: .main
      ) { [weak self] notification in
        let type = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        if type == AVAudioSession.InterruptionType.began.rawValue {
          self?.session?.fail(.interrupted, "The audio session was interrupted.")
        }
      }
    )
    // The engine stops itself when the input changes, for instance when a headset is unplugged.
    observers.append(
      center.addObserver(
        forName: .AVAudioEngineConfigurationChange,
        object: audioEngine,
        queue: .main
      ) { [weak self] _ in
        guard let self, self.isTapInstalled, !self.audioEngine.isRunning else {
          return
        }
        self.session?.fail(.interrupted, "The audio input changed.")
      }
    )
  }

  // MARK: - Recognition

  private func handle(_ result: SFSpeechRecognitionResult?, _ error: Error?) {
    guard let session, !session.isEnded else {
      return
    }
    if let result {
      let alternatives = result.transcriptions
        .prefix(max(1, options.maxAlternatives))
        .map(\.formattedString)
      session.result(alternatives, isFinal: result.isFinal)
      if !session.isEnded && isTapInstalled && alternatives.contains(where: { !$0.isEmpty }) {
        schedule(after: Self.endOfSpeechTimeout) { [weak self] in
          self?.endUtterance()
        }
      }
    }
    if let error, !session.isEnded {
      session.fail(Self.errorCode(for: error as NSError), error.localizedDescription)
    }
  }

  /// The user stopped talking. Unlike `requestStop()`, silence still counts as `no-speech`.
  private func endUtterance() {
    stop()
  }

  private static func errorCode(for error: NSError) -> SpeechErrorCode {
    switch (error.domain, error.code) {
    case (NSURLErrorDomain, _):
      return .network
    // Undocumented, but stable for years: 203 and 1110 mean that nothing was recognized.
    case ("kAFAssistantErrorDomain", 203), ("kAFAssistantErrorDomain", 1110):
      return .noSpeech
    case ("kAFAssistantErrorDomain", 1700):
      return .notAllowed
    // The on-device model is missing.
    case ("kLSRErrorDomain", 102), ("kLSRErrorDomain", 201):
      return .languageNotSupported
    // The recognition process crashed or is unreachable.
    case ("kAFAssistantErrorDomain", 1101), ("kAFAssistantErrorDomain", 1107):
      return .serviceUnavailable
    default:
      return .unknown
    }
  }

  private func schedule(after interval: TimeInterval, _ action: @escaping () -> Void) {
    timer?.invalidate()
    let timer = Timer(timeInterval: interval, repeats: false) { _ in action() }
    // The common modes keep it firing while the user scrolls.
    RunLoop.main.add(timer, forMode: .common)
    self.timer = timer
  }
}

private struct MicrophoneUnavailableError: LocalizedError {
  var errorDescription: String? {
    "The microphone is not available."
  }
}
