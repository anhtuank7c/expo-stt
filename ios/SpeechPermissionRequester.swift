import AVFoundation
import ExpoModulesCore
import Speech

/**
 Recognition needs two permissions, which this requester presents as one.
 It has its own type so that it does not replace the `audioRecording` requester of other modules.
 */
public class SpeechPermissionRequester: NSObject, EXPermissionsRequester {
  private static let usageKeys = [
    "NSMicrophoneUsageDescription",
    "NSSpeechRecognitionUsageDescription"
  ]

  /// Asking for a permission without its usage description makes iOS kill the app.
  static var missingUsageKeys: [String] {
    usageKeys.filter { Bundle.main.object(forInfoDictionaryKey: $0) == nil }
  }

  public static func permissionType() -> String {
    return "expoSttSpeechRecognition"
  }

  public func getPermissions() -> [AnyHashable: Any] {
    let microphone = AVAudioSession.sharedInstance().recordPermission
    let speech = SFSpeechRecognizer.authorizationStatus()
    let status: EXPermissionStatus

    if microphone == .denied || speech == .denied || speech == .restricted {
      status = EXPermissionStatusDenied
    } else if microphone == .granted && speech == .authorized {
      status = EXPermissionStatusGranted
    } else {
      status = EXPermissionStatusUndetermined
    }
    return ["status": status.rawValue]
  }

  public func requestPermissions(
    resolver resolve: @escaping EXPromiseResolveBlock,
    rejecter reject: @escaping EXPromiseRejectBlock
  ) {
    let missing = Self.missingUsageKeys
    guard missing.isEmpty else {
      reject(
        SpeechErrorCode.notAllowed.rawValue,
        "Info.plist is missing \(missing.joined(separator: ", ")). Add the expo-stt config plugin.",
        nil
      )
      return
    }
    AVAudioSession.sharedInstance().requestRecordPermission { granted in
      // Without the microphone there is no point in asking for more.
      guard granted else {
        resolve(self.getPermissions())
        return
      }
      SFSpeechRecognizer.requestAuthorization { _ in
        resolve(self.getPermissions())
      }
    }
  }
}
