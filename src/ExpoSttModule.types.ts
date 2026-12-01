import type { NativeModule, PermissionResponse } from 'expo';

import type { ExpoSttEvents, SpeechOptions } from './ExpoStt.types';

export declare class ExpoSttNativeModule extends NativeModule<ExpoSttEvents> {
  start(options: SpeechOptions): Promise<void>;
  stop(): Promise<void>;
  abort(): Promise<void>;
  isAvailable(): boolean;
  getSupportedLocalesAsync(): Promise<string[]>;
  getPermissionsAsync(): Promise<PermissionResponse>;
  requestPermissionsAsync(): Promise<PermissionResponse>;
}
