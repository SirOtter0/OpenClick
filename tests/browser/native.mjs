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

function locate(d, fallback) {
  // Firefox exposes a native child window. Chromium draws the popup inside
  // its own window. Locate the logo on every open as toolbar buttons can move.
  assert.match(process.env.XAUTHORITY ?? '', /xvfb-run/);
  if (d.ff) {
    const lines = execFileSync('xwininfo', ['-root', '-tree'], { encoding: 'utf8' });
    const m = lines.match(/"Firefox".+?\s396x(\d+)\+(\d+)\+(\d+)/);
    if (m) return { left: +m[2] + 1, top: +m[3] + 1, height: +m[1] - 2 };
  }
  // The logo is also visible through the modal backdrop. Exclude the
  // separate browser download hint at the far right of the testing build.
  const width = 570;
  const pixels = execFileSync('import', [
    '-window',
    'root',
    '-crop',
    '570x56+600+90',
    '-depth',
    '8',
    'rgb:-',
  ]);
  let xMin = width,
    yMin = 56,
    yMax = 0;
  for (let y = 0; y < 56; y++) {
    // At Chromium 120's toolbar offset, the remote view's blue heading
    // also intersects this crop. End at the first gap below the logo.
    if (yMax - yMin >= 26 && y > yMax + 1) break;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      if (
        pixels[i + 2] > 105 &&
        pixels[i] * 1.8 < pixels[i + 2] &&
        pixels[i + 1] * 1.35 < pixels[i + 2] &&
        pixels[i] < 120
      ) {
        xMin = Math.min(x, xMin);
        yMin = Math.min(y, yMin);
        yMax = Math.max(y, yMax);
      }
    }
  }
  if (yMax - yMin >= 26 && yMax - yMin < 38) return { left: 600 + xMin - 19, top: 90 + yMin - 15 };
  if (fallback) return fallback; // Settings and profile views have a back button in place of the logo.
  throw new Error('Clicker panel was not visible ' + [xMin, yMin, yMax]);
}
export async function popup(d) {
  await d.openNative();
  d.anchor = locate(d);
  if (!d.ff) {
    // The automatic sign-in hint in Chrome for Testing can shrink while
    // the action is opening. Wait for the browser to finish moving the panel.
    await until(async () => {
      await delay(120);
      const old = d.anchor;
      d.anchor = locate(d);
      return old.left === d.anchor.left && old.top === d.anchor.top;
    }, 'popup position stable');
  }
  return d.anchor;
}
export function click(d, u, v) {
  assert(d.anchor);
  // A hint also collapses while editing. Recompute the position immediately
  // before interacting, including when a modal is open.
  d.anchor = locate(d, d.anchor);
  mouse(d.anchor.left + u, d.anchor.top + v);
}
export async function setField(d, u, v, text) {
  click(d, u, v);
  key('ctrl+a');
  key('BackSpace');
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
  mouse(66, 320);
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
  d.anchor = locate(d, d.anchor);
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

export async function addElement(d, id = 'b') {
  await popup(d);
  await press(d, 355, 399);
  await press(d, 186, 82);
  await press(d, 125, 158);
  await until(() => d.page('document.hasFocus()'), 'picker activated');
  await until(() => hud(d), 'element picker');
  mouse(...(await center(d, id)));
  await delay(350);
  assert.equal(await d.page('lab.state.trusted'), 0, 'confirmation click consumed');
}
export async function clickStep(d, index = 0, repeat = 1) {
  await press(d, 100, 180);
  if (index) await selectItem(d, 138, 191, index);
  await setField(d, 93, 338, repeat);
  key('Return');
  await delay(240);
}
export async function toolbar(d, offset) {
  const [x, y] = await d.page(
    '[(window.mozInnerScreenX??screenX)+innerWidth/2,(window.mozInnerScreenY??(screenY+outerHeight-innerHeight))+innerHeight-37]',
  );
  mouse(x + offset, y);
  await delay(250);
}

export function assertPanelAlert(d, id, pattern) {
  const file = panel(d, id);
  const input = execFileSync('convert', [
    file,
    '+repage',
    '-crop',
    '280x36+52+64',
    '-channel',
    'G',
    '-separate',
    '-resize',
    '300%',
    'png:-',
  ]);
  const text = execFileSync('tesseract', ['stdin', 'stdout', '--psm', '7'], {
    input,
    encoding: 'utf8',
  });
  assert.match(text, pattern);
}
