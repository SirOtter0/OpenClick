// What a person does with the program on a real Windows desktop: choose, try, start, close the
// panel, work on, and stop in each of the ways.
// CHECK_TOOLS=<folder of the examples> node app.mjs <OpenClick.exe> <family>
import assert from 'node:assert/strict';
import {
  BOX,
  KEYS,
  NOTES,
  choose,
  close,
  counts,
  end,
  family,
  icon,
  keys,
  kill,
  menu,
  middle,
  panel,
  press,
  program,
  quiet,
  ready,
  rest,
  running,
  saved,
  say,
  says,
  scene as play,
  thing,
  title,
} from './panel.mjs';
import {
  launch,
  open,
  openDesk,
  person,
  picture,
  processes,
  shell,
  until,
  wait,
} from './stage.mjs';

// Windows writes down who asks for a connection, from now on.
const CONNECTIONS = '{0CCE9226-69AE-11D9-BED3-505054503030}';
shell(`auditpol /set /subcategory:"${CONNECTIONS}" /success:enable /failure:enable`);
const desk = await openDesk();
const target = await open(family);
/** WebView2 processes of other programs. */
const others = new Set(processes('msedgewebview2').map(({ id }) => id));
const browsers = () => processes('msedgewebview2').filter(({ id }) => !others.has(id));
const clicks = () => target.count().clicks;
/** The program as it is after a target was chosen, whatever happened before. */
const scene = (name, body) =>
  play(name, body, async () => {
    await kill();
    launch(program);
    await choose();
  });

await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await person('place', { window: target.window, ...BOX });
await person('place', { window: desk.notes, ...NOTES });
await rest();

