// Generates the diagrams, English and Vietnamese, from one description:
//
//   node docs/diagrams/build.mjs   writes expo-stt.{en,vi}.drawio, and with draw.io desktop
//                                  installed (or DRAWIO_BIN set) also svg/{en,vi}/*.svg
//
// Edit this file rather than the .drawio files: they are overwritten.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Page, sequence, toFile } from './drawio.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

const APP = ['app', 'App', 'app'];
const CONTROLLER = ['controller', 'controller', 'js'];
const MODULE = ['module', 'ExpoSttModule', 'native'];
const SESSION = ['session', 'SpeechSession', 'native'];
const ENGINE = ['engine', 'engine', 'native'];

function architecture(t) {
  const page = new Page('architecture', t('1 · Architecture', '1 · Kiến trúc'), 1120, 800);
  page.frame(t('JavaScript, shared by all platforms', 'JavaScript, dùng chung cho mọi nền tảng'), 40, 150, 1040, 270);
  const app = page.node(t('Your app', 'App của bạn'), 'app', 420, 70, 280, 44, 'fontStyle=1;');

  const hold = page.node(t('useHoldToTalk\ngesture', 'useHoldToTalk\ncử chỉ'), 'js', 70, 190, 190, 54);
  const hook = page.node(t('useSpeechRecognition\nReact state', 'useSpeechRecognition\nstate của React'), 'js', 320, 190, 190, 54);
  const listen = page.node(t('listen\none phrase, one promise', 'listen\nmột câu, một promise'), 'js', 570, 190, 190, 54);
  const volume = page.node('useSpeechVolume\naddListener, start, stop', 'js', 840, 190, 210, 54);
  const controller = page.node(
    t(
      'controller\nowner of the one session · asks for permission · delivers the events',
      'controller\nchủ của phiên duy nhất · xin quyền · phân phối event',
    ),
    'js',
    320,
    330,
    440,
    60,
    'fontStyle=1;',
  );
  page.edge('', app, hold, { exit: [0.1, 1], entry: [0.5, 0], points: [[448, 132], [165, 132]], style: 'dashed=1;' });
  page.edge('', app, hook, { exit: [0.25, 1], entry: [0.5, 0], style: 'dashed=1;' });
  page.edge('', app, listen, { exit: [0.75, 1], entry: [0.5, 0], style: 'dashed=1;' });
  page.edge('', app, volume, { exit: [0.9, 1], entry: [0.5, 0], points: [[672, 132], [945, 132]], style: 'dashed=1;' });
  page.edge('', hold, hook, { exit: [1, 0.5], entry: [0, 0.5] });
  page.edge('', hook, controller, { exit: [0.5, 1], entry: [0.216, 0] });
  page.edge('', listen, controller, { exit: [0.5, 1], entry: [0.784, 0] });
  page.edge('', volume, controller, { exit: [0.5, 1], entry: [1, 0.5] });

  const columns = [
    ['iOS · Swift', 'SpeechSession.swift', 'SpeechEngine.swift\nAudioSessionManager', 'SFSpeechRecognizer\nAVAudioEngine'],
    ['Android · Kotlin', 'SpeechSession.kt', 'SpeechEngine.kt', 'SpeechRecognizer'],
    ['Web · TypeScript', 'SpeechSession.ts', 'ExpoSttModule.web.ts\nvolumeMeter.ts', 'Web Speech API'],
  ];
  columns.forEach(([title, session, engine, system], index) => {
    const x = 40 + index * 360;
    page.frame(title, x, 470, 320, 220);
    const module = page.node('ExpoSttModule', 'native', x + 30, 504, 260, 36, 'fontStyle=1;');
    const state = page.node(session, 'native', x + 20, 576, 130, 92, 'fontSize=11;');
    const adapter = page.node(engine, 'native', x + 170, 576, 130, 92, 'fontSize=11;');
    const recognizer = page.node(system, 'system', x + 30, 722, 260, 50);
    page.edge('', controller, module, { exit: [0.25 + index * 0.25, 1], entry: [0.5, 0], points: index === 1 ? [] : [[320 + 440 * (0.25 + index * 0.25), 440], [x + 160, 440]] });
    page.edge('', module, state, { exit: [0.21, 1], entry: [0.5, 0] });
    page.edge('', module, adapter, { exit: [0.79, 1], entry: [0.5, 0] });
    page.edge('', adapter, state, { exit: [0, 0.5], entry: [1, 0.5] });
    page.edge('', adapter, recognizer, { exit: [0.5, 1], entry: [0.79, 0], style: 'startArrow=block;startFill=1;' });
  });
  return page;
}

