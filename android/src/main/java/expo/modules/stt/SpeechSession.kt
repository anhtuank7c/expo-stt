package expo.modules.stt

internal enum class SpeechErrorCode(val value: String) {
  NOT_ALLOWED("not-allowed"),
  LANGUAGE_NOT_SUPPORTED("language-not-supported"),
  NO_SPEECH("no-speech"),
  NETWORK("network"),
  AUDIO_CAPTURE("audio-capture"),
  BUSY("busy"),
  INTERRUPTED("interrupted"),
  SERVICE_UNAVAILABLE("service-unavailable"),
  ABORTED("aborted"),
  UNKNOWN("unknown")
}

internal sealed interface SpeechEvent {
  data object Start : SpeechEvent
  data class Result(val alternatives: List<String>, val isFinal: Boolean, val segment: Int) : SpeechEvent
  data class Error(val code: SpeechErrorCode, val message: String) : SpeechEvent
  data class End(val reason: String) : SpeechEvent
}

internal interface SpeechSessionDelegate {
  fun emit(event: SpeechEvent)
  fun onStarted()
  fun onStartFailed(code: SpeechErrorCode, message: String)

  /** Continuous sessions: start recognizing the next phrase. */
  fun onNextSegment()

  /** Release the recognizer. Called once, before the terminal event is emitted. */
  fun onClosed()
}

/**
 * Lifecycle of one recognition session. Only use it from the main thread.
 *
 * Keep in sync with `SpeechSession.ts` and `SpeechSession.swift`: the same rules are implemented
 * on each platform and covered by the same test cases.
 */
internal class SpeechSession(
  private val interimResults: Boolean,
  private val continuous: Boolean,
  private val delegate: SpeechSessionDelegate
) {
  private enum class State { STARTING, LISTENING, STOPPING, ENDED }

  private var state = State.STARTING
  private var pending: List<String>? = null
  private var segment = 0

  val isStarting get() = state == State.STARTING
  val isEnded get() = state == State.ENDED

  fun started() {
    if (!isStarting) return
    state = State.LISTENING
    delegate.onStarted()
    delegate.emit(SpeechEvent.Start)
  }

  fun result(candidates: List<String>, isFinal: Boolean) {
    if (isEnded) return
    val alternatives = candidates.filter { it.isNotBlank() }
    if (alternatives.isNotEmpty()) {
      started()
      pending = alternatives
    }
    if (isFinal) {
      finish()
    } else if (alternatives.isNotEmpty() && interimResults) {
      delegate.emit(SpeechEvent.Result(alternatives, isFinal = false, segment))
    }
  }

  /** The phrase is over: promote the last hypothesis, if there is one, to the final result. */
  fun finish() {
    if (isEnded) return
    val alternatives = pending
    if (continuous && state == State.LISTENING) {
      nextSegment()
    } else if (alternatives != null) {
      close("completed", SpeechEvent.Result(alternatives, isFinal = true, segment))
    } else if (state == State.STOPPING) {
      close("completed")
    } else {
      failNow(SpeechErrorCode.NO_SPEECH, "No speech was detected.")
    }
  }

  fun fail(code: SpeechErrorCode, message: String) {
    if (code == SpeechErrorCode.NO_SPEECH) finish() else failNow(code, message)
  }

  /** Returns whether the recognizer should be asked to finalize its result. */
  fun requestStop(): Boolean {
    if (isStarting) {
      abort()
      return false
    }
    if (state != State.LISTENING) return false
    state = State.STOPPING
    return true
  }

  fun abort() {
    if (isStarting) {
      failNow(SpeechErrorCode.ABORTED, "The session was cancelled before it started.")
    } else {
      close("aborted")
    }
  }

  private fun nextSegment() {
    pending?.let {
      pending = null
      delegate.emit(SpeechEvent.Result(it, isFinal = true, segment++))
      if (state != State.LISTENING) {
        finish()
        return
      }
    }
    delegate.onNextSegment()
  }

  private fun failNow(code: SpeechErrorCode, message: String) {
    if (isStarting) {
      state = State.ENDED
      delegate.onClosed()
      delegate.onStartFailed(code, message)
    } else {
      close("error", SpeechEvent.Error(code, message))
    }
  }

  private fun close(reason: String, before: SpeechEvent? = null) {
    if (isEnded) return
    state = State.ENDED
    delegate.onClosed()
    before?.let(delegate::emit)
    delegate.emit(SpeechEvent.End(reason))
  }
}
