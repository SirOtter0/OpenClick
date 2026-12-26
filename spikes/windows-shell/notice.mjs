// Throwaway: where Windows shows the notice of OpenClick, and what a click on it does.
import { execFileSync } from 'node:child_process';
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
  ready,
  rest,
  say,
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
const SCREEN = { x: 960, y: 100, w: 960, h: 980 };
const list = async (what) => {
  console.log(`=== ${what}`);
  for (const one of await windows())
    if (/notif|toast|center|CoreWindow|Xaml/i.test(`${one.title} ${one.class}`))
      console.log(JSON.stringify(one));
};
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
  execFileSync('cmd', ['/c', 'rmdir', '/s', '/q', join(process.env.APPDATA, ID)], {
    stdio: 'ignore',
  });
  launch(program);
  await until('the panel', panel, 60);
  await choose();
  await press('primary');
  await counts(target, 5);
  await close();
}

await notice();
for (let time = 0; time < 6; time++) {
  await wait(500);
  await list(`${time * 500 + 500} ms after closing`);
}
picture('quiet', SCREEN);
await keys(0x5b, 'N'.charCodeAt());
await wait(2000);
await list('the list of notices is open');
picture('list', SCREEN);
const center = (await windows()).find((one) => /notification/i.test(one.title));
if (center) {
  await inside(center.window);
  const parts = await look(center.window);
  const own = parts.find((one) => one.name.includes(say('closed')));
  if (own) {
    await person('click', middle(own.area));
    await wait(3000);
    console.log(`panel after a click in the list: ${Boolean(await panel())}`);
    picture('clicked', SCREEN);
  }
}
if (!(await windows()).some((one) => /notification/i.test(one.title))) {
  await keys(0x5b, 'N'.charCodeAt());
  await wait(2000);
}
const again = (await windows()).find((one) => /notification/i.test(one.title));
if (again) {
  const bell = (await look(again.window)).find((one) => /disturb/i.test(one.name));
  console.log(`bell ${JSON.stringify(bell)}`);
  if (bell) await person('click', middle(bell.area));
  await wait(1000);
  await inside(again.window);
  picture('loud', SCREEN);
  await keys(0x1b);
}
forget();
await wait(1000);
await notice();
for (let time = 0; time < 6; time++) {
  await wait(500);
  await list(`loud, ${time * 500 + 500} ms after closing`);
}
picture('toast', SCREEN);
const toast = (await windows()).find((one) => /notification/i.test(one.title));
if (toast) {
  await inside(toast.window);
  await person('click', middle(toast.area));
  await wait(3000);
  console.log(`panel after a click on the notice: ${Boolean(await panel())}`);
  await ready('stop').then(
    () => console.log('and it can be used'),
    (error) => console.log(error.message),
  );
}
finish(0);
