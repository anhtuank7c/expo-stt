import type { SpeechOptions, SpeechResult } from './ExpoStt.types';
import { SpeechError } from './SpeechError';
import { addOwnedListener, finish, startAs } from './controller';

export type ListenOptions = Omit<SpeechOptions, 'continuous' | 'interimResults'> & {
  /** Called with the transcript while the user is speaking. */
  onInterim?: (transcript: string) => void;
  /** Aborts the session, which rejects with `aborted`. */
  signal?: AbortSignal;
};

/**
 * Listens to one phrase. Rejects with a `SpeechError`, and resolves with an empty transcript when
 * `stop()` is called before anything was said.
 */
export async function listen({ onInterim, signal, ...options }: ListenOptions = {}): Promise<SpeechResult> {
  const owner = {};
  let result: SpeechResult = { transcript: '', alternatives: [] };
  let failure: SpeechError | undefined;
  let onEnd = () => {};
  const ended = new Promise<void>((resolve) => (onEnd = resolve));

  const subscriptions = [
    addOwnedListener(owner, 'result', ({ transcript, alternatives, isFinal }) => {
      if (isFinal) result = { transcript, alternatives };
      else onInterim?.(transcript);
    }),
    addOwnedListener(owner, 'error', ({ code, message }) => (failure = new SpeechError(code, message))),
    addOwnedListener(owner, 'end', ({ reason }) => {
      if (reason === 'aborted') failure = new SpeechError('aborted', 'The session was aborted.');
      onEnd();
    }),
  ];
  const onAbort = () => void finish('abort', owner).catch(() => {});
  signal?.addEventListener('abort', onAbort);

  try {
    if (signal?.aborted) throw new SpeechError('aborted', 'The session was aborted.');
    await startAs(owner, { ...options, interimResults: onInterim !== undefined });
    await ended;
    if (failure) throw failure;
    return result;
  } finally {
    signal?.removeEventListener('abort', onAbort);
    subscriptions.forEach((subscription) => subscription.remove());
  }
}
