// The package for the Microsoft Store on a real Windows desktop: install, use, update, take away.
// CHECK_TOOLS=<folder of the examples> node store.mjs <package.msix> <family>
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { add, found, later, remove } from './package.mjs';
import {
  BOX,
  ID,
  NOTES,
  choose,
  close,
  counts,
  end,
  family,
  folder,
  kill,
  look,
  panel,
  press,
  program,
  quiet,
  reads,
  ready,
  rest,
  running,
  saved,
  scene as play,
  thing,
  told,
  waits,
} from './panel.mjs';
import { launch, open, openDesk, person, shell, until } from './stage.mjs';

const file = resolve(process.argv[2]);
const { APPDATA, LOCALAPPDATA } = process.env;
const { family: whole, home, version } = found();
const own = join(LOCALAPPDATA, 'Packages', whole);
const tell = (text) => console.log(`        ${text}`);
/** Installed, open and with a target, whatever happened before. */
const scene = (name, body) =>
  play(name, body, async () => {
    await kill();
    if (!found()) add(file);
    launch(program);
    await until('the panel', panel, 60);
    await ready('settings');
    if (!saved().includes('"program"')) await choose();
  });

const desk = await openDesk();
const target = await open(family);
await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await person('place', { window: target.window, ...BOX });
await person('place', { window: desk.notes, ...NOTES });
await rest();

await scene('what a person gets', async () => {
  const { size } = statSync(file);
  tell(`${size} bytes, ${(size / 2 ** 20).toFixed(1)} MB, version ${version}`);
  assert.ok(size < 10 * 2 ** 20);
  assert.match(version, /^[1-9]\d*\.\d+\.\d+\.0$/);
  tell(readdirSync(home).join(' '));
  for (const name of ['OpenClick.exe', 'LICENSES.txt']) assert.ok(existsSync(join(home, name)));
  const [{ rights, extensions }] = JSON.parse(
    shell(`$all = (Get-AppxPackage '${whole.split('_')[0]}' | Get-AppxPackageManifest).Package
      ConvertTo-Json -Compress @(@{ rights = @($all.Capabilities.ChildNodes | ForEach-Object Name)
        extensions = @($all.SelectNodes('//*[local-name() = "Extension"]') | ForEach-Object Category) })`),
  );
  assert.deepEqual(rights, ['runFullTrust']);
  assert.deepEqual(extensions, [], 'it could start without the person');
});
await scene('it is in the Start menu and has not started', async () => {
  const entries = JSON.parse(
    shell(`ConvertTo-Json -Compress @(Get-StartApps OpenClick | ForEach-Object AppID)`),
  );
  assert.deepEqual(entries, [`${whole}!OpenClick`]);
  assert.equal(running().length, 0);
});
await scene('the first start, choosing and clicking', async () => {
  launch(program);
  await until('the panel', panel, 60);
  await ready('pick');
  await choose();
  await press('primary');
  await counts(target, 20);
});
await scene('a notice says where it is when the panel closes for the first time', async () => {
  if (!(await thing('stop'))) await press('primary');
  await close();
  await told();
  assert.equal(await launch(program), 0);
  await ready('stop');
});
await scene('a click on a notice that says why it waits opens the panel', async () => {
  await waits(target);
  await person('place', { window: target.window, ...BOX });
  await counts(target, 5);
  assert.equal(running().length, 1);
  await press('stop');
  await quiet(target);
});
await scene('all that it keeps is in the folder of the package', async () => {
  tell(`${folder.slice(own.length)}: ${readdirSync(folder).join(' ')}`);
  assert.match(saved(), /"program"/);
  for (const place of [APPDATA, LOCALAPPDATA])
    assert.ok(!existsSync(join(place, ID)), `there is something in ${place}`);
});
await scene('an update from the store keeps the profiles', async () => {
  if (!(await thing('stop'))) await press('primary');
  await counts(target, 5);
  const before = saved();
  const next = version.replace(/^(\d+\.\d+)\.\d+/, '$1.9');
  add(later(file, next));
  assert.equal(found().version, next);
  assert.equal(running().length, 0, 'the old one is still there');
  await quiet(target);
  assert.equal(saved(), before);
  launch(program);
  await until('the panel', panel, 60);
  await reads('A button in', 20);
  await ready('primary');
});
await scene('taking it away while it clicks leaves nothing', async () => {
  await press('primary');
  await until('five clicks', async () => {
    // It asks once after a new start.
    if (await thing('ok')) await press('ok');
    return target.count().clicks > 0 && (await thing('stop'));
  });
  await counts(target, 5);
  remove();
  assert.equal(found(), undefined);
  assert.equal(running().length, 0);
  await quiet(target);
  await until('its folder is gone', () => !existsSync(own), 10);
  assert.equal(await panel(), undefined);
});
assert.ok(await look(desk.notes));
end();
