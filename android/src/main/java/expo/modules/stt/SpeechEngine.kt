package expo.modules.stt

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

private const val START_TIMEOUT_MS = 10_000L
private const val STOP_TIMEOUT_MS = 5_000L

/** Feeds one [SpeechSession] from a [SpeechRecognizer]. Only use it from the main thread. */
internal class SpeechEngine(
  private val context: Context,
  private val options: SpeechOptions
) : RecognitionListener {
  private val handler = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null
  private lateinit var session: SpeechSession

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
    // The recognition service is another process, which may hang and never answer.
    handler.postDelayed({
      session.fail(SpeechErrorCode.SERVICE_UNAVAILABLE, "The recognition service did not respond.")
    }, START_TIMEOUT_MS)
    try {
      recognizer = createRecognizer().also {
        it.setRecognitionListener(this)
        it.startListening(createIntent(context, options))
      }
    } catch (e: RuntimeException) {
      session.fail(SpeechErrorCode.SERVICE_UNAVAILABLE, e.message ?: e.toString())
    }
  }

  fun stop() {
    handler.postDelayed({ session.finish() }, STOP_TIMEOUT_MS)
    recognizer?.stopListening()
  }

  fun release() {
    handler.removeCallbacksAndMessages(null)
    val current = recognizer ?: return
    recognizer = null
    current.cancel()
    current.destroy()
  }

  override fun onReadyForSpeech(params: Bundle?) = markStarted()

  override fun onBeginningOfSpeech() = markStarted()

  override fun onPartialResults(partialResults: Bundle?) = deliver(partialResults, isFinal = false)

  override fun onResults(results: Bundle?) = deliver(results, isFinal = true)

  override fun onError(error: Int) {
    session.fail(toErrorCode(error), describeError(error))
  }

  override fun onRmsChanged(rmsdB: Float) = Unit

  override fun onBufferReceived(buffer: ByteArray?) = Unit

  override fun onEndOfSpeech() = Unit

  override fun onEvent(eventType: Int, params: Bundle?) = Unit

  private fun markStarted() {
    // Callbacks queued before release() may still arrive.
    if (!session.isStarting) return
    // Cancels the start timeout, which would otherwise end a healthy session.
    handler.removeCallbacksAndMessages(null)
    session.started()
  }

  private fun deliver(bundle: Bundle?, isFinal: Boolean) {
    val candidates =
      bundle?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty().filterNotNull()
    if (candidates.any { it.isNotBlank() }) markStarted()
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
        options.locale?.let { putExtra(RecognizerIntent.EXTRA_LANGUAGE, it) }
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
