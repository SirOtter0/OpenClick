import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, screenshot, key, until, delay } from '../../tests/browser/driver.mjs';
import { bindings, hud, waitClicks, stopped, toolbar } from '../../tests/browser/native.mjs';
import { upload } from '../../tests/browser/transfers.mjs';

// Check the actual receiving elements, rather than assuming that a displayed
// setting was applied to the generated events.
const input = JSON.parse(readFileSync('docs/examples/Lab-AAB.json', 'utf8'));
const [a, b] = input.profile.targets;
a.button = 'middle';
a.intervalMs = 220;
b.button = 'right';
b.intervalMs = 420;
const click = ({ id }) => ({
  kind: 'click',
  targetId: id,
  repeat: 1,
  button: null,
  intervalMs: null,
});
input.profile.name = 'Mixed buttons and waits';
input.profile.button = 'double';
input.profile.intervalMs = 760;
input.profile.sequence = {
  loops: 0,
  steps: [
    click(a),
    click(b),
    { ...click(a), button: 'left', intervalMs: 110, repeat: 2 },
    { kind: 'wait', ms: 1200 },
  ],
};

async function exercise(family) {
  const d = await launch(family);
  const keys = bindings(d);
  try {
    console.log(family, d.version);
    await d.authorize();
    const source = join(d.downloads, 'mixed-sequence.json');
    writeFileSync(source, JSON.stringify(input));
    await upload(d, source, 1);
    key(keys.toggle);
    await until(() => hud(d), 'review both elements');
    await delay(500);
    await toolbar(d, 122);
    assert.equal(await stopped(d), 0);
    key(keys.toggle);
    await waitClicks(d, 4);
    key(keys.toggle);
    await delay(1350);
    assert(await hud(d));
    assert.equal(await d.page('lab.state.times.length'), 4);
    const resume = await d.page('performance.now()');
    key(keys.toggle);
    await waitClicks(d, 12, 8000);
    key(keys.stop);
    assert.equal(await stopped(d), 12);
    await delay(1300);
    const { a, b, times, order, kinds, aux, right, left, double, hidden, trusted } =
      await d.page('lab.state');
    assert.deepEqual([a, b, aux, right, left, double, hidden, trusted], [9, 3, 6, 3, 6, 0, 0, 0]);
    assert.equal(order.join(''), 'abaa'.repeat(3));
    assert.deepEqual(kinds, [1, 2, 0, 0, 1, 2, 0, 0, 1, 2, 0, 0]);
    assert(times[4] - resume >= 900, 'remaining wait preserved across pause');
    assert(times[4] - times[3] >= 2350, 'wait and pause combined');
    assert(times[8] - times[7] >= 1180, 'wait replaced previous interval');
    for (let i = 0; i < 3; i++) {
      const gaps = [0, 1, 2].map((j) => times[4 * i + j + 1] - times[4 * i + j]);
      for (const [j, gap] of gaps.entries())
        assert(
          Math.abs(gap - [220, 420, 110][j]) < 80,
          'unexpected target or step interval ' + gap,
        );
      console.log('ABAA intervals in ms', ...gaps.map((gap) => gap.toFixed(2)));
    }
    console.log(
      '✓ middle A, right B, two left overrides on A, three loops of an indefinite sequence',
    );
    console.log(
      '✓ pause in a 1200 ms wait, resume preserved the wait, Stop cancelled the next loop',
    );
  } catch (error) {
    screenshot(family + '-mixed-sequence-failure');
    throw error;
  } finally {
    await d.close();
  }
}
const family = process.argv[2] ?? 'both';
assert(['chrome', 'firefox', 'both'].includes(family));
for (const current of family === 'both' ? ['chrome', 'firefox'] : [family]) await exercise(current);
