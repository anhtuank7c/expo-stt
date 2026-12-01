import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import ExpoSttModule from '../ExpoSttModule';
import { abort, addListener, start, stop } from '../controller';
import { listen } from '../listen';
import { useSpeechRecognition, type SpeechRecognition } from '../useSpeechRecognition';

jest.mock('../ExpoSttModule', () => {
  const listeners: Record<string, Set<(event?: unknown) => void>> = {};
  return {
    __esModule: true,
    default: {
      start: jest.fn(),
      stop: jest.fn(async () => {}),
      abort: jest.fn(async () => {}),
      getPermissionsAsync: jest.fn(),
      requestPermissionsAsync: jest.fn(),
      addListener: (name: string, listener: () => void) => {
        (listeners[name] ??= new Set()).add(listener);
        return { remove: () => listeners[name].delete(listener) };
      },
      emit: (name: string, event?: unknown) => listeners[name]?.forEach((call) => call(event)),
    },
  };
});

const native = ExpoSttModule as any;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const granted = { granted: true, canAskAgain: true };
const undetermined = { granted: false, canAskAgain: true };
const denied = { granted: false, canAskAgain: false };
const failure = (code: string) => Object.assign(new Error('x'), { code });
const result = (transcript: string, isFinal: boolean) =>
  native.emit('result', { transcript, alternatives: [transcript], isFinal, segment: 0 });
const end = (reason = 'completed') => native.emit('end', { reason });
const flush = () => new Promise((resolve) => setImmediate(resolve));

const callbacks = { onResult: jest.fn(), onError: jest.fn(), onEnd: jest.fn() };
let current: SpeechRecognition;
let renderer: ReactTestRenderer;

function Probe() {
  // eslint-disable-next-line react-hooks/globals
  current = useSpeechRecognition({ locale: 'vi-VN', ...callbacks });
  return null;
}

beforeEach(async () => {
  jest.clearAllMocks();
  native.start.mockResolvedValue(undefined);
  native.getPermissionsAsync.mockResolvedValue(granted);
  await act(async () => {
    renderer = create(<Probe />);
  });
});

afterEach(async () => {
  await act(async () => {
    renderer.unmount();
    end();
  });
});

describe('useSpeechRecognition', () => {
  it('follows a session and joins its phrases', async () => {
    await act(async () => void (await current.start({ maxAlternatives: 2 })));
    expect(native.start).toHaveBeenCalledWith({ locale: 'vi-VN', maxAlternatives: 2 });
    expect(current).toMatchObject({ status: 'starting', isActive: true });
    void act(() => native.emit('start'));
    expect(current.status).toBe('listening');
    void act(() => result('xin', false));
    void act(() => result('xin chào', true));
    void act(() => result('bạn', false));
    expect(current).toMatchObject({
      finalTranscript: 'xin chào',
      interimTranscript: 'bạn',
      transcript: 'xin chào bạn',
    });
    await act(() => current.stop());
    expect(current.status).toBe('stopping');
    void act(() => end());
    expect(current).toMatchObject({ status: 'idle', isActive: false, transcript: 'xin chào' });
    expect(callbacks.onResult).toHaveBeenCalledTimes(1);
    expect(callbacks.onEnd).toHaveBeenCalledWith('completed');
    void act(() => current.reset());
    expect(current.transcript).toBe('');
  });

  it('reports failures and treats cancelling as none', async () => {
    native.start.mockRejectedValueOnce(failure('network'));
    await act(async () => void (await current.start()));
    expect(current).toMatchObject({ status: 'idle', error: { code: 'network' } });
    expect(callbacks.onError).toHaveBeenCalledTimes(1);

    native.start.mockRejectedValueOnce(failure('aborted'));
    await act(async () => void (await current.start()));
    expect(current).toMatchObject({ status: 'idle', error: null });
    expect(callbacks.onError).toHaveBeenCalledTimes(1);

    native.start.mockRejectedValueOnce(failure('ERR_X'));
    await act(async () => void (await current.start()));
    expect(current.error).toMatchObject({ code: 'unknown', message: 'x' });
  });

  it('toggles', async () => {
    await act(() => current.toggle());
    void act(() => native.emit('start'));
    await act(() => current.toggle());
    expect(native.start).toHaveBeenCalledTimes(1);
    expect(native.stop).toHaveBeenCalledTimes(1);
  });

  it('can restart from onEnd', async () => {
    callbacks.onEnd.mockImplementationOnce(() => void current.start());
    await act(async () => void (await current.start()));
    await act(async () => end());
    expect(native.start).toHaveBeenCalledTimes(2);
    expect(current.status).toBe('starting');
  });

  it('leaves a session started elsewhere alone', async () => {
    await start();
    void act(() => native.emit('start'));
    void act(() => result('theirs', true));
    expect(current).toMatchObject({ status: 'idle', transcript: '' });
    await act(async () => void (await current.start()));
    expect(current.error?.code).toBe('busy');
    await act(() => current.abort());
    await act(async () => renderer.unmount());
    expect(native.abort).not.toHaveBeenCalled();
  });

  it('aborts its session on unmount', async () => {
    await act(async () => void (await current.start()));
    await act(async () => renderer.unmount());
    expect(native.abort).toHaveBeenCalledTimes(1);
  });
});

