import AVFoundation
import Speech

/// Feeds one `SpeechSession` from the microphone. Only use it from the main queue.
final class SpeechEngine {
  // iOS keeps listening forever. Android and browsers give up on silence, so we do too.
  private static let noSpeechTimeout: TimeInterval = 8
  private static let stopTimeout: TimeInterval = 5
  // A recognizer that fails at once would otherwise restart in a busy loop.
  private static let restartDelay: TimeInterval = 0.15

  private let options: SpeechOptions
  private let onVolume: (Float) -> Void
  private let audioSession = AudioSessionManager()
  private let audioEngine = AVAudioEngine()
  private let sink = AudioSink()
  private var isTapInstalled = false
  private var isEndingSegment = false
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var task: SFSpeechRecognitionTask?
  // The task does not keep its recognizer alive.
  private var recognizer: SFSpeechRecognizer?
  private var observers: [NSObjectProtocol] = []
  private var timer: Timer?
  private weak var session: SpeechSession?

  init(options: SpeechOptions, onVolume: @escaping (Float) -> Void) {
    self.options = options
    self.onVolume = onVolume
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

    do {
      try audioSession.activate()
      observeAudio()
      try startRecording()
    } catch {
      session.fail(.audioCapture, error.localizedDescription)
      return
    }
    startSegment()
    session.started()
  }

  /// The user is done: stops recording and waits for the final result.
  func stop() {
    stopRecording()
    guard request != nil else {
      // Between two phrases there is nothing to wait for.
      session?.finish()
      return
    }
    endSegment()
  }

  /// Keeps the microphone open, so that the next phrase is not cut off.
  func nextSegment() {
    endTask()
    schedule(after: Self.restartDelay) { [weak self] in
      self?.startSegment()
    }
  }

  func release() {
    timer?.invalidate()
    timer = nil
    observers.forEach(NotificationCenter.default.removeObserver)
    observers = []
    stopRecording()
    endTask()
    recognizer = nil
    audioSession.restore()
  }

  // MARK: - Recording

  private func startRecording() throws {
    let input = audioEngine.inputNode
    let format = input.outputFormat(forBus: 0)
    // installTap raises an Objective-C exception, which Swift cannot catch, on such a format.
    guard format.sampleRate > 0, format.channelCount > 0 else {
      throw MicrophoneUnavailableError()
    }
    // Runs on an audio thread: touches nothing but the sink.
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { [sink, weak self] buffer, _ in
      sink.append(buffer)
      if let level = sink.measure(buffer) {
        DispatchQueue.main.async {
          guard let self, self.isTapInstalled else {
            return
          }
          self.onVolume(level)
        }
      }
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

  private func startSegment() {
    guard let recognizer else {
      return
    }
    let request = SFSpeechAudioBufferRecognitionRequest()
    // Always on: silence detection relies on it.
    request.shouldReportPartialResults = true
    request.requiresOnDeviceRecognition = options.requiresOnDeviceRecognition
    request.contextualStrings = options.contextualStrings
    request.addsPunctuation = options.punctuation
    request.taskHint = .dictation
    self.request = request
    isEndingSegment = false
    sink.request = request

    task = recognizer.recognitionTask(with: request) { [weak self] result, error in
      DispatchQueue.main.async {
        // Ignore what is left of previous phrases.
        guard let self, self.request === request else {
          return
        }
        self.handle(result, error)
      }
    }
    schedule(after: Self.noSpeechTimeout) { [weak self] in
      self?.endSegment()
    }
  }

  /// Waits for the final result of the phrase.
  private func endSegment() {
    isEndingSegment = true
    sink.request = nil
    request?.endAudio()
    schedule(after: Self.stopTimeout) { [weak self] in
      self?.session?.finish()
    }
  }

  private func endTask() {
    sink.request = nil
    task?.cancel()
    task = nil
    request = nil
  }

  private func handle(_ result: SFSpeechRecognitionResult?, _ error: Error?) {
    guard let session, !session.isEnded else {
      return
    }
    if let result {
      let alternatives = result.transcriptions
        .prefix(max(1, options.maxAlternatives))
        .map(\.formattedString)
      let hasSpeech = alternatives.contains { !$0.isEmpty }
      if hasSpeech && !result.isFinal && !isEndingSegment {
        schedule(after: max(0, options.silenceTimeout / 1000)) { [weak self] in
          self?.endSegment()
        }
      }
      session.result(alternatives, isFinal: result.isFinal)
      if result.isFinal {
        return
      }
    }
    if let error, !session.isEnded {
      session.fail(Self.errorCode(for: error as NSError), error.localizedDescription)
    }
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

/// Hands audio from the audio thread to the request of the current phrase.
private final class AudioSink {
  private static let volumeInterval: TimeInterval = 0.066

  private let lock = NSLock()
  private var current: SFSpeechAudioBufferRecognitionRequest?
  // Only touched on the audio thread.
  private var lastVolumeAt: TimeInterval = 0

  var request: SFSpeechAudioBufferRecognitionRequest? {
    get { lock.withLock { current } }
    set { lock.withLock { current = newValue } }
  }

  func append(_ buffer: AVAudioPCMBuffer) {
    request?.append(buffer)
  }

  /// Loudness from 0 to 1, or nil when it is too early for another measurement.
  func measure(_ buffer: AVAudioPCMBuffer) -> Float? {
    let now = ProcessInfo.processInfo.systemUptime
    guard
      now - lastVolumeAt >= Self.volumeInterval,
      buffer.frameLength > 0,
      let samples = buffer.floatChannelData?[0]
    else {
      return nil
    }
    lastVolumeAt = now
    var sum: Float = 0
    for index in 0..<Int(buffer.frameLength) {
      sum += samples[index] * samples[index]
    }
    let rms = (sum / Float(buffer.frameLength)).squareRoot()
    // -50 dB and quieter is silence.
    let decibels = 20 * log10(max(rms, 1e-9))
    return min(1, max(0, (decibels + 50) / 50))
  }
}

private struct MicrophoneUnavailableError: LocalizedError {
  var errorDescription: String? {
    "The microphone is not available."
  }
}
