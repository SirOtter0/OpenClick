// The pictures for the READMEs and the stores, in each language of the panel. The language and what
// the panel shows come from the saved file.
// CHECK_TOOLS=<folder of the examples> CHECK_PICTURES=true node portrait.mjs <OpenClick.exe> chrome
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BOX,
  KEYS,
  NOTES,
  choose,
  close,
  counts,
  end,
  family,
  folder,
  keys,
  kill,
  panel,
  press,
  program,
  reads,
  ready,
  rest,
  running,
  saved,
  scene,
} from './panel.mjs';
import { launch, open, openDesk, person, picture, shell, until, windows } from './stage.mjs';

const words = JSON.parse(readFileSync(join(import.meta.dirname, '../shared/words.json'), 'utf8'));
const LANGUAGES = [
  ['en', 'light', 'Notes', 'meanwhile you work in another window'],
  ['es', 'dark', 'Notas', 'mientras tanto trabajas en otra ventana'],
  ['ca', 'light', 'Notes', 'mentrestant treballes en una altra finestra'],
];
/** Where everything lies in the picture. The stores ask for at least 1366 x 768. */
const SHOT = { x: 5, y: 0, w: 1440, h: 810 };
const GAME = { x: 125, y: 40, w: 790, h: 640 };
/** On the button of the game there. */
const BUTTON = { x: 323, y: 330 };
const WRITING = { x: 430, y: 480, w: 480, h: 290 };
/** Below the picture. */
const AWAY = { ...WRITING, y: 840 };

const desk = await openDesk();
const target = await open(family);
// A plain wall behind the others, with its title above the screen.
await person('place', { window: desk.cover, x: -60, y: -60, w: 1700, h: 1000 });
await person('place', { window: target.window, ...BOX });
await person('place', { window: desk.notes, ...NOTES });
await rest();
launch(program);
await until('the panel', panel, 60);
await choose();
target.order('dress');

/** Opens the panel with this in its file, next to the game. */
async function show(change) {
  if (running().length) await kill();
  const library = JSON.parse(saved());
  change(library, library.profiles[0]);
  library.told = { clicking: true, waiting: true };
  writeFileSync(join(folder, 'openclick.json'), JSON.stringify(library));
  launch(program);
  const window = await until('the panel', panel, 60);
  await ready('settings');
  const [left, top, right, bottom] = (await windows()).find((one) => one.window === window).area;
  await person('place', { window: target.window, ...GAME });
  await person('place', { window: desk.notes, ...AWAY });
  await person('place', { window, x: 945, y: 110, w: right - left, h: bottom - top });
}
const title = (text) =>
  shell(`Add-Type -Name Titles -Namespace Check -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern bool SetWindowText(IntPtr window, string text);'
    $null = [Check.Titles]::SetWindowText([IntPtr]${desk.notes}, '${text}')`);

for (const [at, [language, theme, name, text]] of LANGUAGES.entries()) {
  const dress = (library, profile) => {
    Object.assign(library, { language, theme });
    Object.assign(profile, { mode: 'click', at: 'targets' });
  };
  await scene(
    `clicking in ${language} while somebody writes`,
    async () => {
      title(name);
      await show(dress);
      await press('primary');
      await press('ok');
      await counts(target, 5);
      await reads(words.RUNNING[at]);
      await person('place', { window: desk.notes, ...WRITING });
      await person('click', { x: 600, y: 720 });
      await keys(KEYS.end);
      await person('hold', { key: KEYS.back, times: desk.text().length });
      await person('release', { key: KEYS.back });
      await person('work', { x: 500, y: 590, text, ms: 4000 });
      await counts(target, 40);
      picture(`portrait-running-${language}`, SHOT);
      await press('stop');
    },
    kill,
  );
  await scene(
    `choosing in ${language}`,
    async () => {
      await show(dress);
      // Alone in the middle, because the panel hides.
      const aside = 200;
      await person('place', { window: target.window, ...GAME, x: GAME.x + aside });
      await press('target');
      await until('the panel hides', async () => !(await panel()));
      await person('move', { x: BUTTON.x + aside + 60, y: BUTTON.y + 40 });
      await until('the label', async () =>
        (await windows()).find((one) => one.title.startsWith('Google Chrome · ')),
      );
      await until('it rests', () => new Promise((done) => setTimeout(done, 400, true)));
      picture(`portrait-choose-${language}`, SHOT);
      await keys(KEYS.escape);
      await until('the panel comes back', panel);
    },
    kill,
  );
  await scene(
    `clicking at the pointer in ${language}`,
    async () => {
      await show((library, profile) => {
        dress(library, profile);
        profile.at = 'pointer';
      });
      await press('primary');
      await person('move', BUTTON);
      await counts(target, 40);
      picture(`portrait-pointer-${language}`, SHOT);
      await press('stop');
    },
    kill,
  );
  await scene(
    `a sequence in ${language}`,
    async () => {
      await show((library, profile) => {
        dress(library, profile);
        const [{ id: targetId }] = profile.targets;
        const click = { kind: 'click', targetId, button: null, intervalMs: null, repeat: 3 };
        profile.mode = 'sequence';
        profile.sequence = {
          steps: [click, { kind: 'wait', ms: 1500 }, { ...click, button: 'double', repeat: 1 }],
          loops: 0,
        };
      });
      await ready('primary');
      picture(`portrait-sequence-${language}`, SHOT);
      await close();
    },
    kill,
  );
}
end();
