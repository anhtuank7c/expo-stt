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

  private static var microphoneStatus: EXPermissionStatus {
    if #available(iOS 17.0, *) {
      switch AVAudioApplication.shared.recordPermission {
      case .granted:
        return EXPermissionStatusGranted
      case .denied:
        return EXPermissionStatusDenied
      default:
        return EXPermissionStatusUndetermined
      }
    }
    // Deprecated, but there is nothing else before iOS 17.
    switch AVAudioSession.sharedInstance().recordPermission {
    case .granted:
      return EXPermissionStatusGranted
    case .denied:
      return EXPermissionStatusDenied
    default:
      return EXPermissionStatusUndetermined
    }
  }

  private static func requestMicrophone(_ completion: @escaping @Sendable (Bool) -> Void) {
    if #available(iOS 17.0, *) {
      AVAudioApplication.requestRecordPermission(completionHandler: completion)
    } else {
      AVAudioSession.sharedInstance().requestRecordPermission(completion)
    }
  }

  public static func permissionType() -> String {
    return "expoSttSpeechRecognition"
  }

  public func getPermissions() -> [AnyHashable: Any] {
    return Self.permissions
  }

  // Static, because the system calls back on any thread and the requester is not Sendable.
  private static var permissions: [AnyHashable: Any] {
    let microphone = microphoneStatus
    let speech = SFSpeechRecognizer.authorizationStatus()
    let status: EXPermissionStatus

    if microphone == EXPermissionStatusDenied || speech == .denied || speech == .restricted {
      status = EXPermissionStatusDenied
    } else if microphone == EXPermissionStatusGranted && speech == .authorized {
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
    Self.requestMicrophone { granted in
      // Without the microphone there is no point in asking for more.
      guard granted else {
        resolve(Self.permissions)
        return
      }
      SFSpeechRecognizer.requestAuthorization { _ in
        resolve(Self.permissions)
      }
    }
  }
}
