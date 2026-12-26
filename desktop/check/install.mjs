// The installer on a real Windows desktop: install, use, install again and take it away.
// CHECK_TOOLS=<folder of the examples> node install.mjs <setup.exe> <family> <OpenClick.exe>
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import {
  BOX,
  KEYS,
  NOTES,
  choose,
  close,
  counts,
  end,
  folder,
  keys,
  kill,
  look,
  middle,
  panel,
  press,
  program as setup,
  quiet,
  ready,
  reads,
  rest,
  running,
  saved,
  say,
  scene as play,
  thing,
} from './panel.mjs';
import { launch, open, openDesk, person, picture, shell, until, wait, windows } from './stage.mjs';

const [, , , family, checked] = process.argv;
const [, version] = /^OpenClick-(.+)-windows-x64-setup\.exe$/.exec(basename(setup));
const { APPDATA, LOCALAPPDATA, USERPROFILE } = process.env;
const ID = basename(folder);
const home = join(LOCALAPPDATA, 'OpenClick');
const installed = join(home, 'OpenClick.exe');
/** Where the panel keeps what WebView2 needs. */
const web = join(LOCALAPPDATA, ID);
const links = [
  join(APPDATA, 'Microsoft/Windows/Start Menu/Programs/OpenClick.lnk'),
  join(USERPROFILE, 'Desktop/OpenClick.lnk'),
];
const megabytes = (bytes) => `${(bytes / 2 ** 20).toFixed(1)} MB`;
const tell = (text) => console.log(`        ${text}`);
const ask = (script) => JSON.parse(shell(`ConvertTo-Json -Compress @(${script})`));

/** What Windows shows in its list of programs. */
const entry = () =>
  ask(`Get-ItemProperty 'HKCU:/Software/Microsoft/Windows/CurrentVersion/Uninstall/OpenClick' -ErrorAction SilentlyContinue |
    Select-Object DisplayName, DisplayVersion, Publisher, URLInfoAbout`)[0];
/** Everything that could start OpenClick without the person. */
const alone = () =>
  ask(`Get-ItemProperty 'HKCU:/Software/Microsoft/Windows/CurrentVersion/Run*', 'HKLM:/Software/Microsoft/Windows/CurrentVersion/Run*' -ErrorAction SilentlyContinue |
      ForEach-Object { $_.PSObject.Properties } | ForEach-Object { "$($_.Name) $($_.Value)" }
    Get-ScheduledTask | ForEach-Object { $_.TaskName }
    Get-Service | ForEach-Object { $_.Name }
    Get-ChildItem "$env:APPDATA/Microsoft/Windows/Start Menu/Programs/Startup" -ErrorAction SilentlyContinue | ForEach-Object { $_.Name }`).filter(
    (one) => /openclick/i.test(one),
  );
const toasts = () =>
  shell(`$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
    [Windows.UI.Notifications.ToastNotificationManager]::History.GetHistory('${ID}') |
      ForEach-Object { $_.Content.GetXml() }`);

/** Goes through the pages of the installer as a person does, and tells which ones there were. */
async function wizard() {
  const ended = launch(setup);
  const pages = [];
  const step = async () => {
    for (const { title, window } of await windows()) {
      if (!title.startsWith('OpenClick Setup')) continue;
      const parts = await look(window);
      const button = parts.find((one) => one.id === '1' && one.enabled);
      if (button) return { button, parts };
    }
  };
  while (pages.at(-1)?.button !== 'Finish') {
    const { button, parts } = await until('the next page of the installer', step, 60);
    picture(`wizard-${Date.now()}`, { x: 460, y: 240, w: 1000, h: 600 });
    pages.push({ button: button.name, texts: parts.map(({ name }) => name).filter(Boolean) });
    await person('click', middle(button.area));
    await wait(800);
  }
  assert.equal(await ended, 0);
  tell(pages.map(({ texts }) => texts.slice(0, 3).join(' · ').slice(0, 110)).join('\n        '));
  return pages;
}
const present = () => [installed, ...links].filter(existsSync).length;
async function remove(...how) {
  const from = Date.now();
  execFileSync(join(home, 'uninstall.exe'), ['/S', ...how]);
  await until('the program is taken away', () => !existsSync(home) && !present(), 30);
  assert.equal(entry(), undefined, 'still in the list of programs');
  tell(`taken away in ${Date.now() - from} ms`);
}
/** Installed, open and with a target, whatever happened before. */
async function restore() {
  await kill();
  if (present() < 3) execFileSync(setup, ['/S']);
  launch(installed);
  await until('the panel', panel, 60);
  await ready('settings');
  if (!saved().includes('"program"')) await choose();
}
const scene = (name, body) => play(name, body, restore);

const desk = await openDesk();
const target = await open(family);
await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await person('place', { window: target.window, ...BOX });
await person('place', { window: desk.notes, ...NOTES });
await rest();

