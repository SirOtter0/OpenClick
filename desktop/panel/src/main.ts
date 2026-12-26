import '../../../entrypoints/popup/style.css';
import './style.css';
import { App } from './app';
import { rust } from './bridge';
import { recovery } from './recovery';

async function open(root: HTMLElement): Promise<void> {
  const [opening, report] = await Promise.all([
    rust.load().catch(() => null),
    rust.status().catch(() => null),
  ]);
  if (opening?.library) new App(root, opening, opening.library, report);
  else recovery(root, opening, () => void open(root));
}

// The menu of the browser offers nothing here, except where text is written.
document.addEventListener('contextmenu', (event) => {
  if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
});
const root = document.getElementById('app');
if (root) void open(root);
