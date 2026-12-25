import assert from 'node:assert/strict';
import { launch, screenshot, key, x, until, delay } from './driver.mjs';
import {
  addElement,
  popup,
  choose,
  stopped,
  assertPanelAlert,
  bindings,
  center,
  mouse,
  press,
  toolbar,
  waitClicks,
  hud,
} from './native.mjs';

const d = await launch(process.argv[2]);
const keys = bindings(d);
try {
  console.log(d.version);
  await d.navigate(d.main, d.url + '?strict');
  await d.focusMain();
  await d.authorize();
  await choose(d);
  key(keys.toggle);
  await waitClicks(d, 3);
  assert(await hud(d));
  screenshot(d.family + '-strict');
  await toolbar(d, 104);
  await stopped(d);
  console.log('✓ strict page policy and visible toolbar Stop');
  await d.page("document.getElementById('a').disabled=true");
  await d.page('lab.reset()');
  key(keys.toggle);
  await until(() => hud(d), 'error bar');
  await delay(310);
  assert.equal(await d.page('lab.state.times.length'), 0);
  await popup(d);
  assertPanelAlert(d, 'disabled', /target is covered or disabled/i);
  key('Escape');
  await delay(300);
  key(keys.stop);
  await stopped(d);
  console.log('✓ disabled point refused with an explanation');
  // A component in front of button B. Its text is in a slot, its button inside.
  await d.page(`(() => {
    const { left, top, width, height } = document.getElementById('b').getBoundingClientRect();
    const host = document.createElement('x-button');
    host.id = 'component';
    host.style.position = 'absolute';
    host.style.left = left + scrollX + 'px';
    host.style.top = top + scrollY + 'px';
    const inner = host.attachShadow({ mode: 'open' }).appendChild(document.createElement('button'));
    inner.style.width = width + 'px';
    inner.style.height = height + 'px';
    inner.append(document.createElement('slot'));
    window.inside = 0;
    inner.addEventListener('click', () => inside++);
    host.append('Component');
    document.body.append(host);
    document.getElementById('a').disabled = false;
    return null;
  })()`);
  await addElement(d, 'component');
  key(keys.toggle);
  await until(() => d.page('inside >= 3'), 'clicks inside a component');
  key(keys.stop);
  await stopped(d);
  await popup(d);
  await press(d, 312, 80);
  await press(d, 177, 349);
  await until(() => hud(d), 'recording');
  mouse(...(await center(d, 'component')));
  await delay(180);
  await toolbar(d, 42);
  await stopped(d);
  await d.page('(inside=0,null)');
  key(keys.toggle);
  await until(() => d.page('inside === 1'), 'replay inside a component');
  await stopped(d);
  assert.equal(await d.page('inside'), 1);
  assert.equal(await d.page('lab.state.b'), 0);
  console.log('✓ element selected, played and recorded inside a component');
  await d.page('lab.reset()');
  // Browser-owned surfaces must not be scripted. Only the extension action is inspected.
  let reserved;
  if (d.ff) {
    key('ctrl+t');
    await delay(350);
    key('ctrl+l');
    x('type', 'about:addons');
    key('Return');
    reserved = await until(
      async () => (await d.contexts()).find((c) => c.url === 'about:addons')?.context,
      'Firefox Add-ons Manager',
    );
  } else reserved = await d.create('chrome://extensions/', false);
  await delay(750);
  await popup(d);
  assertPanelAlert(d, 'restricted', /regular web page|Open a regular/i);
  key('Escape');
  await delay(180);
  await d.drop(reserved);
  await d.focusMain();
  assert.equal(await d.page('lab.state.times.length'), 0);
  console.log('✓ restricted browser page rejected');
} catch (error) {
  screenshot(d.family + '-surfaces-failure');
  throw error;
} finally {
  await d.close();
}