await scene('what a person downloads', async () => {
  const { size } = statSync(setup);
  tell(`${basename(setup)}, ${size} bytes, ${megabytes(size)}`);
  assert.ok(size < 10 * 2 ** 20);
  // Without a word about it, a program has the rights of the person who opens it.
  for (const file of [setup, checked])
    assert.doesNotMatch(readFileSync(file, 'latin1'), /requireAdministrator|highestAvailable/);
});
await scene('installing with the wizard, which opens OpenClick', async () => {
  const pages = await wizard();
  assert.ok(pages.length >= 3);
  await until('the panel', panel, 60);
  await ready('pick');
  assert.equal(running().length, 1);
});
await scene('what it leaves on the computer', async () => {
  assert.deepEqual(readdirSync(home).sort(), ['LICENSES.txt', 'OpenClick.exe', 'uninstall.exe']);
  for (const file of links) {
    const [link] =
      ask(`(New-Object -ComObject Shell.Application).Namespace('${dirname(file).replaceAll('/', '\\')}').ParseName('OpenClick.lnk') |
        ForEach-Object { @{ path = $_.GetLink.Path; id = $_.ExtendedProperty('System.AppUserModel.ID') } }`);
    assert.deepEqual(link, { path: installed, id: ID }, file);
  }
  assert.deepEqual(entry(), {
    DisplayName: 'OpenClick',
    DisplayVersion: version,
    Publisher: 'SirOtter0',
    URLInfoAbout: 'https://github.com/SirOtter0/OpenClick',
  });
  assert.deepEqual(alone(), []);
  // The bundler writes into the program how it was packed, in three letters.
  const [before, after] = [checked, installed].map((file) => readFileSync(file));
  assert.equal(before.length, after.length);
  const other = before.reduce((sum, byte, at) => sum + (byte !== after[at]), 0);
  assert.ok(other <= 3, `${other} bytes are different`);
  for (const name of readdirSync(home)) {
    const bytes = readFileSync(join(home, name));
    for (const text of [bytes.toString('latin1'), bytes.toString('utf16le')])
      assert.doesNotMatch(text, /[a-z]:[\\/](users|a)[\\/]|runneradmin/i, `a path in ${name}`);
  }
  tell(`the program has ${megabytes(after.length)}`);
});
/** The list with the notices of Windows. It is in no list of windows, but it comes to the front.
 *  What is in it can come a moment later than the list itself. */
async function notices(what, there) {
  const list = async (is) => {
    const parts = await look(await person('front'));
    return parts.some(is) && parts;
  };
  // The same keys would close it.
  if (!(await list((one) => one.id === 'NotificationCenterGrid')))
    await keys(KEYS.windows, 'N'.charCodeAt());
  return until(what, () => list(there));
}
await scene(
  'a notice says where OpenClick is when the panel closes for the first time',
  async () => {
    await choose();
    await press('primary');
    await counts(target, 5);
    await close();
    await until('the notice', () => toasts().includes(say('closed')));
    const ours = (one) => one.id === 'Title' && one.name.includes(say('closed'));
    await notices('the notice in the list', ours);
    picture('notices', { x: 1500, y: 0, w: 420, h: 1080 });
    await keys(KEYS.escape);
    shell(`Start-Process '${links[0]}'`);
    await until('the panel comes back', panel);
    await until('the notice is gone', () => !toasts().trim());
  },
);
await scene('a click on a notice that says why it waits opens the panel', async () => {
  // These machines keep notices in the list. A person at home sees them for a moment.
  const quieter = (one) => one.id === 'DoNotDisturbButton';
  const parts = await notices('the button that keeps notices away', quieter);
  if (parts.some((one) => one.name === 'Do not disturb is on'))
    await person('click', middle(parts.find(quieter).area));
  await keys(KEYS.escape);
  if (!(await thing('stop'))) await press('primary');
  await counts(target, 5);
  await close();
  await person('minimize', { window: target.window });
  const text = await until(
    'the notice on the screen',
    async () => {
      const window = await person('under', { x: 1740, y: 960 });
      return (await look(window)).find((one) => one.name?.includes(say('wait.edge')));
    },
    25,
  );
  picture('notice', { x: 1400, y: 700, w: 520, h: 380 });
  await person('click', middle(text.area));
  await until('the panel comes back', panel);
  await until('the notice is gone', () => !toasts().trim());
  await person('place', { window: target.window, ...BOX });
  await counts(target, 5);
});
await scene('installing again while it clicks', async () => {
  if (!(await thing('stop'))) {
    await choose();
    await press('primary');
  }
  await counts(target, 5);
  const before = saved();
  const from = Date.now();
  execFileSync(setup, ['/S']);
  tell(`installed again in ${Date.now() - from} ms`);
  assert.equal(running().length, 0, 'the old one is still there');
  await quiet(target);
  assert.equal(saved(), before);
  assert.equal(present(), 3);
});
await scene('the entry in the Start menu opens it with what was chosen', async () => {
  shell(`Start-Process '${links[0]}'`);
  await until('the panel', panel, 40);
  await reads('A button in', 20);
  await ready('primary');
});
await scene('installing again with the wizard while OpenClick is open', async () => {
  const before = saved();
  await wizard();
  await until('the panel', panel, 40);
  await ready('primary');
  assert.equal(running().length, 1);
  assert.equal(saved(), before);
});
await scene('taking it away leaves the profiles', async () => {
  const before = saved();
  assert.match(before, /"program"/);
  await remove();
  assert.equal(running().length, 0);
  assert.equal(saved(), before);
});
await scene('installing without the rights of an administrator', async () => {
  shell(`runas.exe /trustlevel:0x20000 '\\"${setup}\\" /S'`);
  await until('the program is there', () => present() === 3 && entry(), 60);
  launch(installed);
  await until('the panel', panel, 40);
  await reads('A button in', 20);
});
await scene('taking it away with everything that it kept', async () => {
  await kill();
  assert.ok(existsSync(folder) && existsSync(web));
  await remove('/DELETEAPPDATA');
  assert.ok(!existsSync(folder), 'the profiles are still there');
  await until('what the panel needed is gone', () => !existsSync(web), 10);
});

end();
