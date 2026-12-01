import type { SpeechErrorCode } from './ExpoStt.types';

const CODES: Record<SpeechErrorCode, true> = {
  'not-allowed': true,
  'language-not-supported': true,
  'no-speech': true,
  network: true,
  'audio-capture': true,
  busy: true,
  interrupted: true,
  'service-unavailable': true,
  aborted: true,
  unknown: true,
};

export class SpeechError extends Error {
  readonly code: SpeechErrorCode;

  constructor(code: SpeechErrorCode, message: string) {
    super(message);
    this.name = 'SpeechError';
    this.code = code;
  }

  /** Wraps whatever was thrown, keeping the code of errors that come from native modules. */
  static from(error: unknown): SpeechError {
    if (error instanceof SpeechError) return error;
    const { code, message } = (error ?? {}) as { code?: string; message?: string };
    const isKnown = code !== undefined && Object.keys(CODES).includes(code);
    return new SpeechError(isKnown ? (code as SpeechErrorCode) : 'unknown', message ?? String(error));
  }
}
