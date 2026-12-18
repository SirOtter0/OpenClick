import { launch, screenshot } from './driver.mjs';
import { choose, popup, panel, press, selectItem, dismiss } from './native.mjs';
const d = await launch(process.argv[2]);
const snap = (name) => panel(d, name);
const visit = async (name, x, y) => {
  await press(d, x, y);
  snap(name);
};
try {
  await popup(d);
  await dismiss(d);
  await choose(d);
  await popup(d);
  await selectItem(d, 275, 323, 1);
  snap('limited');
  await selectItem(d, 275, 282, 0);
  await visit('profiles', 324, 30);
  await visit('create-profile', 180, 94);
  await press(d, 116, 261);
  await visit('main', 33, 30);
  await visit('preferences', 362, 30);
  await press(d, 33, 30);
  await visit('sequence', 197, 78);
  await visit('click-step', 102, 180);
  await press(d, 110, 398);
  await visit('empty-record', 310, 80);
  await press(d, 76, 80);
  await visit('targets', 355, 401);
  await visit('pick-menu', 200, 93);
} catch (error) {
  screenshot(d.family + '-screens-failure');
  throw error;
} finally {
  await d.close();
}
