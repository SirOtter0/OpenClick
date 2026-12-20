import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { upload } from '../../tests/browser/transfers.mjs';
import { launch, screenshot, key, x, until, delay } from '../../tests/browser/driver.mjs';
import {
  bindings,
  choose,
  addElement,
  hud,
  waitClicks,
  stopped,
  toolbar,
} from '../../tests/browser/native.mjs';

// Companion to the installation guide. Only the local fixture is instrumented.
// The real extension receives input through the browser's own toolbar and commands.
async function verify(family) {
  const d = await launch(family);
  const keys = bindings(d);
  const read = () => d.page('lab.state.order.join("")');
  const prepare = async () => {
    await d.page('lab.reset(), window.observed = [], null');
    assert.equal(await read(), '');
  };
  const dismiss = async () => {
    key('Escape');
    await stopped(d);
  };
  try {
    console.log(family, d.version);
    await d.authorize();
    await choose(d);
    await addElement(d);
    await d.page(`(() => {
      window.observed = [];
      window.targetB = document.getElementById('b');
      window.obstructions = 0;
      document.addEventListener('click', e => {
        if (e.isTrusted) return;
        const rect = e.target.getBoundingClientRect();
        if (e.target.id === 'cover') window.obstructions++;
        window.observed.push({
          id: e.target.id, x: e.clientX + scrollX, y: e.clientY + scrollY,
          dx: e.clientX - rect.x - rect.width / 2, dy: e.clientY - rect.y - rect.height / 2
        });
      }, true);
    })()`);
    const first = await d.page('[innerWidth, innerHeight]');
    key(keys.toggle);
    await waitClicks(d, 4);
    const origin = await d.page('observed[0]');
    assert.equal(origin.id, 'a');
    x('windowsize', d.windowId, 1110, 805);
    await until(() => d.page('innerWidth < ' + first[0]), 'narrower window');
    await d.page(`(() => {
      scrollTo(0, 135);
      targetB.style.transform = "translateX(210px) scale(0.65)";
    })()`);
    await until(() => d.page('scrollY === 135'), 'document scroll');
    const before = await d.page('observed.length');
    await waitClicks(d, before + 6);
    await dismiss();
    const moved = await d.page('observed.slice(' + before + ')');
    assert(moved.length >= 6);
    for (const [i, hit] of moved.entries()) {
      if ((before + i) % 2 === 0) {
        assert.equal(hit.id, 'a');
        assert.equal(hit.x, origin.x);
        assert.equal(hit.y, origin.y);
      } else {
        assert.equal(hit.id, 'b');
        assert(Math.abs(hit.dx) <= 2 && Math.abs(hit.dy) <= 2);
      }
    }
    console.log(
      '✓ fixed document point and live HTML element after window resize, scroll, translation and scaling',
    );
    await prepare();
    await d.page('scrollTo(0, 600)');
    await until(() => d.page('scrollY >= 500'), 'point outside viewport');
    key(keys.toggle);
    await until(() => hud(d), 'offscreen feedback');
    await delay(400);
    assert.deepEqual(await d.page('observed'), []);
    await dismiss();
    await d.page('scrollTo(0, 0), targetB.style.removeProperty("transform")');
    console.log('✓ offscreen point produced no clicks');

    const changes = [
      [
        'covered',
        `const rect = targetB.getBoundingClientRect();
        const cover = document.createElement('button');
        cover.id = 'cover';
        Object.assign(cover.style, {
          position: 'fixed', inset: 'auto', top: rect.top + 'px', left: rect.left + 'px',
          width: rect.width + 'px', height: rect.height + 'px', zIndex: '100'
        });
        document.body.append(cover);`,
      ],
      ['hidden', 'targetB.hidden = true'],
      ['disabled', 'targetB.disabled = true'],
      ['inert', 'targetB.inert = true'],
      ['transparent', 'targetB.style.opacity = "0"'],
      ['aria-disabled', 'targetB.setAttribute("aria-disabled", "true")'],
      ['removed', 'targetB.remove()'],
    ];
    for (const [name, change] of changes) {
      await prepare();
      await d.page(`targetB.addEventListener('click', () => { ${change} }, {once: true})`);
      key(keys.toggle);
      await waitClicks(d, 2);
      await delay(550);
      const sequence = await read();
      assert.match(sequence, /^aba?$/, name);
      assert.equal(await d.page('observed.map(h => h.id).join("")'), sequence, name);
      assert.equal(await d.page('obstructions'), 0);
      assert(await hud(d));
      await d.page(`(() => {
        document.querySelector('#cover')?.remove();
        targetB.hidden = targetB.disabled = targetB.inert = false;
        targetB.style.removeProperty('opacity');
        targetB.removeAttribute('aria-disabled');
        if (!targetB.isConnected) document.querySelector('.pads').append(targetB);
      })()`);
      await delay(400);
      assert.equal(await read(), sequence, 'automatic restart after restoring ' + name);
      await dismiss();
      console.log(
        '✓ ' +
          name +
          ' during playback, received ' +
          sequence.toUpperCase() +
          ', no automatic restart',
      );
    }
    await prepare();
    key(keys.toggle);
    await waitClicks(d, 4);
    await dismiss();
    assert.equal((await read()).slice(0, 4), 'abab');
    console.log('✓ explicit start with the same nodes restored');
  } catch (error) {
    screenshot(family + '-targets-failure');
    throw error;
  } finally {
    await d.close();
  }
}

async function example(family) {
  const d = await launch(family);
  const keys = bindings(d);
  try {
    console.log('Lab-AAB.json', family, d.version);
    await d.authorize();
    const source = join(d.downloads, 'Lab-AAB.json');
    copyFileSync('docs/examples/Lab-AAB.json', source);
    await upload(d, source, 1);
    assert.equal(await d.page('lab.state.times.length'), 0, 'import is passive');
    // Cancel a first review, then accept the two elements together.
    for (const accept of [false, true]) {
      key(keys.toggle);
      await until(() => hud(d), 'review A and B');
      await delay(550);
      assert.equal(await d.page('lab.state.times.length'), 0);
      if (accept) {
        screenshot(family + '-example-review');
        await toolbar(d, 122);
      } else key('Escape');
      assert.equal(await stopped(d), 0);
    }
    console.log('✓ import, cancelled review and confirmation all sent zero actions');
    key(keys.toggle);
    await waitClicks(d, 6);
    assert.equal(await stopped(d), 6);
    const { order, times, a, b, trusted } = await d.page('lab.state');
    assert.deepEqual([a, b, trusted], [4, 2, 0]);
    assert.equal(order.join(''), 'aabaab');
    assert(times[2] - times[1] >= 340 && times[5] - times[4] >= 340);
    console.log('✓ explicit start, AABAAB with wait in both loops, 4 on A and 2 on B');
  } catch (error) {
    screenshot(family + '-example-failure');
    throw error;
  } finally {
    await d.close();
  }
}

for (const family of ['chrome', 'firefox']) {
  await verify(family);
  await example(family);
}
