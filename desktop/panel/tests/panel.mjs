// The panel in a browser: node desktop/panel/tests/panel.mjs [part of a name]
// Build it first. CHECK_BROWSER=msedge uses the browser that draws it on Windows.
import './scenes/main.mjs';
import './scenes/pointer.mjs';
import './scenes/targets.mjs';
import './scenes/sequence.mjs';
import './scenes/again.mjs';
import './scenes/profiles.mjs';
import './scenes/settings.mjs';
import { play } from './stage.mjs';

await play();
