import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import ExpoSttModule from '../ExpoSttModule';
import { useSpeechRecognition, type UseSpeechRecognitionResult } from '../useSpeechRecognition';

jest.mock('../ExpoSttModule', () => {
  const listeners: Record<string, Set<(event?: unknown) => void>> = {};
  return {
    __esModule: true,
    default: {
      start: jest.fn(),
      stop: jest.fn(async () => {}),
      abort: jest.fn(async () => {}),
      addListener: (name: string, listener: () => void) => {
        (listeners[name] ??= new Set()).add(listener);
        return { remove: () => listeners[name].delete(listener) };
      },
      emit: (name: string, event?: unknown) => listeners[name]?.forEach((l) => l(event)),
    },
  };
});

const native = ExpoSttModule as any;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let current: UseSpeechRecognitionResult;
let renderer: ReactTestRenderer;

function Probe() {
  // eslint-disable-next-line react-hooks/globals
  current = useSpeechRecognition({ locale: 'vi-VN' });
  return null;
}

beforeEach(async () => {
  jest.clearAllMocks();
  native.start.mockResolvedValue(undefined);
  await act(async () => {
    renderer = create(<Probe />);
  });
});

afterEach(async () => {
  await act(async () => renderer.unmount());
});

const fail = (code: string) => Object.assign(new Error('x'), { code });

it('follows a session', async () => {
  await act(() => current.start({ maxAlternatives: 2 }));
  expect(native.start).toHaveBeenCalledWith({ locale: 'vi-VN', maxAlternatives: 2 });
  expect(current.status).toBe('starting');
  act(() => native.emit('start'));
  expect(current.status).toBe('listening');
  await act(() => current.stop());
  expect(current.status).toBe('stopping');
  act(() => native.emit('result', { transcript: 'xin chào', alternatives: [], isFinal: true }));
  act(() => native.emit('end', { reason: 'completed' }));
  expect(current).toMatchObject({ status: 'idle', transcript: 'xin chào', isFinal: true });
});

it('reports a rejected start', async () => {
  native.start.mockRejectedValue(fail('not-allowed'));
  await act(() => current.start());
  expect(current).toMatchObject({ status: 'idle', error: { code: 'not-allowed' } });
});

it('does not treat a cancelled start as an error', async () => {
  native.start.mockRejectedValue(fail('aborted'));
  await act(() => current.start());
  expect(current).toMatchObject({ status: 'idle', error: null });
});

it('maps unknown codes', async () => {
  native.start.mockRejectedValue(fail('ERR_X'));
  await act(() => current.start());
  expect(current.error).toEqual({ code: 'unknown', message: 'x' });
});

it('leaves a session started elsewhere alone', async () => {
  act(() => native.emit('start'));
  expect(current.status).toBe('idle');

  let reject: (error: Error) => void = () => {};
  native.start.mockReturnValue(new Promise((_, r) => (reject = r)));
  let starting: Promise<void> | undefined;
  act(() => {
    starting = current.start();
  });
  act(() => native.emit('result', { transcript: 'theirs', alternatives: [], isFinal: false }));
  await act(() => current.abort());
  expect(current.transcript).toBe('');
  expect(native.abort).not.toHaveBeenCalled();

  await act(async () => {
    reject(fail('busy'));
    await starting;
  });
  expect(current.error?.code).toBe('busy');
});

it('aborts its session on unmount', async () => {
  await act(() => current.start());
  await act(async () => renderer.unmount());
  expect(native.abort).toHaveBeenCalledTimes(1);
});
