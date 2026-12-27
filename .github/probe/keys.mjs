/* global fetch */
// Temporary: what the panel hears and asks when Enter on Start does nothing after a cold start.
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import * as p from '../../desktop/check/panel.mjs';
import * as s from '../../desktop/check/stage.mjs';

const { person, until, wait } = s;
const { KEYS, AT } = p;
for (const root of ['HKCU:', 'HKLM:'])
  s.shell(`$key = '${root}/Software/Policies/Microsoft/Edge/WebView2/AdditionalBrowserArguments'
    New-Item -Force $key | Out-Null
    Set-ItemProperty $key 'OpenClick.exe' '--remote-debugging-port=9333'`);

/** Runs in the page: writes down keys, focus, drawings and questions to Rust. */
function watch() {
  const log = (window.probe = []);
  const at = () => Math.round(performance.now());
  const name = (node) => node?.id || node?.nodeName || String(node);
  for (const type of ['keydown', 'keypress', 'keyup', 'click', 'focusin', 'focusout'])
    document.addEventListener(
      type,
      (event) => {
        const { key = '', repeat, target, detail } = event;
        setTimeout(() => {
          const more = event.defaultPrevented ? 'prevented' : '';
          log.push(`${time} ${type} ${key} ${name(target)} ${repeat ? 'repeat' : ''} ${more}`);
        });
        const time = at();
        void detail;
      },
      true,
    );
  for (const type of ['focus', 'blur'])
    window.addEventListener(type, () => log.push(`${at()} window ${type}`));
  document.addEventListener('visibilitychange', () =>
    log.push(`${at()} ${document.visibilityState}`),
  );
  new MutationObserver((all) => {
    if (all.some((one) => one.target.className?.includes?.('shell')))
      log.push(`${at()} drawn, focus on ${name(document.activeElement)}`);
  }).observe(document.body, { childList: true, subtree: true });
  const send = window.fetch;
  window.fetch = async (...all) => {
    const what = decodeURIComponent(String(all[0]?.url ?? all[0]))
      .split('/')
      .pop();
    const from = at();
    const reply = await send(...all);
    if (what !== 'status') log.push(`${from} asks ${what}, answer at ${at()}, ${reply.status}`);
    return reply;
  };
  return 'watching';
}
let socket;
let number = 0;
const waiting = new Map();
async function attach() {
  const page = await until(
    'the page',
    async () => {
      const list = await fetch('http://127.0.0.1:9333/json').then(
        (all) => all.json(),
        () => [],
      );
      return list.find((one) => one.url.includes('tauri.localhost'));
    },
    20,
  );
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, fail) => Object.assign(socket, { onopen: done, onerror: fail }));
  socket.onmessage = ({ data }) => {
    const { id, result } = JSON.parse(data);
    waiting.get(id)?.(result?.result?.value ?? JSON.stringify(result));
  };
}
const ask = (expression) =>
  new Promise((done) => {
    waiting.set(++number, done);
    const params = { expression, returnByValue: true };
    socket.send(JSON.stringify({ id: number, method: 'Runtime.evaluate', params }));
  });

let bad = 0;
const rounds = 4;
for (let round = 1; round <= rounds; round++) {
  await p.kill();
  const desk = round === 1 ? await s.openDesk() : globalThis.desk;
  globalThis.desk = desk;
  const target = (globalThis.target ??= await s.open(p.family));
  await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
  await person('place', { window: target.window, ...p.BOX });
  await person('place', { window: desk.notes, ...p.NOTES });
  await p.rest();
  rmSync(p.folder, { recursive: true, force: true });
  if (round > 1) {
    await wait(1500);
    const cache = p.folder.replace('Roaming', 'Local');
    rmSync(join(cache, 'EBWebView'), { recursive: true, force: true, maxRetries: 10 });
  }
  s.launch(p.program);
  await until('the panel', p.panel, 60);
  await attach();
  const first = await ask(`(${watch})()`);
  const focused = async () => (await p.look(await p.panel())).findLast((one) => one.focused)?.id;
  const to = async (id) => {
    await p.ready(id);
    for (let times = 0; times < 60; times++) {
      if ((await focused()) === id) return;
      await p.keys(KEYS.tab);
      await wait(60);
    }
  };
  await to('pick');
  await p.keys(KEYS.enter);
  await until('the panel hides', async () => !(await p.panel()));
  await person('move', { x: AT.x - 22, y: AT.y });
  for (let time = 0; time < 2; time++) await p.keys(KEYS.shift, KEYS.right);
  for (let time = 0; time < 2; time++) await p.keys(KEYS.right);
  await p.keys(KEYS.enter);
  await until('the panel comes back', p.panel);
  await until('the target is saved', () => p.saved().includes('"program"'));
  await to('primary');
  const before = target.count().clicks;
  const now = await ask('Math.round(performance.now())');
  await p.keys(KEYS.enter);
  await wait(2500);
  const clicks = target.count().clicks - before;
  if (!clicks) bad++;
  console.log(`round ${round}: ${first}, Enter at ${now}, ${clicks} clicks`);
  if (!clicks || round === 1)
    console.log((await ask('window.probe.join("\\n")')).replace(/^/gm, '   '));
  socket.close();
}
console.log(`${bad} of ${rounds} rounds without clicks`);
await p.kill();
process.exit(0);
