/** Every error the module reports carries one of these codes, on every platform. */
export type SpeechErrorCode =
  /** Microphone or speech recognition permission is missing. */
  | 'not-allowed'
  /** The locale is unsupported, or its on-device model is not installed. */
  | 'language-not-supported'
  /** Nothing was recognized. */
  | 'no-speech'
  | 'network'
  /** The microphone could not be opened or failed while recording. */
  | 'audio-capture'
  /** Another session is running. */
  | 'busy'
  /** The system took the microphone away: a call, or the app going to the background. */
  | 'interrupted'
  /** The device or browser has no usable recognizer. */
  | 'service-unavailable'
  /** `start()` was cancelled by `stop()` or `abort()` before listening began. */
  | 'aborted'
  | 'unknown';

export type SpeechOptions = {
  /** BCP-47 tag such as `vi-VN`. Defaults to the device locale. */
  locale?: string;
  /** Emit results while the user is still speaking. @default true */
  interimResults?: boolean;
  /** Upper bound for `alternatives`. @default 1 */
  maxAlternatives?: number;
  /** Never send audio to a server. `start()` rejects when that is impossible. @default false */
  requiresOnDeviceRecognition?: boolean;
};

export type SpeechResultEvent = {
  /** Most likely transcript of the whole utterance so far. */
  transcript: string;
  /** All candidate transcripts, best first. Includes `transcript`. */
  alternatives: string[];
  isFinal: boolean;
};

export type SpeechErrorEvent = {
  code: SpeechErrorCode;
  message: string;
};

export type SpeechEndReason = 'completed' | 'aborted' | 'error';

export type SpeechEndEvent = {
  reason: SpeechEndReason;
};

/**
 * A session that emits `start` emits exactly one `end`. `error` comes right before it.
 * A session that fails earlier emits nothing: the promise of `start()` rejects instead.
 */
export type ExpoSttEvents = {
  start: () => void;
  result: (event: SpeechResultEvent) => void;
  error: (event: SpeechErrorEvent) => void;
  end: (event: SpeechEndEvent) => void;
};
