import { createPermissionHook, type EventSubscription, type PermissionResponse } from 'expo';

import type { ExpoSttEvents, SpeechOptions } from './ExpoStt.types';
import ExpoSttModule from './ExpoSttModule';

/** Starts listening. Resolves once the microphone is open, rejects with a `SpeechErrorCode`. */
export function start(options: SpeechOptions = {}): Promise<void> {
  return ExpoSttModule.start(options);
}

/** Stops listening and delivers the final result. Does nothing without a session. */
export function stop(): Promise<void> {
  return ExpoSttModule.stop();
}

/** Stops listening and drops the result. Does nothing without a session. */
export function abort(): Promise<void> {
  return ExpoSttModule.abort();
}

/** Whether this device or browser has a speech recognizer. */
export function isAvailable(): boolean {
  return ExpoSttModule.isAvailable();
}

/** Locales the recognizer reports. An empty list means the platform cannot tell. */
export function getSupportedLocalesAsync(): Promise<string[]> {
  return ExpoSttModule.getSupportedLocalesAsync();
}

/** Checks the microphone and, on iOS, speech recognition permissions. */
export function getPermissionsAsync(): Promise<PermissionResponse> {
  return ExpoSttModule.getPermissionsAsync();
}

/** Asks for the microphone and, on iOS, speech recognition permissions. */
export function requestPermissionsAsync(): Promise<PermissionResponse> {
  return ExpoSttModule.requestPermissionsAsync();
}

export const usePermissions = createPermissionHook({
  getMethod: getPermissionsAsync,
  requestMethod: requestPermissionsAsync,
});

export function addListener<Name extends keyof ExpoSttEvents>(
  eventName: Name,
  listener: ExpoSttEvents[Name]
): EventSubscription {
  return ExpoSttModule.addListener(eventName, listener);
}

export * from './ExpoStt.types';
export { useSpeechRecognition } from './useSpeechRecognition';
export type { SpeechRecognitionStatus, UseSpeechRecognitionResult } from './useSpeechRecognition';
