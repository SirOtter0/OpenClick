import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { x, key, until, delay, screenshot } from './driver.mjs';

export const bindings = (d) => ({
  toggle: d.ff ? 'alt+shift+a' : 'alt+shift+k',
  pick: 'ctrl+shift+7',
  stop: d.ff ? 'ctrl+shift+8' : 'alt+shift+s',
});
export const hud = (d) => d.page('document.documentElement.lastElementChild.localName==="div"');
export async function center(d, id = 'a') {
  return d.page(
    '(()=>{const r=document.getElementById(' +
      JSON.stringify(id) +
      ').getBoundingClientRect();return [Math.round(r.left+r.width/2+(window.mozInnerScreenX??screenX)),Math.round(r.top+r.height/2+(window.mozInnerScreenY??(screenY+outerHeight-innerHeight)))]})()',
  );
}
export function mouse(xpos, ypos, button = 1) {
  x('mousemove', Math.round(xpos), Math.round(ypos), 'click', button);
}
export async function choose(d, id = 'a') {
  key(bindings(d).pick);
  await until(() => hud(d), 'picker');
  await delay(100);
  mouse(...(await center(d, id)));
  await delay(350);
  assert.equal(await d.page('lab.state.trusted'), 0, 'picking must consume the confirmation click');
}

function locate(d) {
  // Firefox exposes a native child window. Chromium draws the popup inside
  // its own window. Detect the blue speed card once using the test display.
  assert.match(process.env.XAUTHORITY ?? '', /xvfb-run/);
  if (d.ff) {
    const lines = execFileSync('xwininfo', ['-root', '-tree'], { encoding: 'utf8' });
    const m = lines.match(/"Firefox".+?\s396x(\d+)\+(\d+)\+(\d+)/);
    if (m) return { left: +m[2] + 1, top: +m[3] + 1, height: +m[1] - 2 };
  }
  const width = 800;
  const pixels = execFileSync(
    'import',
    ['-window', 'root', '-crop', '800x300+600+0', '-depth', '8', 'rgb:-'],
    { maxBuffer: 1000000 },
  );
  for (let y = 150; y < 299; y++) {
    let start = -1,
      end = -1;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      if (pixels[i + 2] > 170 && pixels[i] < 100 && pixels[i + 1] < 150) {
        if (start === -1) start = x;
        end = x;
      }
    }
    if (end - start >= 325) {
      return { left: 600 + Math.round((start + end) / 2) - 197, top: y - 113, height: 554 };
    }
  }
  throw new Error('Clicker panel was not visible');
}
export async function popup(d) {
  await d.openNative();
  if (!d.anchor || d.ff) d.anchor = locate(d);
  return d.anchor;
}
export function click(d, u, v) {
  assert(d.anchor);
  mouse(d.anchor.left + u, d.anchor.top + v);
}
export async function setField(d, u, v, text) {
  click(d, u, v);
  key('ctrl+a');
  x('type', '--delay', '18', String(text));
  await delay(180);
}
export async function selectItem(d, u, v, index) {
  click(d, u, v);
  await delay(120);
  key('Home');
  for (let i = 0; i < index; i++) key('Down');
  key('Return');
  await delay(240);
}
export async function dismiss(d) {
  key('Escape');
  await delay(200);
  await until(() => d.page('document.hasFocus()'), 'popup dismissed');
}
export async function rate(d, cps) {
  await popup(d);
  await setField(d, 196, 180, cps);
  if (process.env.CAPTURE) screenshot(d.family + '-speed-' + cps);
  await dismiss(d);
}
export async function waitClicks(d, n = 1, timeout = 5000) {
  return until(() => d.page('lab.state.times.length>=' + n), 'clicks >= ' + n, timeout);
}
export async function stopped(d) {
  await until(async () => !(await hud(d)), 'session teardown');
  const first = await d.page('lab.state.times.length');
  await delay(160);
  assert.equal(await d.page('lab.state.times.length'), first, 'late event after stop');
  return first;
}

export function panel(d, name, height = 600) {
  assert.match(process.env.XAUTHORITY ?? '', /xvfb-run/);
  const { left, top } = d.anchor;
  const file = 'artifacts/' + d.family + '-' + name + '.png';
  execFileSync('import', [
    '-window',
    'root',
    '-crop',
    '394x' + height + '+' + left + '+' + top,
    file,
  ]);
  return file;
}
export async function press(d, x, y, wait = 220) {
  click(d, x, y);
  await delay(wait);
}
export function keyboard(...keys) {
  for (const k of keys) key(k);
}
