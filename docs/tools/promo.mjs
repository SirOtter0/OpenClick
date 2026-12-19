import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// Render the two text-free brand tiles from the project's original vector.
// ViewBox units are shared so the logo has the same visual weight in both.
const mark = readFileSync('design/mark.svg', 'utf8').replace(/<svg[^>]*>|<\/svg>/g, '');
const dot = (x, y, r, fill, alpha = 1) =>
  '<circle cx="' +
  x +
  '" cy="' +
  y +
  '" r="' +
  r +
  '" fill="' +
  fill +
  '" opacity="' +
  alpha +
  '"/>';
const ring = (r, width, alpha) =>
  '<circle r="' +
  r +
  '" fill="none" stroke="#bce6ff" stroke-width="' +
  width +
  '" opacity="' +
  alpha +
  '"/>';
const route = (angle, side) => {
  const signal = [];
  for (let i = 0; i < 11; i++)
    signal.push(dot(212 + i * 53, 0, i === 4 ? 8 : 4, '#a4e3ff', i % 3 === 0 ? 0.97 : 0.5));
  return (
    '<g transform="rotate(' +
    angle +
    ') scale(' +
    side +
    ' 1)"><path d="M197 0H840" stroke="#c1e3ff" stroke-width="1" opacity=".22"/>' +
    signal.join('') +
    '<g transform="translate(318)">' +
    ring(16, 3, 1) +
    ring(30, 2, 0.6) +
    ring(47, 1.3, 0.28) +
    dot(0, 0, 7, 'white') +
    '</g></g>'
  );
};
for (const [width, height] of [
  [440, 280],
  [1400, 560],
]) {
  const half = (width * 280) / height;
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    width +
    '" height="' +
    height +
    '" viewBox="-' +
    half +
    ' -280 ' +
    2 * half +
    ' 560">' +
    '<defs><linearGradient id="navy" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#0b194e"/><stop offset=".5" stop-color="#163ed5"/><stop offset="1" stop-color="#101848"/></linearGradient>' +
    '<radialGradient id="halo"><stop stop-color="#509eff"/><stop offset=".46" stop-color="#2876ff" stop-opacity=".85"/><stop offset="1" stop-color="#1954ee" stop-opacity="0"/></radialGradient>' +
    '<pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse">' +
    dot(1.7, 1.7, 1.5, 'white', 0.24) +
    '</pattern></defs>' +
    '<rect x="-700" y="-280" width="1400" height="560" fill="url(#navy)"/>' +
    '<rect x="-700" y="-280" width="1400" height="560" fill="url(#grid)"/>' +
    dot(0, 0, 450, 'url(#halo)') +
    [173, 199, 238, 319, 422, 546, 680]
      .map((r, i) => ring(r, i === 1 ? 2 : 1, 0.52 - i * 0.07))
      .join('') +
    route(-24, 1) +
    route(-24, -1) +
    '<g transform="rotate(32)">' +
    dot(-199, 0, 9, '#defaff') +
    dot(238, 0, 7, '#77daff') +
    dot(319, 0, 6, '#a7cfff') +
    '</g>' +
    '<g transform="translate(-124 -124) scale(1.9375)"><rect x="1" y="7" width="126" height="126" rx="35" fill="#051d94" opacity=".5"/><rect x="1" y="1" width="126" height="126" rx="35" fill="#bddaff"/>' +
    mark +
    '</g></svg>';
  execFileSync('rsvg-convert', ['-o', 'docs/images/promo-' + width + 'x' + height + '.png'], {
    input: svg,
  });
}
