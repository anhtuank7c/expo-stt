package expo.modules.stt

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

private const val START_TIMEOUT_MS = 10_000L
private const val STOP_TIMEOUT_MS = 5_000L

// Services need a moment between two phrases, or report that they are busy.
private const val RESTART_DELAY_MS = 150L
private const val MAX_RESTART_ATTEMPTS = 3
private const val VOLUME_INTERVAL_MS = 66L

/** Feeds one [SpeechSession] from a [SpeechRecognizer]. Only use it from the main thread. */
internal class SpeechEngine(
  private val context: Context,
  private val options: SpeechOptions,
  private val onVolume: (Float) -> Unit
) : RecognitionListener {
  private val handler = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null
  private lateinit var session: SpeechSession
  private var isEndingSegment = false
  private var isFirstSegment = true
  private var restartAttempts = 0
  private var lastVolumeAt = 0L

  fun start(session: SpeechSession) {
    this.session = session
    if (!isAvailable()) {
      session.fail(
        SpeechErrorCode.SERVICE_UNAVAILABLE,
        if (options.requiresOnDeviceRecognition) {
          "This device cannot recognize speech on-device."
        } else {
          "This device has no speech recognition service."
        }
      )
      return
    }
    startSegment()
  }

  private fun startSegment() {
    isEndingSegment = false
    // The recognition service is another process, which may hang and never answer.
    schedule(START_TIMEOUT_MS) {
      session.fail(SpeechErrorCode.SERVICE_UNAVAILABLE, "The recognition service did not respond.")
    }
    try {
      recognizer = createRecognizer().also {
        it.setRecognitionListener(this)
        it.startListening(createIntent(context, options))
      }
    } catch (e: RuntimeException) {
      session.fail(SpeechErrorCode.SERVICE_UNAVAILABLE, e.message ?: e.toString())
    }
  }

  /** Ends the phrase and waits for its final result. */
  fun endSegment() {
    val current = recognizer
    if (current == null) {
      // Between two phrases there is nothing to wait for.
      session.finish()
      return
    }
    isEndingSegment = true
    schedule(STOP_TIMEOUT_MS) { session.finish() }
    current.stopListening()
  }

  fun nextSegment() {
    release()
    isFirstSegment = false
    schedule(RESTART_DELAY_MS) { startSegment() }
  }

  fun release() {
    handler.removeCallbacksAndMessages(null)
    val current = recognizer ?: return
    recognizer = null
    current.cancel()
    current.destroy()
  }

  override fun onReadyForSpeech(params: Bundle?) = markReady()

  override fun onBeginningOfSpeech() = markReady()

  override fun onPartialResults(partialResults: Bundle?) = deliver(partialResults, isFinal = false)

  override fun onResults(results: Bundle?) = deliver(results, isFinal = true)

  override fun onError(error: Int) {
    if (recognizer == null) return
    // Services sometimes are not done with the previous phrase yet.
    val isTransient = error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || error == 11
    if (isTransient && !isFirstSegment && !isEndingSegment && restartAttempts < MAX_RESTART_ATTEMPTS) {
      restartAttempts++
      nextSegment()
      return
    }
    session.fail(toErrorCode(error), describeError(error))
  }

  override fun onRmsChanged(rmsdB: Float) {
    val now = SystemClock.uptimeMillis()
    if (recognizer == null || now - lastVolumeAt < VOLUME_INTERVAL_MS) return
    lastVolumeAt = now
    // Undocumented, but services report about -2 dB for silence and 10 dB for loud speech.
    onVolume(((rmsdB + 2) / 12).coerceIn(0f, 1f))
  }

  override fun onBufferReceived(buffer: ByteArray?) = Unit

  override fun onEndOfSpeech() = Unit

  override fun onEvent(eventType: Int, params: Bundle?) = Unit

  private fun markReady() {
    // Callbacks queued before release() may still arrive.
    if (recognizer == null || isEndingSegment) return
    // Cancels the start timeout, which would otherwise end a healthy session.
    handler.removeCallbacksAndMessages(null)
    session.started()
  }

  private fun schedule(delay: Long, action: () -> Unit) {
    handler.removeCallbacksAndMessages(null)
    handler.postDelayed(action, delay)
  }

  private fun deliver(bundle: Bundle?, isFinal: Boolean) {
    if (recognizer == null) return
    val candidates =
      bundle?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty().filterNotNull()
    val hasSpeech = candidates.any { it.isNotBlank() }
    if (hasSpeech) {
      restartAttempts = 0
      markReady()
      if (!isFinal && !isEndingSegment) schedule(options.silenceMillis) { endSegment() }
    }
    session.result(candidates.take(options.maxAlternatives.coerceAtLeast(1)), isFinal)
  }

  private fun isAvailable() = if (options.requiresOnDeviceRecognition) {
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
  } else {
    SpeechRecognizer.isRecognitionAvailable(context)
  }

  private fun createRecognizer(): SpeechRecognizer =
    if (options.requiresOnDeviceRecognition && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
    } else {
      SpeechRecognizer.createSpeechRecognizer(context)
    }

  companion object {
    fun createIntent(context: Context, options: SpeechOptions) =
      Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(
          RecognizerIntent.EXTRA_LANGUAGE_MODEL,
          RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
        )
        putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
        // Always on: the last hypothesis becomes the result when the service reports none.
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, options.maxAlternatives.coerceAtLeast(1))
        // Only a hint: many services ignore it, so the engine also keeps its own timer.
        putExtra(
          RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS,
          options.silenceMillis
        )
        options.locale?.let { putExtra(RecognizerIntent.EXTRA_LANGUAGE, it) }
        if (options.requiresOnDeviceRecognition) {
          putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          if (options.contextualStrings.isNotEmpty()) {
            putStringArrayListExtra(
              RecognizerIntent.EXTRA_BIASING_STRINGS,
              ArrayList(options.contextualStrings)
            )
          }
          if (options.punctuation) {
            putExtra(
              RecognizerIntent.EXTRA_ENABLE_FORMATTING,
              RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY
            )
          }
        }
      }

    // The values are spelled out because some constants are newer than the minimum SDK.
    fun toErrorCode(error: Int) = when (error) {
      1, 2 -> SpeechErrorCode.NETWORK // ERROR_NETWORK_TIMEOUT, ERROR_NETWORK
      3 -> SpeechErrorCode.AUDIO_CAPTURE // ERROR_AUDIO
      // ERROR_SERVER, ERROR_TOO_MANY_REQUESTS, ERROR_SERVER_DISCONNECTED
      4, 10, 11 -> SpeechErrorCode.SERVICE_UNAVAILABLE
      6, 7 -> SpeechErrorCode.NO_SPEECH // ERROR_SPEECH_TIMEOUT, ERROR_NO_MATCH
      8 -> SpeechErrorCode.BUSY // ERROR_RECOGNIZER_BUSY
      9 -> SpeechErrorCode.NOT_ALLOWED // ERROR_INSUFFICIENT_PERMISSIONS
      // ERROR_LANGUAGE_NOT_SUPPORTED, ERROR_LANGUAGE_UNAVAILABLE
      12, 13 -> SpeechErrorCode.LANGUAGE_NOT_SUPPORTED
      else -> SpeechErrorCode.UNKNOWN // 5 is ERROR_CLIENT
    }

    private fun describeError(error: Int): String {
      val description = when (toErrorCode(error)) {
        SpeechErrorCode.NETWORK -> "The network is unavailable or too slow."
        SpeechErrorCode.AUDIO_CAPTURE -> "The microphone could not be recorded."
        SpeechErrorCode.SERVICE_UNAVAILABLE -> "The recognition service failed."
        SpeechErrorCode.NO_SPEECH -> "No speech was detected."
        SpeechErrorCode.BUSY -> "The recognition service is busy."
        SpeechErrorCode.NOT_ALLOWED -> "The microphone permission is missing."
        SpeechErrorCode.LANGUAGE_NOT_SUPPORTED -> "The language is unsupported or not downloaded."
        else -> "Speech recognition failed."
      }
      return "$description (SpeechRecognizer error $error)"
    }
  }
}