await scene('the first start', async () => {
  const from = Date.now();
  launch(program);
  // Windows prepares WebView2 for a new program, which took up to fifteen seconds here.
  const window = await until('the panel', panel, 60);
  const shown = Date.now() - from;
  await ready('pick');
  console.log(`        shown after ${shown} ms, ready after ${Date.now() - from} ms`);
  assert.equal(await thing('primary'), undefined, 'Start without a target');
  assert.equal(await person('front'), window, 'the panel is not in front');
  assert.equal(running().length, 1);
  picture(`${family}-first`, { x: 700, y: 150, w: 520, h: 760 });
});
await scene('choosing is given up by opening OpenClick again', async () => {
  await press('pick');
  await until('the panel hides', async () => !(await panel()));
  // Longer than a slow page may take to load.
  for (let time = 0; time < 14; time++) {
    await wait(250);
    assert.equal(await panel(), undefined, 'the panel came back by itself');
  }
  assert.equal(await launch(program), 0);
  await until('the panel comes back', panel);
  await ready('pick');
  assert.equal(await thing('primary'), undefined);
  assert.equal(running().length, 1);
});
await scene('a double click on the button of the panel chooses nothing', async () => {
  await person('click', { ...middle((await ready('pick')).area), times: 2 });
  await until('the panel hides', async () => !(await panel()));
  for (let time = 0; time < 4; time++) {
    await wait(250);
    assert.equal(await panel(), undefined, 'something was chosen');
  }
  await keys(KEYS.escape);
  await until('the panel comes back', panel);
  await ready('pick');
  assert.equal(await thing('primary'), undefined);
});
await scene('choosing', async () => {
  const before = clicks();
  await choose();
  const name = say('target.again', { target: `A button in ${title}` });
  assert.equal((await ready('target')).name, name);
  await says(say(family === 'edge' ? 'advice.part' : 'advice.free'));
  assert.equal(await person('front'), await panel(), 'the panel is not in front');
  assert.equal(clicks(), before, 'the program got the click');
});
await scene('trying', async () => {
  const before = clicks();
  await press('try');
  const pointer = await person('pointer');
  await says(say('try.sent'));
  await until('the click', () => clicks() === before + 1, 3);
  await wait(500);
  assert.equal(clicks(), before + 1);
  assert.deepEqual(await person('pointer'), pointer, 'the pointer moved');
  picture(`${family}-tried`, { x: 700, y: 150, w: 520, h: 760 });
});
await scene('two hundred clicks with the panel closed, while the person writes', async () => {
  await press('primary');
  await counts(target, 5);
  await says('Running');
  const open = [...running(), ...browsers()];
  await close();
  await rest();
  await until('WebView2 is gone', () => !browsers().length, 5);
  const [before] = running();
  const from = Date.now();
  const text = 'thequickbrownfoxjumpsoverthelazydog';
  const work = person('work', { x: NOTES.x + 100, y: NOTES.y + 100, text, ms: 9000 });
  await counts(target, 200, 30);
  assert.equal(await work, 0, 'somebody else moved the pointer');
  assert.equal(desk.text(), text);
  const [after] = running();
  const total = (list, key) => list.reduce((sum, one) => sum + one[key], 0);
  console.log(
    `        open: ${open.length} processes, ${total(open, 'megabytes').toFixed(0)} MB;`,
    `closed: ${after.megabytes.toFixed(1)} MB, ${(after.seconds - before.seconds).toFixed(2)} s`,
    `of the processor in ${((Date.now() - from) / 1000).toFixed(1)} s`,
  );
});
await scene('the icon says how it goes and stops it', async () => {
  const one = await icon();
  // Windows 11 says the name of the program once more before that.
  assert.match(one.name, /OpenClick\s+Running\W+[\d,]+ clicks/);
  const items = await menu();
  picture(`${family}-menu`, { x: 1420, y: 680, w: 500, h: 400 });
  console.log(`        ${JSON.stringify(items.map(({ name, enabled }) => [name, enabled]))}`);
  await items.press('stop');
  await quiet(target);
  assert.equal(running().length, 1, 'the icon is gone');
});
await scene('opening it again shows the count', async () => {
  assert.equal(await launch(program), 0);
  await ready('primary');
  const { words: count } = await until('the count', () => thing('statistics'));
  console.log(`        ${JSON.stringify(count || (await thing('statistics')).name)}`);
  assert.equal(running().length, 1);
});
await scene('the shortcut stops it with the panel closed', async () => {
  await press('primary');
  await counts(target, 5);
  await close();
  await rest();
  await counts(target, 5);
  await keys(KEYS.ctrl, KEYS.shift, KEYS.f8);
  await quiet(target);
});
await scene('the panel stops it, opened from the icon', async () => {
  await person('click', middle((await icon()).area));
  await press('primary');
  await counts(target, 5);
  await close();
  assert.equal(await launch(program), 0);
  await press('stop');
  await quiet(target);
});
await scene('pausing and going on from the icon', async () => {
  await press('primary');
  await counts(target, 5);
  await close();
  await (await menu()).press('pause');
  await quiet(target);
  await (await menu()).press('resume');
  await counts(target, 5);
  await (await menu()).press('open');
  await until('the panel', panel);
  await ready('stop');
});
await scene('Escape stops it', async () => {
  // The panel has just been opened, so the keyboard is already in it.
  await ready('stop');
  await keys(KEYS.escape);
  await quiet(target);
});
await scene('a run that ends by itself keeps the icon', async () => {
  await press('limit');
  // A hundred of them is what it offers.
  await press('limit-count');
  await ready('limit-value');
  await press('ok');
  await ready('primary');
  assert.equal((await ready('limit')).name, '100 clicks');
  const before = clicks();
  await press('primary');
  await counts(target, 3);
  await close();
  await until('a hundred clicks', () => clicks() === before + 100, 20);
  await quiet(target);
  assert.equal(running().length, 1);
  assert.equal(await launch(program), 0);
  await says(say('end.limit'));
});
await scene('closing without a run ends the program', async () => {
  await close();
  await until('OpenClick is gone', () => !running().length, 5);
  await until('WebView2 is gone', () => !browsers().length, 5);
});
await scene('the file says nothing about what the person has open', async () => {
  const text = saved();
  const { program: name, window } = JSON.parse(text).profiles[0].targets[0].place;
  console.log(`        ${name} ${JSON.stringify(window)}`);
  for (const secret of ['OpenClick check', '127.0.0.1', 'Program Files', ':\\\\', 'cookie.'])
    assert.ok(!text.includes(secret), secret);
});
await scene('OpenClick asks for no connection', async () => {
  const found =
    shell(`$all = Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 5154, 5155, 5156, 5157, 5158, 5159 } -ErrorAction SilentlyContinue
    "all $($all.Count)"
    $all | ForEach-Object {
      $data = @{}
      foreach ($one in ([xml]$_.ToXml()).Event.EventData.Data) { $data[$one.Name] = $one.'#text' }
      "$($_.Id) $(Split-Path -Leaf $data.Application) $($data.DestAddress) $($data.DestPort)"
    } | Where-Object { $_ -match 'openclick|webview' } | Group-Object | ForEach-Object { "$($_.Count) x $($_.Name)" }`);
  console.log(`        ${found.trim().replaceAll('\r\n', '\n        ')}`);
  assert.match(found, /^all [1-9]/, 'Windows wrote nothing down');
  assert.doesNotMatch(found, /openclick\.exe/i);
});
end();
