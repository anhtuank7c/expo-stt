import ExpoStt from '../ExpoSttModule.web';

class FakeRecognition {
  static last: any;
  start = jest.fn();
  stop = jest.fn();
  abort = jest.fn();
  constructor() {
    FakeRecognition.last = this;
  }
}

const phrase = (isFinal: boolean, ...transcripts: string[]) =>
  Object.assign(
    transcripts.map((transcript) => ({ transcript })),
    { isFinal }
  );

let log: unknown[];
let subscriptions: { remove(): void }[];

beforeEach(() => {
  (globalThis as any).webkitSpeechRecognition = FakeRecognition;
  log = [];
  subscriptions = [
    ExpoStt.addListener('start', () => log.push('start')),
    ExpoStt.addListener('result', (event) => log.push(event)),
    ExpoStt.addListener('error', ({ code }) => log.push(code)),
    ExpoStt.addListener('end', ({ reason }) => log.push(reason)),
  ];
});

afterEach(async () => {
  await ExpoStt.abort();
  subscriptions.forEach((subscription) => subscription.remove());
  delete (globalThis as any).webkitSpeechRecognition;
  jest.useRealTimers();
});

async function listen(options = {}) {
  const promise = ExpoStt.start(options);
  const recognition = FakeRecognition.last;
  recognition.onstart();
  await promise;
  return recognition;
}

it('joins phrases and finishes on end', async () => {
  const recognition = await listen({ locale: 'vi-VN' });
  expect(recognition.lang).toBe('vi-VN');
  recognition.onresult({ results: [phrase(true, 'xin'), phrase(false, ' chào')] });
  recognition.onend();
  const event = { transcript: 'xin chào', alternatives: ['xin chào'] };
  expect(log).toEqual([
    'start',
    { ...event, isFinal: false },
    { ...event, isFinal: true },
    'completed',
  ]);
});

it('rejects a second start without disturbing the first', async () => {
  await listen();
  await expect(ExpoStt.start()).rejects.toMatchObject({ code: 'busy' });
  expect(log).toEqual(['start']);
});

it('rejects when the browser refuses the microphone', async () => {
  const promise = ExpoStt.start();
  FakeRecognition.last.onerror({ error: 'not-allowed' });
  await expect(promise).rejects.toMatchObject({ code: 'not-allowed' });
  expect(log).toEqual([]);
});

it('can restart from the end event', async () => {
  const first = await listen();
  let restarted: Promise<void> | undefined;
  subscriptions.push(ExpoStt.addListener('end', () => (restarted ??= ExpoStt.start())));
  first.onend();
  FakeRecognition.last.onstart();
  await restarted;
  expect(FakeRecognition.last).not.toBe(first);
  expect(first.onresult).toBeNull();
  expect(log).toEqual(['start', 'no-speech', 'error', 'start']);
});

it('completes when the browser never confirms stop', async () => {
  jest.useFakeTimers();
  await listen();
  await ExpoStt.stop();
  jest.advanceTimersByTime(5000);
  expect(log).toEqual(['start', 'completed']);
});

it('rejects without browser support', async () => {
  delete (globalThis as any).webkitSpeechRecognition;
  expect(ExpoStt.isAvailable()).toBe(false);
  await expect(ExpoStt.start()).rejects.toMatchObject({ code: 'service-unavailable' });
});

it('rejects on-device recognition the browser cannot do', async () => {
  await expect(ExpoStt.start({ requiresOnDeviceRecognition: true })).rejects.toMatchObject({
    code: 'service-unavailable',
  });
});
