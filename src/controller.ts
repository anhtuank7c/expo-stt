import type { EventSubscription } from 'expo';

import type { SpeechEvents, SpeechOptions } from './ExpoStt.types';
import ExpoSttModule from './ExpoSttModule';
import { SpeechError } from './SpeechError';

/** Who started a session. Lets several hooks and callers share the one recognizer. */
export type SpeechOwner = object;

type Session = { owner: SpeechOwner; isNative: boolean; isCancelled: boolean };
type EventName = keyof SpeechEvents;
type AnyListener = { owner?: SpeechOwner; call: (event: never) => void };

let session: Session | null = null;

const listeners: Partial<Record<EventName, Set<AnyListener>>> = {};
const nativeSubscriptions: Partial<Record<EventName, EventSubscription>> = {};

/** Every event passes here, so that the session is over by the time anyone hears about `end`. */
function dispatch(name: EventName, event: unknown) {
  const owner = session?.owner;
  if (name === 'end') session = null;
  for (const listener of [...(listeners[name] ?? [])]) {
    if (!listener.owner || listener.owner === owner) listener.call(event as never);
  }
}

function connect(name: EventName) {
  nativeSubscriptions[name] ??= ExpoSttModule.addListener(name, (event?: unknown) => dispatch(name, event));
}

/** Listens to the sessions of one owner, or to all of them. */
export function addOwnedListener<Name extends EventName>(
  owner: SpeechOwner | undefined,
  name: Name,
  call: SpeechEvents[Name],
): EventSubscription {
  const listener: AnyListener = { owner, call };
  const set = (listeners[name] ??= new Set());
  set.add(listener);
  connect(name);
  return {
    remove() {
      set.delete(listener);
      // `end` stays connected: the session depends on it. Others cost something to produce.
      if (set.size === 0 && name !== 'end') {
        nativeSubscriptions[name]?.remove();
        delete nativeSubscriptions[name];
      }
    },
  };
}

export async function startAs(owner: SpeechOwner, options: SpeechOptions): Promise<void> {
  if (session) throw new SpeechError('busy', 'A speech recognition session is already running.');
  const current: Session = { owner, isNative: false, isCancelled: false };
  session = current;
  connect('end');
  try {
    await ensurePermission();
    if (current.isCancelled) {
      throw new SpeechError('aborted', 'The session was cancelled before it started.');
    }
    current.isNative = true;
    await ExpoSttModule.start(options);
  } catch (error) {
    if (session === current) session = null;
    throw SpeechError.from(error);
  }
}

async function ensurePermission() {
  let permission = await ExpoSttModule.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) {
    permission = await ExpoSttModule.requestPermissionsAsync();
  }
  if (!permission.granted) {
    throw new SpeechError('not-allowed', 'The user did not allow speech recognition.');
  }
}

/** Ends the session, if it belongs to `owner` or if no owner is given. */
export async function finish(method: 'stop' | 'abort', owner?: SpeechOwner): Promise<void> {
  if (!session || (owner && session.owner !== owner)) return;
  if (session.isNative) await ExpoSttModule[method]();
  else session.isCancelled = true;
}

/**
 * Starts listening, asking for permission when needed. Resolves once the microphone is open,
 * rejects with a `SpeechError`.
 */
export function start(options: SpeechOptions = {}): Promise<void> {
  return startAs({}, options);
}

/** Stops listening and delivers the final result. Does nothing without a session. */
export function stop(): Promise<void> {
  return finish('stop');
}

/** Stops listening and drops the result. Does nothing without a session. */
export function abort(): Promise<void> {
  return finish('abort');
}

export function addListener<Name extends EventName>(name: Name, listener: SpeechEvents[Name]) {
  return addOwnedListener(undefined, name, listener);
}