function states(t) {
  const page = new Page('states', t('2 · States of a session', '2 · Trạng thái của một phiên'), 1080, 620);
  const start = page.box('', 60, 138, 24, 24, 'ellipse;fillColor=#333333;strokeColor=#333333;');
  const starting = page.node('starting', 'state', 160, 120, 140, 60, 'fontStyle=1;');
  const listening = page.node('listening', 'state', 480, 120, 140, 60, 'fontStyle=1;');
  const stopping = page.node('stopping', 'state', 820, 120, 140, 60, 'fontStyle=1;');
  const rejected = page.node(t('start() rejects\nno event at all', 'start() bị reject\nkhông có event nào'), 'end', 140, 430, 180, 64);
  const ended = page.node(t('ended\nexactly one `end` event', 'ended\nđúng một event `end`'), 'end', 440, 430, 520, 64, 'fontStyle=1;');

  page.edge('', start, starting, { exit: [1, 0.5], entry: [0, 0.5] });
  page.edge(t('recognizer is ready,\nor first result → `start`', 'bộ nhận dạng sẵn sàng,\nhoặc có kết quả → `start`'), starting, listening, { exit: [1, 0.5], entry: [0, 0.5] });
  page.edge('requestStop()', listening, stopping, { exit: [1, 0.5], entry: [0, 0.5] });
  page.edge(
    t('continuous: phrase over →\n`result` final, next phrase', 'continuous: hết câu →\n`result` final, câu kế tiếp'),
    listening,
    listening,
    { exit: [0.25, 0], entry: [0.75, 0], points: [[515, 80], [585, 80]] },
  );
  page.edge(t('fail, stop, abort', 'lỗi, stop, abort'), starting, rejected, { exit: [0.5, 1], entry: [0.5, 0] });
  page.edge('abort →\n`end` aborted', listening, ended, { exit: [0.1, 1], entry: [0.105, 0], points: [[494, 320]] });
  page.edge(t('phrase over →\n`result` final,\n`end` completed', 'hết câu →\n`result` final,\n`end` completed'), listening, ended, { exit: [0.9, 1], entry: [0.32, 0], points: [[606, 320]] });
  page.edge(t('fail, or silence →\n`error`, `end` error', 'lỗi, hoặc im lặng →\n`error`, `end` error'), listening, ended, { exit: [0.97, 1], entry: [0.58, 0], points: [[616, 210], [742, 210]] });
  page.edge(t('finished, also in silence →\n`end` completed\nfail → `error`, `end` error\nabort → `end` aborted', 'xong, kể cả im lặng →\n`end` completed\nlỗi → `error`, `end` error\nabort → `end` aborted'), stopping, ended, { exit: [0.5, 1], entry: [0.865, 0] });
  page.note(
    t(
      'An ended session ignores everything, so late callbacks of a recognizer cannot reach the next one.\nonClosed releases the recognizer before the last events are emitted: a listener may start again from `end`.',
      'Phiên đã kết thúc bỏ qua mọi thứ, nên callback muộn của bộ nhận dạng không chạm được phiên sau.\nonClosed giải phóng bộ nhận dạng trước khi phát các event cuối: listener có thể start lại ngay trong `end`.',
    ),
    140,
    530,
    820,
    56,
  );
  return page;
}