describe('start', () => {
  it('asks for permission only when needed', async () => {
    await start();
    expect(native.requestPermissionsAsync).not.toHaveBeenCalled();
    end();
    native.getPermissionsAsync.mockResolvedValue(undetermined);
    native.requestPermissionsAsync.mockResolvedValue(granted);
    await start();
    expect(native.start).toHaveBeenCalledTimes(2);
  });

  it('rejects without permission', async () => {
    native.getPermissionsAsync.mockResolvedValue(denied);
    await expect(start()).rejects.toMatchObject({ code: 'not-allowed' });
    expect(native.requestPermissionsAsync).not.toHaveBeenCalled();
    native.getPermissionsAsync.mockResolvedValue(granted);
    await start();
  });

  it.each([
    ['stop', stop],
    ['abort', abort],
  ])('can be cancelled with %s while asking for permission', async (_, cancel) => {
    let answer: (permission: unknown) => void = () => {};
    native.getPermissionsAsync.mockResolvedValue(undetermined);
    native.requestPermissionsAsync.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const starting = start();
    await flush();
    await cancel();
    answer(granted);
    await expect(starting).rejects.toMatchObject({ code: 'aborted' });
    expect(native.start).not.toHaveBeenCalled();
  });
});

describe('listen', () => {
  it('resolves with the final result', async () => {
    const onInterim = jest.fn();
    const listening = listen({ onInterim });
    await flush();
    result('xin', false);
    result('xin chào', true);
    end();
    expect(await listening).toEqual({ transcript: 'xin chào', alternatives: ['xin chào'] });
    expect(onInterim).toHaveBeenCalledWith('xin');
  });

  it('resolves with nothing when stopped in silence', async () => {
    const listening = listen();
    await flush();
    end();
    expect(await listening).toEqual({ transcript: '', alternatives: [] });
  });

  it('rejects with the error of the session', async () => {
    const listening = listen();
    await flush();
    native.emit('error', { code: 'no-speech', message: '' });
    end('error');
    await expect(listening).rejects.toMatchObject({ code: 'no-speech' });
  });

  it('is aborted by its signal', async () => {
    const abortion = new AbortController();
    const listening = listen({ signal: abortion.signal });
    await flush();
    abortion.abort();
    expect(native.abort).toHaveBeenCalledTimes(1);
    end('aborted');
    await expect(listening).rejects.toMatchObject({ code: 'aborted' });
    await expect(listen({ signal: abortion.signal })).rejects.toMatchObject({ code: 'aborted' });
  });
});

it('delivers all sessions to addListener, and connects the volume only when used', async () => {
  const onVolume = jest.fn();
  const subscription = addListener('volume', onVolume);
  native.emit('volume', { level: 0.5 });
  subscription.remove();
  native.emit('volume', { level: 1 });
  expect(onVolume.mock.calls).toEqual([[{ level: 0.5 }]]);
});
