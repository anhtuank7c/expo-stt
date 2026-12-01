import { useCallback, useEffect, useRef, useState } from 'react';

import type { SpeechEndReason, SpeechOptions, SpeechResult } from './ExpoStt.types';
import { SpeechError } from './SpeechError';
import { addOwnedListener, finish, startAs } from './controller';

export type SpeechStatus = 'idle' | 'starting' | 'listening' | 'stopping';

export type UseSpeechRecognitionOptions = SpeechOptions & {
  /** A phrase is final. */
  onResult?: (result: SpeechResult) => void;
  onError?: (error: SpeechError) => void;
  /** The session is over. Not called when `start()` fails: see `onError`. */
  onEnd?: (reason: SpeechEndReason) => void;
};

type State = {
  status: SpeechStatus;
  /** Phrases that will not change anymore. */
  finalTranscript: string;
  /** The phrase being spoken. */
  interimTranscript: string;
  error: SpeechError | null;
};

export type SpeechRecognition = State & {
  /** Final and interim transcripts together: what to show. */
  transcript: string;
  /** `starting`, `listening` or `stopping`. */
  isActive: boolean;
  /**
   * Clears the transcript and starts. Resolves to whether it is listening, and never rejects:
   * failures are reported through `error`.
   */
  start: (options?: SpeechOptions) => Promise<boolean>;
  /** Keeps what was said. */
  stop: () => Promise<void>;
  /** Drops the phrase being spoken. */
  abort: () => Promise<void>;
  /** Starts, or stops. For a microphone button. */
  toggle: () => Promise<void>;
  /** Clears the transcript and the error. */
  reset: () => void;
};

const EMPTY = { finalTranscript: '', interimTranscript: '', error: null };

function join(left: string, right: string) {
  return left && right ? `${left} ${right}` : left || right;
}

/**
 * Drives one session at a time from a component. Ignores sessions started elsewhere, and aborts its
 * own when the component unmounts.
 */
export function useSpeechRecognition(options: UseSpeechRecognitionOptions = {}): SpeechRecognition {
  const [state, setState] = useState<State>({ status: 'idle', ...EMPTY });
  // Identifies the sessions of this component.
  const [owner] = useState(() => ({}));
  const latest = useRef(options);
  const isActive = useRef(false);
  const isMounted = useRef(false);

  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    isMounted.current = true;
    const update = (patch: Partial<State>) => setState((previous) => ({ ...previous, ...patch }));
    const subscriptions = [
      addOwnedListener(owner, 'start', () => update({ status: 'listening' })),
      addOwnedListener(owner, 'result', ({ transcript, alternatives, isFinal }) => {
        if (!isFinal) {
          update({ interimTranscript: transcript });
          return;
        }
        setState((previous) => ({
          ...previous,
          finalTranscript: join(previous.finalTranscript, transcript),
          interimTranscript: '',
        }));
        latest.current.onResult?.({ transcript, alternatives });
      }),
      addOwnedListener(owner, 'error', ({ code, message }) => {
        const error = new SpeechError(code, message);
        update({ error });
        latest.current.onError?.(error);
      }),
      addOwnedListener(owner, 'end', ({ reason }) => {
        isActive.current = false;
        update({ status: 'idle', interimTranscript: '' });
        latest.current.onEnd?.(reason);
      }),
    ];
    return () => {
      isMounted.current = false;
      isActive.current = false;
      subscriptions.forEach((subscription) => subscription.remove());
      finish('abort', owner).catch(() => {});
    };
  }, [owner]);

  const start = useCallback(
    async (overrides?: SpeechOptions) => {
      if (isActive.current) return false;
      isActive.current = true;
      setState({ status: 'starting', ...EMPTY });
      const { onResult: _onResult, onEnd: _onEnd, onError, ...defaults } = latest.current;
      try {
        await startAs(owner, { ...defaults, ...overrides });
        return true;
      } catch (cause) {
        if (!isMounted.current) return false;
        isActive.current = false;
        const error = SpeechError.from(cause);
        // Cancelling is not a failure.
        const isCancelled = error.code === 'aborted';
        setState({ status: 'idle', ...EMPTY, error: isCancelled ? null : error });
        if (!isCancelled) onError?.(error);
        return false;
      }
    },
    [owner],
  );

  const stop = useCallback(async () => {
    setState((previous) =>
      previous.status === 'listening' ? { ...previous, status: 'stopping' } : previous,
    );
    await finish('stop', owner);
  }, [owner]);

  const abort = useCallback(() => finish('abort', owner), [owner]);

  const toggle = useCallback(async () => {
    if (isActive.current) await stop();
    else await start();
  }, [start, stop]);

  const reset = useCallback(() => setState((previous) => ({ ...previous, ...EMPTY })), []);

  return {
    ...state,
    transcript: join(state.finalTranscript, state.interimTranscript),
    isActive: state.status !== 'idle',
    start,
    stop,
    abort,
    toggle,
    reset,
  };
}
