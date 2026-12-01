import ExpoModulesCore
import Speech

struct SpeechOptions: Record {
  @Field var locale: String?
  @Field var continuous: Bool = false
  @Field var interimResults: Bool = true
  @Field var maxAlternatives: Int = 1
  @Field var silenceTimeout: Double = 2000
  @Field var contextualStrings: [String] = []
  @Field var punctuation: Bool = true
  @Field var requiresOnDeviceRecognition: Bool = false
}

public class ExpoSttModule: Module {
  // Only touched on the main queue.
  private var session: SpeechSession?
  private var engine: SpeechEngine?

  public func definition() -> ModuleDefinition {
    Name("ExpoStt")

    Events("start", "result", "volume", "error", "end")

    OnCreate {
      self.appContext?.permissions?.register([SpeechPermissionRequester()])
    }

    OnDestroy {
      // No JavaScript is left to notify, so skip the session and only free the microphone.
      let engine = self.engine
      self.engine = nil
      self.session = nil
      DispatchQueue.main.async {
        engine?.release()
      }
    }

    OnAppEntersBackground {
      DispatchQueue.main.async { [weak self] in
        self?.session?.fail(.interrupted, "The app went to the background.")
      }
    }

    AsyncFunction("start") { (options: SpeechOptions, promise: Promise) in
      self.start(options, promise)
    }.runOnQueue(.main)

    AsyncFunction("stop") {
      if self.session?.requestStop() == true {
        self.engine?.stop()
      }
    }.runOnQueue(.main)

    AsyncFunction("abort") {
      self.session?.abort()
    }.runOnQueue(.main)

    Function("getCapabilities") { (locale: String?) -> [String: Bool] in
      let recognizer = SFSpeechRecognizer(locale: locale.map(Locale.init(identifier:)) ?? Locale.current)
      return [
        "recognition": recognizer?.isAvailable ?? false,
        "onDevice": recognizer?.supportsOnDeviceRecognition ?? false,
        "contextualStrings": true,
        "punctuation": true
      ]
    }

    AsyncFunction("getSupportedLocalesAsync") { () -> [String] in
      return SFSpeechRecognizer.supportedLocales()
        .map { $0.identifier.replacingOccurrences(of: "_", with: "-") }
        .sorted()
    }

    AsyncFunction("getPermissionsAsync") { (promise: Promise) in
      self.appContext?.permissions?.getPermissionUsingRequesterClass(
        SpeechPermissionRequester.self,
        resolve: promise.legacyResolver,
        reject: promise.legacyRejecter
      )
    }

    AsyncFunction("requestPermissionsAsync") { (promise: Promise) in
      self.appContext?.permissions?.askForPermission(
        usingRequesterClass: SpeechPermissionRequester.self,
        resolve: promise.legacyResolver,
        reject: promise.legacyRejecter
      )
    }
  }

  private func start(_ options: SpeechOptions, _ promise: Promise) {
    guard session == nil else {
      promise.reject(
        SpeechErrorCode.busy.rawValue,
        "A speech recognition session is already running."
      )
      return
    }
    let permissions = appContext?.permissions
    guard
      SpeechPermissionRequester.missingUsageKeys.isEmpty,
      permissions?.hasGrantedPermission(usingRequesterClass: SpeechPermissionRequester.self) == true
    else {
      promise.reject(
        SpeechErrorCode.notAllowed.rawValue,
        "Microphone or speech recognition permission is missing. Call requestPermissionsAsync() first."
      )
      return
    }

    let engine = SpeechEngine(options: options) { [weak self] level in
      self?.sendEvent("volume", ["level": level])
    }
    let session = SpeechSession(
      interimResults: options.interimResults,
      continuous: options.continuous,
      delegate: SpeechSessionDelegate(
        emit: { [weak self] event in
          self?.send(event)
        },
        onStarted: {
          promise.resolve()
        },
        onStartFailed: { code, message in
          promise.reject(code.rawValue, message)
        },
        onNextSegment: { [weak engine] in
          engine?.nextSegment()
        },
        onClosed: { [weak self] in
          engine.release()
          self?.engine = nil
          self?.session = nil
        }
      )
    )
    self.engine = engine
    self.session = session
    engine.start(session)
  }

  private func send(_ event: SpeechEvent) {
    switch event {
    case .start:
      sendEvent("start")
    case .result(let alternatives, let isFinal, let segment):
      sendEvent("result", [
        "transcript": alternatives[0],
        "alternatives": alternatives,
        "isFinal": isFinal,
        "segment": segment
      ])
    case .error(let code, let message):
      sendEvent("error", ["code": code.rawValue, "message": message])
    case .end(let reason):
      sendEvent("end", ["reason": reason])
    }
  }
}
