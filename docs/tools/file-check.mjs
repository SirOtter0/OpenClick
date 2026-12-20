import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, screenshot, x, key, delay } from '../../tests/browser/driver.mjs';
import {
  bindings,
  dismiss,
  popup,
  press,
  panel,
  setField,
  stopped,
  waitClicks,
} from '../../tests/browser/native.mjs';
import { upload } from '../../tests/browser/transfers.mjs';

const example = JSON.parse(readFileSync('docs/examples/Lab-AAB.json', 'utf8'));
async function invalidFiles(d) {
  const format = /check the values or file format/i;
  const cases = [
    ['empty', '', format],
    ['truncated', '{"format":', format],
    ['encoding', Buffer.from([255, 254, 1]), format],
    ['schema', JSON.stringify({ ...example, schema: 999 }), /unsupported data version/i],
    ['unknown-key', JSON.stringify({ ...example, other: 1 }), format],
    ['size', Buffer.alloc(512 * 1024 + 1), /file or profile is too large/i],
  ];
  for (const [name, text, reason] of cases) {
    const file = join(d.downloads, name + '.json');
    writeFileSync(file, text);
    await upload(d, file, 1, reason);
    assert.equal(await d.page('lab.state.times.length'), 0);
    console.log('✓', name, 'rejected in the native file flow, no actions');
  }
}

async function longEditor(d) {
  const file = join(d.downloads, 'last-step.json');
  const spec = await d.page(`(()=>{const r=document.getElementById('b').getBoundingClientRect();
    return {kind:'point',x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()`);
  const target = { ...example.profile.targets[0], spec };
  const steps = Array.from({ length: 1999 }, () => ({ kind: 'wait', ms: 1 }));
  steps.push({ kind: 'click', targetId: target.id, button: null, intervalMs: 100, repeat: 1 });
  const profile = {
    ...example.profile,
    name: 'Last step',
    limit: { kind: 'infinite' },
    targets: [target],
    sequence: { steps, loops: 1 },
  };
  writeFileSync(file, JSON.stringify({ ...example, profile }));
  await upload(d, file, 1);
  assert.equal(await d.page('lab.state.times.length'), 0);
  await popup(d);
  panel(d, 'last-start');
  await press(d, 252, 226);
  key('End');
  key('Return');
  await delay(350);
  panel(d, 'last-range');
  // Scroll within the native list, keeping the action controls in view.
  x(
    'mousemove',
    d.anchor.left + 176,
    d.anchor.top + 335,
    'click',
    '--repeat',
    55,
    '--delay',
    12,
    '5',
  );
  await delay(450);
  panel(d, 'last-scrolled');
  await press(d, 135, 399);
  const shot = panel(d, 'last-dialog');
  const text = execFileSync('tesseract', [shot, 'stdout', '--psm', '6'], { encoding: 'utf8' });
  assert.match(text, /Edit step 2000/i);
  await setField(d, 186, 387, '3');
  key('Return');
  await delay(450);
  panel(d, 'last-edited');
  await dismiss(d);
  key(bindings(d).toggle);
  await waitClicks(d, 3, 20000);
  assert.equal(await stopped(d), 3);
  assert.equal(await d.page('lab.state.order.join("")'), 'bbb');
  console.log('✓ stepped to 1951–2000, edited step 2000, exact replay BBB');
}

const family = process.argv[2] ?? 'both';
assert(['chrome', 'firefox', 'both'].includes(family));
for (const current of family === 'both' ? ['chrome', 'firefox'] : [family]) {
  const d = await launch(current);
  try {
    await d.authorize();
    console.log(current, d.version);
    if (process.argv[3] !== 'editor') await invalidFiles(d);
    await longEditor(d);
  } catch (error) {
    screenshot(current + '-file-failure');
    throw error;
  } finally {
    await d.close();
  }
}
