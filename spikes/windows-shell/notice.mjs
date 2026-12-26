// Throwaway: where Windows shows the notice of OpenClick, and what a click on it does.
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  BOX,
  NOTES,
  choose,
  close,
  counts,
  keys,
  kill,
  look,
  middle,
  panel,
  press,
  program as setup,
  rest,
} from '../../desktop/check/panel.mjs';
import {
  finish,
  launch,
  open,
  openDesk,
  person,
  picture,
  shell,
  until,
  wait,
  windows,
} from '../../desktop/check/stage.mjs';

const desk = await openDesk();
const target = await open('edge');
await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await person('place', { window: target.window, ...BOX });
await person('place', { window: desk.notes, ...NOTES });
await rest();
const inside = async (window) => {
  for (const one of await look(window)) console.log(`    ${JSON.stringify(one)}`);
};
const ID = 'io.github.sirotter0.openclick';
const forget = () =>
  shell(`$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
    [Windows.UI.Notifications.ToastNotificationManager]::History.Clear('${ID}')`);

execFileSync(setup, ['/S']);
const program = join(process.env.LOCALAPPDATA, 'OpenClick/openclick.exe');
async function notice() {
  await kill().catch(() => {});
  rmSync(join(process.env.APPDATA, ID), { recursive: true, force: true });
  launch(program);
  await until('the panel', panel, 60);
  await choose();
  await press('primary');
  await counts(target, 5);
  await close();
}

const front = async (what) => {
  const { window } = await person('front');
  const own = (await windows()).find((one) => one.window === window);
  console.log(`=== ${what}: ${window} ${JSON.stringify(own ?? 'not in the list of windows')}`);
  return window;
};
const WHOLE = { x: 1500, y: 0, w: 420, h: 1080 };

await notice();
await wait(2000);
await keys(0x5b, 'N'.charCodeAt());
await wait(2000);
const center = await front('the list of notices');
await inside(center);
picture('list', WHOLE);
const own = (await look(center)).filter((one) => one.name.includes('keeps clicking'));
console.log(`found ${own.length}`);
if (own.length) {
  await person('click', middle(own[0].area));
  for (let time = 0; time < 10; time++) {
    await wait(500);
    if (await panel()) break;
  }
  console.log(`panel after a click in the list: ${Boolean(await panel())}`);
  await front('after the click');
}
await keys(0x5b, 'N'.charCodeAt());
await wait(2000);
const again = await front('the list once more');
const bell = (await look(again)).find((one) => /disturb/i.test(one.name));
console.log(`bell ${JSON.stringify(bell)}`);
if (bell) await person('click', middle(bell.area));
await wait(1000);
picture('loud', WHOLE);
await keys(0x1b);
forget();
await wait(1000);
await notice();
await wait(1500);
picture('banner', WHOLE);
await person('click', { x: 1740, y: 960 });
for (let time = 0; time < 10; time++) {
  await wait(500);
  if (await panel()) break;
}
console.log(`panel after a click on the banner: ${Boolean(await panel())}`);
await front('after the banner');
picture('after', WHOLE);
finish(0);
