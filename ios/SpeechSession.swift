import Foundation

enum SpeechErrorCode: String {
  case notAllowed = "not-allowed"
  case languageNotSupported = "language-not-supported"
  case noSpeech = "no-speech"
  case network
  case audioCapture = "audio-capture"
  case busy
  case interrupted
  case serviceUnavailable = "service-unavailable"
  case aborted
  case unknown
}

enum SpeechEvent {
  case start
  case result(alternatives: [String], isFinal: Bool, segment: Int)
  case error(code: SpeechErrorCode, message: String)
  case end(reason: String)
}

struct SpeechSessionDelegate {
  let emit: (SpeechEvent) -> Void
  let onStarted: () -> Void
  let onStartFailed: (SpeechErrorCode, String) -> Void
  /// Continuous sessions: start recognizing the next phrase.
  let onNextSegment: () -> Void
  /// Release the recognizer. Called once, before the terminal event is emitted.
  let onClosed: () -> Void
}

/**
 Lifecycle of one recognition session. Only use it from the main queue.

 Keep in sync with `SpeechSession.ts` and `SpeechSession.kt`: the same rules are implemented
 on each platform and covered by the same test cases.
 */
final class SpeechSession {
  private enum State {
    case starting, listening, stopping, ended
  }

  private let interimResults: Bool
  private let continuous: Bool
  private let delegate: SpeechSessionDelegate
  private var state = State.starting
  private var pending: [String]?
  private var segment = 0

  var isEnded: Bool {
    state == .ended
  }

  init(interimResults: Bool, continuous: Bool, delegate: SpeechSessionDelegate) {
    self.interimResults = interimResults
    self.continuous = continuous
    self.delegate = delegate
  }

  func started() {
    guard state == .starting else {
      return
    }
    state = .listening
    delegate.onStarted()
    delegate.emit(.start)
  }

  func result(_ candidates: [String], isFinal: Bool) {
    guard !isEnded else {
      return
    }
    let alternatives = candidates.filter {
      !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }
    if !alternatives.isEmpty {
      started()
      pending = alternatives
    }
    if isFinal {
      finish()
    } else if !alternatives.isEmpty && interimResults {
      delegate.emit(.result(alternatives: alternatives, isFinal: false, segment: segment))
    }
  }

  /// The phrase is over: promote the last hypothesis, if there is one, to the final result.
  func finish() {
    guard !isEnded else {
      return
    }
    if continuous && state == .listening {
      nextSegment()
    } else if let pending {
      close("completed", before: .result(alternatives: pending, isFinal: true, segment: segment))
    } else if state == .stopping {
      close("completed")
    } else {
      failNow(.noSpeech, "No speech was detected.")
    }
  }

  func fail(_ code: SpeechErrorCode, _ message: String) {
    if code == .noSpeech {
      finish()
    } else {
      failNow(code, message)
    }
  }

  /// Returns whether the recognizer should be asked to finalize its result.
  func requestStop() -> Bool {
    if state == .starting {
      abort()
      return false
    }
    guard state == .listening else {
      return false
    }
    state = .stopping
    return true
  }

  func abort() {
    if state == .starting {
      failNow(.aborted, "The session was cancelled before it started.")
    } else {
      close("aborted")
    }
  }

  private func nextSegment() {
    if let alternatives = pending {
      pending = nil
      segment += 1
      delegate.emit(.result(alternatives: alternatives, isFinal: true, segment: segment - 1))
      guard state == .listening else {
        finish()
        return
      }
    }
    delegate.onNextSegment()
  }

  private func failNow(_ code: SpeechErrorCode, _ message: String) {
    if state == .starting {
      state = .ended
      delegate.onClosed()
      delegate.onStartFailed(code, message)
    } else {
      close("error", before: .error(code: code, message: message))
    }
  }

  private func close(_ reason: String, before event: SpeechEvent? = nil) {
    guard !isEnded else {
      return
    }
    state = .ended
    delegate.onClosed()
    if let event {
      delegate.emit(event)
    }
    delegate.emit(.end(reason: reason))
  }
}
