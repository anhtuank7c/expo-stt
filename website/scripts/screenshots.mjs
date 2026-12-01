// Takes the screenshots of the demos (docs/demo/*.png) and fails on any JavaScript error.
// Runs the web build in Chrome with a scripted recognizer: no microphone, always the same picture.
//
//   cd example && npx expo export -p web && cd .. && node website/scripts/screenshots.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dist = path.join(root, 'example', 'dist');
const out = path.join(root, 'docs', 'demo');
const CHROME =
  process.env.CHROME ??
  {
    win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  }[process.platform] ??
  'google-chrome';

/** What is said in each demo, and what is pressed before (by accessibility label or text). */
const SHOTS = [
  { id: 'home' },
  {
    id: 'notes',
    press: 'Start listening',
    say: ['Pick up the tickets on Friday, then call the garage about', ' the winter tires'],
    expect: 'winter tires',
  },
  { id: 'search', press: 'Search by voice', say: ['', 'soup'], end: true, expect: 'Pumpkin soup' },
  { id: 'chat', hold: 'Record message', say: ['', "I'm on my way, save me"], expect: 'on my way' },
  { id: 'commands', press: 'Start listening', say: ['turn on the kitchen', ''], expect: 'turn on the kitchen' },
  { id: 'form', press: 'Dictate Name', say: ['', 'Nguyen, table by the window'], expect: 'Nguyen' },
  {
    id: 'practice',
    press: 'Start listening',
    say: ['', 'the quick brown box jumps over the lazy dog'],
    end: true,
    expect: '89%',
  },
  { id: 'playground', press: 'Start', say: ['', 'every event is listed below'], expect: 'interim' },
];

const FAKE = `
  window.webkitSpeechRecognition = class {
    start() { window.__recognition = this; setTimeout(() => this.onstart && this.onstart(), 20); }
    stop() { setTimeout(() => this.onend && this.onend(), 20); }
    abort() {}
  };
  delete window.SpeechRecognition;
  window.__say = (text) => window.__recognition.onresult({ results: [[{ transcript: text }]] });
  window.__end = () => window.__recognition.onend();
  window.__find = (name) => [...document.querySelectorAll('[role=button]')].find(
    (node) => node.getAttribute('aria-label') === name || node.textContent.trim() === name);
`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf', '.ico': 'image/x-icon' };
const server = http
  .createServer((request, response) => {
    const name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    const file = path.join(dist, name);
    const found = file.startsWith(dist) && fs.existsSync(file) && fs.statSync(file).isFile();
    const target = found ? file : path.join(dist, 'index.html');
    response.setHeader('content-type', TYPES[path.extname(target)] ?? 'application/octet-stream');
    response.end(fs.readFileSync(target));
  })
  .listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'expo-stt-shots-'));
const chrome = spawn(CHROME, [
  '--headless=new',
  '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream',
  '--no-first-run',
  '--hide-scrollbars',
  `--user-data-dir=${profile}`,
  '--remote-debugging-port=0',
  'about:blank',
]);
const port = await new Promise((resolve, reject) => {
  chrome.on('error', reject);
  chrome.stderr.on('data', (data) => {
    const match = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(String(data));
    if (match) resolve(match[1]);
  });
});

const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const socket = new WebSocket(pages.find(({ type }) => type === 'page').webSocketDebuggerUrl);
await new Promise((resolve) => (socket.onopen = resolve));
const pending = new Map();
const errors = [];
let lastId = 0;
socket.onmessage = ({ data }) => {
  const { id, method, params, result, error } = JSON.parse(data);
  if (id) pending.get(id)(error ? { error } : result);
  if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description);
  if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
    errors.push(params.args.map(({ value, description }) => value ?? description).join(' '));
  }
};
const send = (method, params = {}) =>
  new Promise((resolve) => {
    pending.set(++lastId, resolve);
    socket.send(JSON.stringify({ id: lastId, method, params }));
  });
const evaluate = async (expression) => {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (exceptionDetails) errors.push(`${expression}: ${exceptionDetails.exception?.description}`);
  return result?.value;
};
const mouse = async (type, name) => {
  const point = await evaluate(
    `(() => { const r = __find(${JSON.stringify(name)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`,
  );
  if (!point) return null;
  const [x, y] = point;
  await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  return { x, y };
};

await send('Runtime.enable');
await send('Page.enable');
await send('Browser.grantPermissions', { permissions: ['audioCapture'], origin });
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1.5, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
fs.mkdirSync(out, { recursive: true });

for (const { id, press, hold, say, end, expect } of SHOTS) {
  await send('Page.navigate', { url: `${origin}/${id === 'home' ? '' : `?scene=${id}`}` });
  await sleep(2500);
  const button = press ?? hold;
  let point = null;
  if (button) {
    point = await mouse('mousePressed', button);
    if (press) await mouse('mouseReleased', button);
    await sleep(900);
    const [final, interim] = say;
    if (final) {
      await evaluate(`__say(${JSON.stringify(final)}); __end()`);
      await sleep(400);
    }
    if (interim) await evaluate(`__say(${JSON.stringify(interim)})`);
    if (end) await evaluate('__end()');
    await sleep(400);
  }
  const text = await evaluate(
    "document.body.innerText + ' ' + [...document.querySelectorAll('input')].map((i) => i.value).join(' ')",
  );
  if (expect && !text?.includes(expect)) errors.push(`${id}: "${expect}" is not on the screen:\n${text}`);
  const overflow = await evaluate('document.documentElement.scrollWidth > innerWidth');
  if (overflow) errors.push(`${id}: wider than the screen`);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(out, `${id}.png`), Buffer.from(data, 'base64'));
  if (hold) {
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
  }
  console.log(`${id}.png`);
}

await send('Browser.close');
server.close();
if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