const pages = (t) => [
  ['1-architecture', architecture(t)],
  ['2-states', states(t)],

  [
    '3-listen',
    sequence('listen', t('3 · listen()', '3 · listen()'), {
      actors: [APP, ['listen', 'listen()', 'js'], CONTROLLER, MODULE, SESSION, ENGINE],
      steps: [
        ['app', 'listen', 'listen({ locale })'],
        ['listen', 'controller', 'startAs(owner, options)'],
        ['controller', 'module', 'getPermissionsAsync()'],
        {
          frame: 'opt',
          text: t('not granted, can ask again', 'chưa cấp quyền, còn được hỏi'),
          steps: [['controller', 'module', 'requestPermissionsAsync()']],
        },
        {
          frame: 'alt',
          text: t('denied', 'bị từ chối'),
          steps: [
            ['controller', 'listen', t('throws not-allowed', 'ném not-allowed'), 'reply'],
            ['listen', 'app', t('rejects: not-allowed', 'reject: not-allowed'), 'reply'],
            { otherwise: t('granted', 'được cấp') },
            ['controller', 'module', 'start(options)'],
            ['module', 'session', t('new', 'tạo mới')],
            ['module', 'engine', 'start(session)'],
            ['engine', 'session', 'started()'],
            ['session', 'module', 'onStarted, emit start', 'reply'],
            ['module', 'controller', t('promise resolves', 'promise hoàn thành'), 'reply'],
            {
              frame: 'loop',
              text: t('while the user speaks', 'trong lúc người dùng nói'),
              steps: [
                ['engine', 'session', 'result(…, false)'],
                ['session', 'controller', 'result { isFinal: false }', 'reply'],
                ['controller', 'listen', 'onInterim', 'reply'],
              ],
            },
            ['engine', 'session', 'result(…, true)'],
            ['session', 'engine', 'onClosed → release()'],
            ['session', 'controller', 'result { isFinal: true }, end', 'reply'],
            ['controller', 'listen', t('session = null, then end', 'session = null, rồi end'), 'reply'],
            ['listen', 'app', '{ transcript, alternatives }', 'reply'],
          ],
        },
      ],
    }),
  ],

  [
    '4-continuous',
    sequence('continuous', t('4 · Continuous session', '4 · Phiên liên tục (continuous)'), {
      actors: [APP, ['hook', 'useSpeechRecognition', 'js'], MODULE, SESSION, ENGINE, ['os', t('recognizer', 'bộ nhận dạng'), 'system']],
      steps: [
        ['app', 'hook', 'start()'],
        ['hook', 'module', t('start(options)\nthrough the controller', 'start(options)\nqua controller')],
        ['module', 'engine', 'start(session)'],
        ['engine', 'os', t('start listening', 'bắt đầu nghe')],
        {
          frame: 'loop',
          text: t('each phrase, until stop() or abort()', 'mỗi câu, tới khi stop() hoặc abort()'),
          steps: [
            ['os', 'engine', t('interim result', 'kết quả tạm'), 'reply'],
            ['engine', 'engine', t('restart silence timer', 'đặt lại đồng hồ im lặng')],
            ['engine', 'session', 'result(…, false)'],
            ['session', 'hook', 'result → interimTranscript', 'reply'],
            {
              frame: 'alt',
              text: t('the recognizer ends the phrase', 'bộ nhận dạng tự kết thúc câu'),
              steps: [
                ['os', 'engine', t('final result', 'kết quả cuối'), 'reply'],
                ['engine', 'session', 'result(…, true)'],
                { otherwise: t('silenceTimeout is over', 'hết silenceTimeout') },
                ['engine', 'os', t('endSegment(): finalize', 'endSegment(): chốt câu')],
                ['os', 'engine', t('final result', 'kết quả cuối'), 'reply'],
                ['engine', 'session', t('result(…, true), or\nfinish() after 5 s', 'result(…, true), hoặc\nfinish() sau 5 giây')],
              ],
            },
            ['session', 'hook', 'result { isFinal, segment }', 'reply'],
            ['session', 'engine', 'onNextSegment'],
            ['engine', 'os', t('after 150 ms: listen again', 'sau 150 ms: nghe tiếp')],
          ],
        },
        ['app', 'hook', 'stop()'],
        ['hook', 'module', 'stop()'],
        ['module', 'session', 'requestStop() → true'],
        ['module', 'engine', 'endSegment() / stop()'],
        {
          note: t(
            'Between two phrases there is nothing to wait for: the engine calls finish() at once.',
            'Giữa hai câu thì không có gì để chờ: engine gọi finish() ngay.',
          ),
          over: ['session', 'engine'],
        },
        ['engine', 'session', t('result(…, true) or finish()', 'result(…, true) hoặc finish()')],
        ['session', 'hook', 'result, end completed', 'reply'],
        ['hook', 'app', 'onEnd("completed")', 'reply'],
      ],
    }),
  ],

  [
    '5-hold-to-talk',
    sequence('hold', t('5 · Hold to talk', '5 · Giữ để nói'), {
      gap: 220,
      actors: [
        ['finger', t('Finger', 'Ngón tay'), 'app'],
        ['hold', 'useHoldToTalk', 'js'],
        ['hook', 'useSpeechRecognition', 'js'],
        MODULE,
        APP,
      ],
      steps: [
        ['finger', 'hold', t('press', 'nhấn')],
        ['hold', 'hook', 'start({ continuous })'],
        ['hook', 'module', t('permission, start()', 'quyền, start()')],
        {
          frame: 'alt',
          text: t('released before minDuration, or before the microphone is open', 'thả trước minDuration, hoặc trước khi micro mở'),
          steps: [
            ['finger', 'hold', t('release', 'thả')],
            ['hold', 'hook', 'abort()'],
            ['hook', 'hold', t('start() → false, or onEnd', 'start() → false, hoặc onEnd'), 'reply'],
            ['hold', 'app', 'onCancel(too-short | not-ready)'],
            { otherwise: t('slid further than cancelDistance', 'trượt quá cancelDistance') },
            ['finger', 'hold', t('move → isCancelling', 'trượt → isCancelling')],
            ['finger', 'hold', t('release', 'thả')],
            ['hold', 'hook', 'abort()'],
            ['hook', 'hold', 'onEnd(aborted)', 'reply'],
            ['hold', 'app', 'onCancel(cancelled)'],
            { otherwise: t('released normally, or maxDuration is over', 'thả bình thường, hoặc hết maxDuration') },
            ['module', 'hook', t('result, once per phrase', 'result, mỗi câu một lần'), 'reply'],
            ['hook', 'hold', 'onResult → phrases', 'reply'],
            ['finger', 'hold', t('release', 'thả')],
            ['hold', 'hold', t('wait releaseDelay: the last word', 'chờ releaseDelay: chữ cuối')],
            ['hold', 'hook', 'stop()'],
            ['module', 'hook', t('last result, end completed', 'result cuối, end completed'), 'reply'],
            ['hook', 'hold', 'onEnd(completed)', 'reply'],
            ['hold', 'app', t('onSend(all phrases), or onCancel(empty)', 'onSend(mọi câu), hoặc onCancel(empty)')],
            { otherwise: t('the session fails', 'phiên bị lỗi') },
            ['module', 'hook', 'error, end error', 'reply'],
            ['hook', 'app', t('onError, nothing is sent', 'onError, không gửi gì'), 'reply'],
          ],
        },
      ],
    }),
  ],

  [
    '6-failures',
    sequence('failures', t('6 · Failures and races', '6 · Lỗi và tranh chấp'), {
      actors: [APP, ['other', t('Another caller', 'Nơi gọi khác'), 'app'], CONTROLLER, MODULE, SESSION, ENGINE],
      steps: [
        ['app', 'controller', 'start()'],
        {
          frame: 'alt',
          text: t('cancelled while the permission dialog is open', 'huỷ khi hộp thoại quyền đang mở'),
          steps: [
            ['app', 'controller', 'stop() / abort()'],
            ['controller', 'controller', 'isCancelled = true'],
            ['controller', 'app', t('rejects: aborted, module never started', 'reject: aborted, module chưa hề start'), 'reply'],
            { otherwise: t('someone else starts', 'nơi khác gọi start') },
            ['other', 'controller', 'start()'],
            ['controller', 'other', t('rejects: busy', 'reject: busy'), 'reply'],
            { otherwise: t('fails before listening', 'lỗi trước khi nghe') },
            ['controller', 'module', 'start()'],
            ['engine', 'session', 'fail(code)'],
            ['session', 'engine', 'onClosed → release()'],
            ['session', 'controller', t('onStartFailed: no events', 'onStartFailed: không có event'), 'reply'],
            ['controller', 'app', t('rejects: code', 'reject: code'), 'reply'],
            { otherwise: t('the app goes to the background; on iOS also a call or a lost headset', 'app xuống nền; trên iOS còn có cuộc gọi hoặc mất tai nghe') },
            ['module', 'session', t('fail(interrupted), on iOS\nalso from the engine', 'fail(interrupted), trên iOS\ncòn từ engine')],
            ['session', 'engine', 'onClosed → release()'],
            ['session', 'controller', 'error, end error', 'reply'],
            ['controller', 'app', t('error, then end', 'error, rồi end'), 'reply'],
            { otherwise: t('a callback arrives late', 'callback đến muộn') },
            ['engine', 'session', 'result / fail / finish'],
            ['session', 'session', t('ended: ignored', 'đã ended: bỏ qua')],
          ],
        },
      ],
    }),
  ],
];

