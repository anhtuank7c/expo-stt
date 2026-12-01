package expo.modules.stt

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.SpeechRecognizer
import androidx.annotation.RequiresApi
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val SUPPORT_TIMEOUT_MS = 5_000L

class ExpoSttModule : Module() {
  private class Running(val session: SpeechSession, val engine: SpeechEngine)

  private val mainHandler = Handler(Looper.getMainLooper())

  // Only touched on the main thread.
  private var running: Running? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ExpoStt")

    Events("start", "result", "volume", "error", "end")

    AsyncFunction("start") { options: SpeechOptions, promise: Promise ->
      start(options, promise)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction<Unit>("stop") {
      running?.let { if (it.session.requestStop()) it.engine.endSegment() }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction<Unit>("abort") {
      running?.session?.abort()
    }.runOnQueue(Queues.MAIN)

    Function("getCapabilities") { _: String? ->
      val hasTextOptions = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
      mapOf(
        "recognition" to SpeechRecognizer.isRecognitionAvailable(context),
        "onDevice" to (
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
          ),
        "contextualStrings" to hasTextOptions,
        "punctuation" to hasTextOptions
      )
    }

    AsyncFunction("getSupportedLocalesAsync") { promise: Promise ->
      if (
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
        SpeechRecognizer.isRecognitionAvailable(context)
      ) {
        getSupportedLocales(promise)
      } else {
        promise.resolve(emptyList<String>())
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("getPermissionsAsync") { promise: Promise ->
      Permissions.getPermissionsWithPermissionsManager(
        appContext.permissions,
        promise,
        Manifest.permission.RECORD_AUDIO
      )
    }

    AsyncFunction("requestPermissionsAsync") { promise: Promise ->
      Permissions.askForPermissionsWithPermissionsManager(
        appContext.permissions,
        promise,
        Manifest.permission.RECORD_AUDIO
      )
    }

    // Android silences the microphone of apps in the background.
    OnActivityEntersBackground {
      mainHandler.post {
        running?.session?.fail(SpeechErrorCode.INTERRUPTED, "The app went to the background.")
      }
    }

    OnDestroy {
      // No JavaScript is left to notify, so skip the session and only free the microphone.
      mainHandler.post {
        running?.engine?.release()
        running = null
      }
    }
  }

  private fun start(options: SpeechOptions, promise: Promise) {
    if (running != null) {
      promise.reject(
        SpeechErrorCode.BUSY.value,
        "A speech recognition session is already running.",
        null
      )
      return
    }
    val permission = context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)
    if (permission != PackageManager.PERMISSION_GRANTED) {
      promise.reject(
        SpeechErrorCode.NOT_ALLOWED.value,
        "The microphone permission is missing. Call requestPermissionsAsync() first.",
        null
      )
      return
    }

    val engine = SpeechEngine(context, options) { sendEvent("volume", mapOf("level" to it)) }
    val session = SpeechSession(
      options.interimResults,
      options.continuous,
      object : SpeechSessionDelegate {
        override fun emit(event: SpeechEvent) = send(event)

        override fun onStarted() = promise.resolve(null)

        override fun onStartFailed(code: SpeechErrorCode, message: String) =
          promise.reject(code.value, message, null)

        override fun onNextSegment() = engine.nextSegment()

        override fun onClosed() {
          engine.release()
          running = null
        }
      }
    )
    running = Running(session, engine)
    engine.start(session)
  }

  private fun send(event: SpeechEvent) = when (event) {
    is SpeechEvent.Start -> sendEvent("start")
    is SpeechEvent.Result -> sendEvent(
      "result",
      mapOf(
        "transcript" to event.alternatives.first(),
        "alternatives" to event.alternatives,
        "isFinal" to event.isFinal,
        "segment" to event.segment
      )
    )
    is SpeechEvent.Error -> sendEvent(
      "error",
      mapOf("code" to event.code.value, "message" to event.message)
    )
    is SpeechEvent.End -> sendEvent("end", mapOf("reason" to event.reason))
  }

  @RequiresApi(Build.VERSION_CODES.TIRAMISU)
  private fun getSupportedLocales(promise: Promise) {
    val recognizer = SpeechRecognizer.createSpeechRecognizer(context)
    var isSettled = false
    val settle = { locales: List<String> ->
      if (!isSettled) {
        isSettled = true
        recognizer.destroy()
        promise.resolve(locales)
      }
    }
    // Services that do not implement this query never answer.
    mainHandler.postDelayed({ settle(emptyList()) }, SUPPORT_TIMEOUT_MS)
    recognizer.checkRecognitionSupport(
      SpeechEngine.createIntent(context, SpeechOptions()),
      { mainHandler.post(it) },
      object : RecognitionSupportCallback {
        override fun onSupportResult(support: RecognitionSupport) = settle(
          listOf(
            support.onlineLanguages,
            support.supportedOnDeviceLanguages,
            support.installedOnDeviceLanguages
          ).flatten().distinct().sorted()
        )

        override fun onError(error: Int) = settle(emptyList())
      }
    )
  }
}
