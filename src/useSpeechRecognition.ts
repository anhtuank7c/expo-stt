import { useCallback, useEffect, useRef, useState } from 'react';

import type { SpeechErrorCode, SpeechErrorEvent, SpeechOptions } from './ExpoStt.types';
import ExpoSttModule from './ExpoSttModule';

export type SpeechRecognitionStatus = 'idle' | 'starting' | 'listening' | 'stopping';

type State = {
  status: SpeechRecognitionStatus;
  transcript: string;
  isFinal: boolean;
  error: SpeechErrorEvent | null;
};

export type UseSpeechRecognitionResult = State & {
  /** Never rejects: failures are reported through `error`. */
  start: (options?: SpeechOptions) => Promise<void>;
  stop: () => Promise<void>;
  abort: () => Promise<void>;
};

const IDLE: State = { status: 'idle', transcript: '', isFinal: false, error: null };

const ERROR_CODES: Record<SpeechErrorCode, true> = {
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

function toErrorEvent(error: unknown): SpeechErrorEvent {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  const known = code !== undefined && code in ERROR_CODES;
  return {
    code: known ? (code as SpeechErrorCode) : 'unknown',
    message: message ?? String(error),
  };
}

/**
 * Drives one session at a time. Only reacts to sessions started by this hook instance, and aborts
 * its session when the component unmounts. `defaults` apply to every `start()`.
 */
export function useSpeechRecognition(defaults: SpeechOptions = {}): UseSpeechRecognitionResult {
  const [state, setState] = useState<State>(IDLE);
  const defaultsRef = useRef(defaults);
  // The session this hook started, until it ends or the component unmounts.
  const owned = useRef<{ foreign: boolean } | null>(null);
  // Whether a session started by someone else is running.
  const foreignRunning = useRef(false);

  useEffect(() => {
    defaultsRef.current = defaults;
  });

  useEffect(() => {
    const isOurs = () => owned.current !== null && !owned.current.foreign;
    const update = (patch: Partial<State>) => {
      if (isOurs()) setState((previous) => ({ ...previous, ...patch }));
    };
    const subscriptions = [
      ExpoSttModule.addListener('start', () => {
        if (!isOurs()) foreignRunning.current = true;
        update({ status: 'listening' });
      }),
      ExpoSttModule.addListener('result', ({ transcript, isFinal }) =>
        update({ transcript, isFinal })
      ),
      ExpoSttModule.addListener('error', (error) => update({ error })),
      ExpoSttModule.addListener('end', () => {
        update({ status: 'idle' });
        if (isOurs()) owned.current = null;
        foreignRunning.current = false;
      }),
    ];
    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      if (isOurs()) ExpoSttModule.abort().catch(() => {});
      owned.current = null;
    };
  }, []);

  const start = useCallback(async (options?: SpeechOptions) => {
    if (owned.current) return;
    // While someone else is listening our start is about to be rejected as busy: until then, the
    // events belong to them.
    const session = { foreign: foreignRunning.current };
    owned.current = session;
    setState({ ...IDLE, status: 'starting' });
    try {
      await ExpoSttModule.start({ ...defaultsRef.current, ...options });
    } catch (cause) {
      if (owned.current !== session) return;
      owned.current = null;
      const error = toErrorEvent(cause);
      setState({ ...IDLE, error: error.code === 'aborted' ? null : error });
    }
  }, []);

  const stop = useCallback(async () => {
    if (!owned.current || owned.current.foreign) return;
    setState((previous) =>
      previous.status === 'listening' ? { ...previous, status: 'stopping' } : previous
    );
    await ExpoSttModule.stop();
  }, []);

  const abort = useCallback(async () => {
    if (owned.current && !owned.current.foreign) await ExpoSttModule.abort();
  }, []);

  return { ...state, start, stop, abort };
}