function findDrawio() {
  const candidates = [
    process.env.DRAWIO_BIN,
    `${process.env.LOCALAPPDATA}\\Programs\\draw.io\\draw.io.exe`,
    'C:\\Program Files\\draw.io\\draw.io.exe',
    '/Applications/draw.io.app/Contents/MacOS/draw.io',
    '/usr/bin/drawio',
  ];
  return candidates.find((file) => file && fs.existsSync(file));
}

const drawio = findDrawio();
for (const lang of ['en', 'vi']) {
  const list = pages((en, vi) => (lang === 'vi' ? vi : en));
  const file = path.join(here, `expo-stt.${lang}.drawio`);
  fs.writeFileSync(file, toFile(list.map(([, page]) => page)));
  console.log(path.basename(file), `${list.length} pages`);
  if (!drawio) continue;

  const out = path.join(here, 'svg', lang);
  fs.mkdirSync(out, { recursive: true });
  // One file per page: the meaning of --page-index differs between versions of draw.io.
  const temp = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'expo-stt-'));
  for (const [name, page] of list) {
    const source = path.join(temp, `${name}.drawio`);
    const target = path.join(out, `${name}.svg`);
    fs.writeFileSync(source, toFile([page]));
    execFileSync(drawio, ['--export', '--format', 'svg', '--theme', 'light', '--output', target, source], { stdio: 'pipe' });
    // Next to every label draw.io writes a PNG fallback, which browsers never show.
    const svg = fs
      .readFileSync(target, 'utf8')
      .replace(/<image [^>]*href="data:image\/png[^>]*?(\/>|>\s*<\/image>)/g, '');
    fs.writeFileSync(target, svg);
    console.log(`svg/${lang}/${name}.svg`, `${Math.round(svg.length / 1024)} KB`);
  }
}
if (!drawio) console.log('draw.io desktop not found: the SVG files were not updated.');
