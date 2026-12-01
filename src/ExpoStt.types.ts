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
  /** Cancelled with `abort()`, or with `stop()` before listening began. */
  | 'aborted'
  | 'unknown';

export type SpeechOptions = {
  /** BCP-47 tag such as `vi-VN`. Defaults to the device locale. */
  locale?: string;
  /** Keep listening after each phrase, until `stop()` or `abort()`. @default false */
  continuous?: boolean;
  /** Emit results while the user is still speaking. @default true */
  interimResults?: boolean;
  /** Upper bound for `alternatives`. @default 1 */
  maxAlternatives?: number;
  /** Longest pause inside a phrase, in milliseconds. Recognizers may end it sooner. @default 2000 */
  silenceTimeout?: number;
  /** Words to favor, such as names and product terms. iOS, Android 13+. */
  contextualStrings?: string[];
  /** Add punctuation. iOS, Android 13+. @default true */
  punctuation?: boolean;
  /** Never send audio to a server. `start()` rejects when that is impossible. @default false */
  requiresOnDeviceRecognition?: boolean;
};

export type SpeechResult = {
  /** Most likely transcript of the phrase so far. */
  transcript: string;
  /** All candidate transcripts, best first. Includes `transcript`. */
  alternatives: string[];
};

export type SpeechResultEvent = SpeechResult & {
  isFinal: boolean;
  /** Index of the phrase. Always 0 unless `continuous`. */
  segment: number;
};

export type SpeechErrorEvent = {
  code: SpeechErrorCode;
  message: string;
};

export type SpeechEndReason = 'completed' | 'aborted' | 'error';

export type SpeechEndEvent = {
  reason: SpeechEndReason;
};

export type SpeechVolumeEvent = {
  /** Loudness from 0 (silence) to 1. */
  level: number;
};

/**
 * A session that emits `start` emits exactly one `end`. `error` comes right before it.
 * A session that fails earlier emits nothing: the promise of `start()` rejects instead.
 */
export type SpeechEvents = {
  start: () => void;
  result: (event: SpeechResultEvent) => void;
  /** About 15 times per second while listening. */
  volume: (event: SpeechVolumeEvent) => void;
  error: (event: SpeechErrorEvent) => void;
  end: (event: SpeechEndEvent) => void;
};

export type SpeechCapabilities = {
  /** There is a speech recognizer. */
  recognition: boolean;
  /** `requiresOnDeviceRecognition` can work. The language may still need a download. */
  onDevice: boolean;
  /** `contextualStrings` has an effect. */
  contextualStrings: boolean;
  /** `punctuation` has an effect. */
  punctuation: boolean;
};
