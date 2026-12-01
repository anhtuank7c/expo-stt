import { SpeechSession } from '../SpeechSession';

function setup(interimResults = true, continuous = false) {
  const log: string[] = [];
  const session = new SpeechSession(interimResults, continuous, {
    emit: (name, ...args) => {
      const event = (args[0] ?? {}) as any;
      const details = {
        start: '',
        result: `:${event.transcript}:${event.isFinal ? 'final' : 'interim'}`,
        error: `:${event.code}`,
        end: `:${event.reason}`,
      };
      log.push(name + details[name]);
    },
    onStarted: () => log.push('resolved'),
    onStartFailed: (error) => log.push(`rejected:${error.code}`),
    onNextSegment: () => log.push('next'),
    onClosed: () => log.push('closed'),
  });
  return { session, log };
}

const STARTED = ['resolved', 'start'];

// Keep in sync with SpeechSessionTest.kt and SpeechSessionTests.swift.
describe(SpeechSession, () => {
  it('completes with a final result', () => {
    const { session, log } = setup();
    session.started();
    session.result(['a'], false);
    session.result(['a b'], true);
    expect(log).toEqual([...STARTED, 'result:a:interim', 'closed', 'result:a b:final', 'end:completed']);
  });

  it('hides interim results but still promotes them', () => {
    const { session, log } = setup(false);
    session.started();
    session.result(['a'], false);
    session.finish();
    expect(log).toEqual([...STARTED, 'closed', 'result:a:final', 'end:completed']);
  });

  it('starts implicitly when a result comes first', () => {
    const { session, log } = setup();
    session.result(['a'], false);
    expect(log).toEqual([...STARTED, 'result:a:interim']);
  });

  it.each(['network', 'no-speech'] as const)('rejects on %s before start', (code) => {
    const { session, log } = setup();
    session.fail(code, '');
    expect(log).toEqual(['closed', `rejected:${code}`]);
  });

  it.each(['requestStop', 'abort'] as const)('rejects on %s before start', (method) => {
    const { session, log } = setup();
    session[method]();
    session.started();
    expect(log).toEqual(['closed', 'rejected:aborted']);
  });

  it('emits error before end', () => {
    const { session, log } = setup();
    session.started();
    session.fail('network', '');
    expect(log).toEqual([...STARTED, 'closed', 'error:network', 'end:error']);
  });

  it('reports silence as no-speech', () => {
    const { session, log } = setup();
    session.started();
    session.result([' '], true);
    expect(log).toEqual([...STARTED, 'closed', 'error:no-speech', 'end:error']);
  });

  it('completes silently when stopped without speech', () => {
    const { session, log } = setup();
    session.started();
    expect(session.requestStop()).toBe(true);
    session.fail('no-speech', '');
    expect(log).toEqual([...STARTED, 'closed', 'end:completed']);
  });

  it('keeps the last hypothesis when the recognizer reports no-speech', () => {
    const { session, log } = setup(false);
    session.started();
    session.result(['a'], false);
    session.fail('no-speech', '');
    expect(log).toEqual([...STARTED, 'closed', 'result:a:final', 'end:completed']);
  });

  it('drops the result when aborted', () => {
    const { session, log } = setup(false);
    session.started();
    session.result(['a'], false);
    session.abort();
    expect(log).toEqual([...STARTED, 'closed', 'end:aborted']);
  });

  it('ignores everything after the end', () => {
    const { session, log } = setup();
    session.started();
    session.abort();
    const before = [...log];
    session.started();
    session.result(['late'], true);
    session.fail('network', '');
    session.finish();
    session.abort();
    expect(session.requestStop()).toBe(false);
    expect(log).toEqual(before);
  });

  it('only stops once', () => {
    const { session } = setup();
    session.started();
    expect(session.requestStop()).toBe(true);
    expect(session.requestStop()).toBe(false);
  });

  it('continues with the next phrase', () => {
    const { session, log } = setup(false, true);
    session.started();
    session.result(['a'], true);
    session.result(['b'], false);
    expect(session.requestStop()).toBe(true);
    session.finish();
    expect(log).toEqual([...STARTED, 'result:a:final', 'next', 'closed', 'result:b:final', 'end:completed']);
  });

  it('continues through silence', () => {
    const { session, log } = setup(false, true);
    session.started();
    session.fail('no-speech', '');
    expect(log).toEqual([...STARTED, 'next']);
  });

  it('ends a continuous session on an error', () => {
    const { session, log } = setup(false, true);
    session.started();
    session.fail('network', '');
    expect(log).toEqual([...STARTED, 'closed', 'error:network', 'end:error']);
  });
});
