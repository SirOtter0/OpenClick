// The pictures for the READMEs: OpenClick clicks in a window that lies partly behind another one,
// where somebody writes. In each language of the panel, which comes from the saved file.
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
  rest,
  running,
  saved,
  scene,
} from './panel.mjs';
import { launch, open, openDesk, person, picture, until, windows } from './stage.mjs';

const words = JSON.parse(readFileSync(join(import.meta.dirname, '../shared/words.json'), 'utf8'));
const LANGUAGES = [
  ['en', 'light', 'meanwhile you work in another window'],
  ['es', 'dark', 'mientras tanto trabajas en otra ventana'],
  ['ca', 'light', 'mentrestant treballes en una altra finestra'],
];
const desk = await openDesk();
const target = await open(family);
// A plain wall behind the others, with its title above the screen.
await person('place', { window: desk.cover, x: 0, y: -60, w: 1500, h: 1000 });
await person('place', { window: target.window, ...BOX });
await person('place', { window: desk.notes, ...NOTES });
await rest();
launch(program);
await until('the panel', panel, 60);
await choose();

for (const [at, [language, theme, text]] of LANGUAGES.entries())
  await scene(
    `the panel in ${language} while somebody writes`,
    async () => {
      await close();
      await until('OpenClick is gone', () => !running().length, 5);
      const library = { ...JSON.parse(saved()), language, theme };
      writeFileSync(join(folder, 'openclick.json'), JSON.stringify(library));
      launch(program);
      await press('primary');
      await press('ok');
      await counts(target, 5);
      await reads(words.RUNNING[at]);

      const window = await panel();
      const [left, top, right, bottom] = (await windows()).find(
        (one) => one.window === window,
      ).area;
      await person('place', { window: target.window, x: 125, y: 30, w: 790, h: 560 });
      await person('place', { window: desk.notes, x: 430, y: 430, w: 480, h: 290 });
      await person('place', { window, x: 945, y: 40, w: right - left, h: bottom - top });
      await person('click', { x: 600, y: 600 });
      await keys(KEYS.end);
      await person('hold', { key: KEYS.back, times: desk.text().length });
      await person('release', { key: KEYS.back });
      await person('work', { x: 500, y: 540, text, ms: 4000 });
      await counts(target, 40);
      picture(`portrait-${language}`, { x: 100, y: 0, w: 1280, h: 800 });
      await press('stop');
    },
    kill,
  );
end();
