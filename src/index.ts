import { createPermissionHook, type PermissionResponse } from 'expo';

import type { SpeechCapabilities } from './ExpoStt.types';
import ExpoSttModule from './ExpoSttModule';

/** What this device or browser can do, for a locale or for the default one. */
export function getCapabilities(locale?: string): SpeechCapabilities {
  return ExpoSttModule.getCapabilities(locale ?? null);
}

/** Locales the recognizer reports. An empty list means the platform cannot tell. */
export function getSupportedLocalesAsync(): Promise<string[]> {
  return ExpoSttModule.getSupportedLocalesAsync();
}

/** Checks the microphone and, on iOS, speech recognition permissions. */
export function getPermissionsAsync(): Promise<PermissionResponse> {
  return ExpoSttModule.getPermissionsAsync();
}

/** Asks for those permissions. `start()` already does it: call this to ask earlier. */
export function requestPermissionsAsync(): Promise<PermissionResponse> {
  return ExpoSttModule.requestPermissionsAsync();
}

export const useSpeechPermissions = createPermissionHook({
  getMethod: getPermissionsAsync,
  requestMethod: requestPermissionsAsync,
});

export * from './ExpoStt.types';
export { SpeechError } from './SpeechError';
export { abort, addListener, start, stop } from './controller';
export { listen } from './listen';
export type { ListenOptions } from './listen';
export { useSpeechRecognition } from './useSpeechRecognition';
export type { SpeechRecognition, SpeechStatus, UseSpeechRecognitionOptions } from './useSpeechRecognition';
export { useHoldToTalk } from './useHoldToTalk';
export type { HoldCancelReason, HoldToTalk, UseHoldToTalkOptions } from './useHoldToTalk';
export { useSpeechVolume } from './useSpeechVolume';
