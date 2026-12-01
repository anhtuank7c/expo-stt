import type { SpeechErrorCode } from './ExpoStt.types';

// TypeScript's DOM library does not fully declare the recognition half of the Web Speech API.
type WebSpeechResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };

export type WebSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  onstart: (() => void) | null;
  onresult: ((event: { results: ArrayLike<WebSpeechResult> }) => void) | null;
  onerror: ((event: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

export function getWebSpeechRecognition(): (new () => WebSpeechRecognition) | null {
  const scope = globalThis as any;
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function toErrorCode(error: string): SpeechErrorCode {
  switch (error) {
    case 'no-speech':
    case 'network':
    case 'audio-capture':
    case 'not-allowed':
    case 'language-not-supported':
      return error;
    case 'service-not-allowed':
      return 'service-unavailable';
    // We detach handlers before aborting, so this abort was not ours.
    case 'aborted':
      return 'interrupted';
    default:
      return 'unknown';
  }
}

/** Joins the phrases of an utterance. Alternatives only exist for the last phrase. */
export function toCandidates(results: ArrayLike<WebSpeechResult>, max: number): string[] {
  const phrases = Array.from(results).filter((result) => result.length > 0);
  if (phrases.length === 0) return [];
  const prefix = phrases
    .slice(0, -1)
    .map((phrase) => phrase[0].transcript)
    .join('');
  return Array.from(phrases[phrases.length - 1])
    .slice(0, max)
    .map(({ transcript }) => (prefix + transcript).trim());
}
