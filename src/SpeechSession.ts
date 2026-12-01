import type { SpeechEndReason, SpeechErrorCode, SpeechEvents, SpeechResultEvent } from './ExpoStt.types';
import { SpeechError } from './SpeechError';

type SessionEvents = Omit<SpeechEvents, 'volume'>;

export type SpeechSessionDelegate = {
  emit<Name extends keyof SessionEvents>(name: Name, ...args: Parameters<SessionEvents[Name]>): void;
  onStarted(): void;
  onStartFailed(error: SpeechError): void;
  /** Continuous sessions: start recognizing the next phrase. */
  onNextSegment(): void;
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
  private segment = 0;

  constructor(
    private readonly interimResults: boolean,
    private readonly continuous: boolean,
    private readonly delegate: SpeechSessionDelegate,
  ) {}

  get isEnded(): boolean {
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
      this.delegate.emit('result', this.toResult(alternatives, false));
    }
  }

  /** The phrase is over: promote the last hypothesis, if there is one, to the final result. */
  finish() {
    if (this.isEnded) return;
    if (this.continuous && this.state === 'listening') {
      this.nextSegment();
    } else if (this.pending) {
      const result = this.toResult(this.pending, true);
      this.close('completed', () => this.delegate.emit('result', result));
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

  private nextSegment() {
    if (this.pending) {
      const result = this.toResult(this.pending, true);
      this.pending = null;
      this.segment++;
      this.delegate.emit('result', result);
      // A listener may have stopped or aborted the session from the `result` event.
      if (this.state !== 'listening') {
        this.finish();
        return;
      }
    }
    this.delegate.onNextSegment();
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

  private toResult(alternatives: string[], isFinal: boolean): SpeechResultEvent {
    return { transcript: alternatives[0], alternatives, isFinal, segment: this.segment };
  }
}
