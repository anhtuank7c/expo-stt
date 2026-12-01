import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import ExpoSttModule from '../ExpoSttModule';
import { useHoldToTalk, type HoldToTalk, type UseHoldToTalkOptions } from '../useHoldToTalk';

jest.mock('../ExpoSttModule', () => {
  const listeners: Record<string, Set<(event?: unknown) => void>> = {};
  return {
    __esModule: true,
    default: {
      start: jest.fn(),
      stop: jest.fn(async () => {}),
      abort: jest.fn(async () => {}),
      getPermissionsAsync: jest.fn(async () => ({ granted: true })),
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

const onSend = jest.fn();
const onCancel = jest.fn();
let current: HoldToTalk;
let renderer: ReactTestRenderer;

function Probe(props: Partial<UseHoldToTalkOptions>) {
  // eslint-disable-next-line react-hooks/globals
  current = useHoldToTalk({ locale: 'vi-VN', onSend, onCancel, ...props });
  return null;
}

const at = (pageX: number, pageY = 0) => ({ nativeEvent: { pageX, pageY } }) as any;
const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const press = () => act(async () => current.holdProps.onResponderGrant(at(200, 500)));
const move = (x: number, y = 500) => act(async () => current.holdProps.onResponderMove(at(x, y)));
const release = () => act(async () => current.holdProps.onResponderRelease());
const say = (transcript: string) =>
  act(async () =>
    native.emit('result', { transcript, alternatives: [transcript], isFinal: true, segment: 0 }),
  );
const end = (reason = 'completed') => act(async () => native.emit('end', { reason }));
const render = (props: Partial<UseHoldToTalkOptions> = {}) =>
  act(async () => {
    if (renderer) renderer.update(<Probe {...props} />);
    else renderer = create(<Probe {...props} />);
  });

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  native.start.mockImplementation(async () => {});
  await render();
});

afterEach(async () => {
  await act(async () => renderer.unmount());
  await end();
  (renderer as unknown) = undefined;
  jest.useRealTimers();
});

it('sends what was said, with the words that follow the release', async () => {
  await press();
  expect(native.start).toHaveBeenCalledWith({ locale: 'vi-VN', continuous: true });
  expect(current).toMatchObject({ isHolding: true, isCancelling: false });
  await wait(1000);
  await say('xin chào');
  await release();
  expect(current.isHolding).toBe(false);
  expect(native.stop).not.toHaveBeenCalled();
  await say('bạn');
  await wait(250);
  expect(native.stop).toHaveBeenCalledTimes(1);
  expect(onSend).not.toHaveBeenCalled();
  await end();
  expect(onSend.mock.calls).toEqual([['xin chào bạn']]);
  expect(onCancel).not.toHaveBeenCalled();
});

it('cancels when the finger slid away, unless it came back', async () => {
  await press();
  await wait(1000);
  await say('a');
  await move(100);
  expect(current.isCancelling).toBe(true);
  await move(150);
  expect(current.isCancelling).toBe(false);
  await move(100);
  await release();
  expect(native.abort).toHaveBeenCalledTimes(1);
  await end('aborted');
  expect(onCancel.mock.calls).toEqual([['cancelled']]);
  expect(onSend).not.toHaveBeenCalled();
});

it.each([
  ['up', 200, 400, true],
  ['up', 100, 500, false],
  ['right', 300, 500, true],
  ['none', 0, 0, false],
] as const)('slides %s to %d,%d: cancelling is %s', async (cancelDirection, x, y, expected) => {
  await render({ cancelDirection });
  await press();
  await move(x, y);
  expect(current.isCancelling).toBe(expected);
});

it('treats short presses as accidents', async () => {
  await press();
  await wait(100);
  await release();
  await end('aborted');
  expect(onCancel.mock.calls).toEqual([['too-short']]);
});

it('gives up when released before the microphone is open', async () => {
  let reject: (error: Error) => void = () => {};
  native.start.mockReturnValue(new Promise((_, r) => (reject = r)));
  await press();
  await wait(2000);
  await release();
  expect(native.abort).toHaveBeenCalledTimes(1);
  await act(async () => reject(Object.assign(new Error('x'), { code: 'aborted' })));
  expect(onCancel.mock.calls).toEqual([['not-ready']]);
  expect(current).toMatchObject({ isHolding: false, status: 'idle', error: null });
});

it('calls a tap too short, even when the microphone was not open yet', async () => {
  native.start.mockReturnValue(new Promise(() => {}));
  await press();
  await wait(80);
  await release();
  await end('aborted');
  expect(onCancel.mock.calls).toEqual([['too-short']]);
});

it('reports silence', async () => {
  await press();
  await wait(1000);
  await release();
  await wait(250);
  await end();
  expect(onCancel.mock.calls).toEqual([['empty']]);
});

it('lets go when the session cannot start, and can be pressed again', async () => {
  native.start.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'network' }));
  await press();
  expect(current).toMatchObject({ isHolding: false, error: { code: 'network' } });
  expect(onCancel).not.toHaveBeenCalled();
  await release();
  await press();
  expect(current.isHolding).toBe(true);
});

it('neither sends nor cancels when the session fails', async () => {
  await press();
  await say('a');
  await act(async () => native.emit('error', { code: 'interrupted', message: '' }));
  await end('error');
  expect(current).toMatchObject({ isHolding: false, transcript: 'a', error: { code: 'interrupted' } });
  expect(onSend).not.toHaveBeenCalled();
  expect(onCancel).not.toHaveBeenCalled();
});

it('cancels when the system takes the gesture, or when asked to', async () => {
  await press();
  await act(async () => current.holdProps.onResponderTerminate());
  await end('aborted');
  await press();
  await act(async () => current.cancel());
  await end('aborted');
  expect(onCancel.mock.calls).toEqual([['cancelled'], ['cancelled']]);
});

it('ignores a press while the previous one waits for its last words', async () => {
  await press();
  await wait(1000);
  await release();
  await press();
  expect(native.start).toHaveBeenCalledTimes(1);
});

it('sends by itself after maxDuration', async () => {
  await render({ maxDuration: 5000 });
  await press();
  await say('a');
  await wait(5250);
  await end();
  expect(onSend).toHaveBeenCalledWith('a');
  await release();
  expect(onCancel).not.toHaveBeenCalled();
});

it('taps to start and to send for screen readers', async () => {
  await act(async () => current.holdProps.onAccessibilityTap());
  expect(current.isHolding).toBe(true);
  await wait(1000);
  await say('a');
  await act(async () => current.holdProps.onAccessibilityTap());
  await wait(250);
  await end();
  expect(onSend).toHaveBeenCalledWith('a');
});

it('can be disabled, also while it is held', async () => {
  await press();
  await wait(1000);
  await render({ disabled: true });
  expect(current.isHolding).toBe(false);
  await wait(250);
  await end();
  await press();
  expect(native.start).toHaveBeenCalledTimes(1);
});

it('does not call back after unmounting', async () => {
  await press();
  await wait(1000);
  await release();
  await act(async () => renderer.unmount());
  await wait(1000);
  await end('aborted');
  expect(native.abort).toHaveBeenCalledTimes(1);
  expect(onSend).not.toHaveBeenCalled();
  expect(onCancel).not.toHaveBeenCalled();
});
