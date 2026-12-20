// Check the specific colors in views that axe could not resolve. This
// calculation cannot certify every rendered pixel or interaction state.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync('entrypoints/popup/style.css', 'utf8');
const file = process.argv[2] === '--across-tabs' ? '1.1.0/across-audit' : 'popup-audit';
const { tests } = JSON.parse(readFileSync('docs/evidence/' + file + '.json', 'utf8'));
const white = [255, 255, 255];
const rgb = (hex) => {
  const full = hex.length === 3 ? [...hex].map((v) => v + v).join('') : hex;
  assert.match(full, /^[0-9a-f]{6}$/i);
  return [0, 2, 4].map((pos) => parseInt(full.slice(pos, pos + 2), 16));
};
const luminance = (color) => {
  const [r, g, b] = color.map((v) => {
    const unit = v / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const blend = (base, alpha) => base.map((v) => v + ((255 - v) * alpha) / 255);
const palette = (token, mode) => {
  const match = css.match(
    new RegExp('--' + token + ': light-dark\\(#([0-9a-f]+), #([0-9a-f]+)\\)'),
  );
  assert(match, token);
  return rgb(match[mode === 'light' ? 1 : 2]);
};
const ratios = [];
function compare(pair, fg, bg) {
  const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  const ratio = (a + 0.05) / (b + 0.05);
  assert(ratio >= 4.5, pair + ' ratio ' + ratio);
  ratios.push({ pair, ratio: Number(ratio.toFixed(3)) });
}
const categories = { pseudo: 0, scroll: 0 };
for (const view of tests) {
  if (!view.incomplete.length) continue;
  assert.deepEqual(view.incomplete, ['color-contrast']);
  assert(view.review.length);
  const name = view.name.replace(/^restricted-/, '');
  const gradient = ['clicker', 'fixed', 'count', 'duration', 'delay-count'].includes(name);
  if (!gradient) assert(['help', 'statistics', 'sequence-range', 'target-range'].includes(name));
  for (const node of view.review) {
    assert.equal(node.rule, 'color-contrast');
    assert(node.reason.includes(gradient ? 'pseudo element' : 'partially obscured'), node.target);
    if (gradient) assert.match(node.target, /h2|^#speed$|^\.equivalent$|^button\[data-option=/);
    else assert.match(node.target, /\.hint|h2|^\.nav|^#edit-\d+ > \.entry > (b|small)$/);
  }
  categories[gradient ? 'pseudo' : 'scroll']++;
}
// The maximum white overlay occurs on the strongest decorative ring.
// The speed panel's gradient interpolates between the three specified stops.
const block = (pattern) => {
  const match = css.match(pattern);
  assert(match);
  return match[1];
};
const stops = Array.from(
  block(/\.speed \{([^}]+)\}/).matchAll(/#([a-f0-9]{6})(?![a-f0-9])/g),
  (m) => rgb(m[1]),
);
assert.equal(stops.length, 3);
const maxAlpha = Math.max(
  ...Array.from(block(/\.speed::before \{([^}]+)\}/).matchAll(/#ffffff([a-f0-9]{2})/g), (m) =>
    parseInt(m[1], 16),
  ),
);
const lightest = stops.sort((a, b) => luminance(b) - luminance(a))[0];
compare('Speed, lightest gradient stop', white, lightest);
for (const stop of stops)
  compare('Speed, strongest ring on ' + stop.join(','), white, blend(stop, maxAlpha));
const runBg = rgb(block(/--blue:\s*#([a-f0-9]{6});/));
const keyAlpha = parseInt(block(/\.run kbd \{[^}]*#ffffff([a-f0-9]{2})/), 16);
compare('Shortcut on the primary button', white, blend(runBg, keyAlpha));
compare(
  'Selected unit on white',
  rgb(block(/\.speed \.segmented button\[aria-pressed='true'\]\s*\{[^}]*color:\s*#([a-f0-9]{6})/)),
  white,
);
for (const mode of ['light', 'dark']) {
  compare(mode + ' / error text', palette('red', mode), palette('redBg', mode));
  for (const foreground of ['ink', 'muted']) {
    for (const surface of ['paper', 'hover', 'surface']) {
      compare(
        [mode, foreground, surface].join(' / '),
        palette(foreground, mode),
        palette(surface, mode),
      );
    }
  }
}
console.log(JSON.stringify({ scanned: tests.length, review: categories, ratios }, null, 2));
