import type {
  ExpoSttEvents,
  SpeechEndReason,
  SpeechErrorCode,
  SpeechResultEvent,
} from './ExpoStt.types';

export class SpeechError extends Error {
  constructor(
    readonly code: SpeechErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'SpeechError';
  }
}

export type SpeechSessionDelegate = {
  emit<Name extends keyof ExpoSttEvents>(
    name: Name,
    ...args: Parameters<ExpoSttEvents[Name]>
  ): void;
  onStarted(): void;
  onStartFailed(error: SpeechError): void;
  /** Release the recognizer. Called once, before the terminal event is emitted. */
  onClosed(): void;
};

/**
 * Lifecycle of one recognition session.
 *
 * Keep in sync with `SpeechSession.kt` and `SpeechSession.swift`: the same rules are implemented
 * on each platform and covered by the same test cases.
 */
export class SpeechSession {
  private state: 'starting' | 'listening' | 'stopping' | 'ended' = 'starting';
  private pending: string[] | null = null;

  constructor(
    private readonly interimResults: boolean,
    private readonly delegate: SpeechSessionDelegate
  ) {}

  get isEnded() {
    return this.state === 'ended';
  }

  started() {
    if (this.state !== 'starting') return;
    this.state = 'listening';
    this.delegate.onStarted();
    this.delegate.emit('start');
  }

  result(candidates: string[], isFinal: boolean) {
    if (this.isEnded) return;
    const alternatives = candidates.filter((candidate) => candidate.trim() !== '');
    if (alternatives.length > 0) {
      this.started();
      // A listener may have aborted the session from the `start` event.
      if (this.isEnded) return;
      this.pending = alternatives;
    }
    if (isFinal) {
      this.finish();
    } else if (alternatives.length > 0 && this.interimResults) {
      this.delegate.emit('result', toResult(alternatives, false));
    }
  }

  /** The recognizer is done: promote the last hypothesis, if there is one, to the final result. */
  finish() {
    if (this.isEnded) return;
    if (this.pending) {
      const alternatives = this.pending;
      this.close('completed', () => this.delegate.emit('result', toResult(alternatives, true)));
    } else if (this.state === 'stopping') {
      this.close('completed');
    } else {
      this.failNow('no-speech', 'No speech was detected.');
    }
  }

  fail(code: SpeechErrorCode, message: string) {
    if (code === 'no-speech') {
      this.finish();
    } else {
      this.failNow(code, message);
    }
  }

  /** Returns whether the recognizer should be asked to finalize its result. */
  requestStop(): boolean {
    if (this.state === 'starting') {
      this.abort();
      return false;
    }
    if (this.state !== 'listening') return false;
    this.state = 'stopping';
    return true;
  }

  abort() {
    if (this.state === 'starting') {
      this.failNow('aborted', 'The session was cancelled before it started.');
    } else {
      this.close('aborted');
    }
  }

  private failNow(code: SpeechErrorCode, message: string) {
    if (this.state === 'starting') {
      this.state = 'ended';
      this.delegate.onClosed();
      this.delegate.onStartFailed(new SpeechError(code, message));
    } else {
      this.close('error', () => this.delegate.emit('error', { code, message }));
    }
  }

  private close(reason: SpeechEndReason, beforeEnd?: () => void) {
    if (this.isEnded) return;
    this.state = 'ended';
    this.delegate.onClosed();
    beforeEnd?.();
    this.delegate.emit('end', { reason });
  }
}

function toResult(alternatives: string[], isFinal: boolean): SpeechResultEvent {
  return { transcript: alternatives[0], alternatives, isFinal };
}
