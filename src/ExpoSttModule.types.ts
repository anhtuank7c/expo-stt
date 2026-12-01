import type { NativeModule, PermissionResponse } from 'expo';

import type { SpeechCapabilities, SpeechEvents, SpeechOptions } from './ExpoStt.types';

export declare class ExpoSttNativeModule extends NativeModule<SpeechEvents> {
  start(options: SpeechOptions): Promise<void>;
  stop(): Promise<void>;
  abort(): Promise<void>;
  getCapabilities(locale: string | null): SpeechCapabilities;
  getSupportedLocalesAsync(): Promise<string[]>;
  getPermissionsAsync(): Promise<PermissionResponse>;
  requestPermissionsAsync(): Promise<PermissionResponse>;
}
