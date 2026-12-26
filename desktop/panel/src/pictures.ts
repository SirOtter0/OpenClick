// Own drawings. What a button does is a picture first, and a word second.

/** The arrow of the logo. */
export const CURSOR =
  'M54 58Q52 51 59 54L105 71Q111 74 105 77L89 83L102 96Q105 99 102 102L98 106Q95 109 92 106' +
  'L79 92L73 106Q70 112 67 105Z';

const gear = () => {
  const teeth = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4 - Math.PI / 2);
  const edge = [
    [-0.27, 7.1],
    [-0.17, 9.6],
    [0.17, 9.6],
    [0.27, 7.1],
  ] as const;
  const points = teeth.flatMap((turn) =>
    edge.map(([by, far]) =>
      [12 + far * Math.cos(turn + by), 12 + far * Math.sin(turn + by)]
        .map((place) => place.toFixed(2))
        .join(' '),
    ),
  );
  return `M${points.join('L')}Z`;
};
const arrow = (place: string) => `<path class="f" transform="${place}" d="${CURSOR}"/>`;

/** "×2", because a letter in a drawing would be one more word. */
export const TWICE =
  'm3 5.5 6 6M9 5.5l-6 6M12.5 5.6c.2-2.2 1.7-3.6 3.8-3.6 2 0 3.5 1.3 3.5 3.2 0 2.900-4.2 4.3-7.3 7.8h7.5';

/** 24 x 24, drawn with a line. The class `f` fills it. */
const all = {
  window:
    '<rect x="3.5" y="5" width="17" height="14" rx="2.6"/>' +
    '<path class="f" d="M3.5 9.5V7.6A2.6 2.6 0 0 1 6.1 5h11.8a2.6 2.6 0 0 1 2.6 2.6v1.9z"/>',
  pointer: arrow('translate(-11.8 -11.3) scale(.292)'),
  play: '<path class="f" stroke-width="3" d="M9 6.2v11.6L18.2 12z"/>',
  stop: '<rect class="f" stroke-width="3" x="7.4" y="7.4" width="9.2" height="9.2"/>',
  pause: '<path stroke-width="4.4" d="M8.3 6.8v10.4M15.7 6.8v10.4"/>',
  tap:
    arrow('translate(-6.4 -5.4) scale(.262)') + '<path d="M8 3.8v-1M3.4 8.7h-1M4.7 5.4l-.8-.8"/>',
  infinity:
    '<path d="M7.3 8.1C5 8.1 3.2 9.8 3.2 12s1.8 3.9 4.1 3.9c3.7 0 5.7-7.8 9.4-7.8' +
    ' 2.3 0 4.1 1.7 4.1 3.9s-1.8 3.9-4.1 3.9c-3.7 0-5.7-7.8-9.4-7.8z"/>',
  tally: '<path d="M6 5.5v13M10 5.5v13M14 5.5v13M18 5.5v13M3 16.5 21 7.5"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.2V12l3.2 2"/>',
  gear: `<path d="${gear()}"/><circle cx="12" cy="12" r="2.9"/>`,
  steps:
    '<path d="M5.5 8.2v1.6M5.5 14.4V16M11.5 5.5H20M11.5 12H20M11.5 18.5H20"/>' +
    '<circle cx="5.5" cy="5.5" r="2.2"/><circle cx="5.5" cy="12" r="2.2"/>' +
    '<circle cx="5.5" cy="18.5" r="2.2"/>',
  aim: '<circle cx="12" cy="12" r="6.6"/><path d="M12 2.6v5M12 16.4v5M2.6 12h5M16.4 12h5"/>',
  up: '<path d="m7 14 5-5 5 5"/>',
  down: '<path d="m7 10 5 5 5-5"/>',
  next: '<path d="m10 7 5 5-5 5"/>',
  back: '<path d="M19 12H5.5M11 6l-6 6 6 6"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  minus: '<path d="M5.5 12h13"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.8 7l.8 12.5h8.8L17.2 7M10.4 11v5M13.6 11v5"/>',
  sun:
    '<circle cx="12" cy="12" r="4"/><path d="M12 3v1.6M12 19.4V21M3 12h1.6M19.4 12H21M5.6 5.6' +
    'l1.2 1.2M17.2 17.2l1.2 1.2M18.4 5.6l-1.2 1.2M6.8 17.2l-1.2 1.2"/>',
  moon: '<path d="M19.6 14.4A8 8 0 0 1 9.6 4.4a8 8 0 1 0 10 10z"/>',
  auto:
    '<circle cx="12" cy="12" r="8.4"/>' +
    '<path class="f" stroke="none" d="M12 3.6a8.4 8.4 0 0 1 0 16.8z"/>',
  globe:
    '<circle cx="12" cy="12" r="8.6"/>' +
    '<path d="M3.6 12h16.8M12 3.4c5 5 5 12.2 0 17.2M12 3.4c-5 5-5 12.2 0 17.2"/>',
  keys:
    '<rect x="2.8" y="6" width="18.4" height="12" rx="2.6"/>' +
    '<path d="M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8.5 14.2h7"/>',
  glass:
    '<path d="M7 3.8h10M7 20.2h10M8 3.8c0 4.6 3 5.4 4 8.2 1-2.8 4-3.6 4-8.2' +
    'M8 20.2c0-4.6 3-5.4 4-8.2 1 2.8 4 3.6 4 8.2"/>',
  mark: '<path d="M7 4h10v16.2l-5-4-5 4z"/>',
  help:
    '<circle cx="12" cy="12" r="8.6"/>' +
    '<path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.6M12 16.6h.01"/>',
  cover:
    '<path d="M15.5 6.8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h1.3"/>' +
    '<rect x="9" y="9.5" width="12" height="10.5" rx="2"/><path d="m12.3 14.8 2 2 3.5-3.9"/>',
  eye:
    '<path d="M2.6 12S6 5.8 12 5.8 21.4 12 21.4 12 18 18.2 12 18.2 2.6 12 2.6 12z"/>' +
    '<circle cx="12" cy="12" r="2.7"/>',
  chart: '<path stroke-width="3.6" d="M5 19.5v-6M12 19.5v-15M19 19.5V10"/>',
  loop:
    '<path d="M4.5 11V9.5A3.5 3.5 0 0 1 8 6h11M16 3l3 3-3 3M19.5 13v1.5A3.5 3.5 0 0 1 16 18H5' +
    'M8 21l-3-3 3-3"/>',
  check: '<path d="m5.5 12.5 4.3 4.3 8.7-9.6"/>',
  pen: '<path d="m5 19 .8-3.8 9.8-9.8a1.8 1.8 0 0 1 2.6 0l.4.4a1.8 1.8 0 0 1 0 2.6L8.8 18.2z"/>',
  copy:
    '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/>' +
    '<path d="M15.5 5.5A1.5 1.5 0 0 0 14 4H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5"/>',
  close: '<path d="m7 7 10 10M17 7 7 17"/>',
  shield: '<path d="M12 3.5 5 6v5.5c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/>',
  text: '<path d="M9.5 4.5c1.5 0 2.5.6 2.5 2v11c0 1.4-1 2-2.5 2M14.5 4.5c-1.5 0-2.5.6-2.5 2M12 17.5c0 1.4 1 2 2.5 2"/>',
};
export type Picture = keyof typeof all;

/** A drawing of ours as a node. Nothing that comes from outside gets here. */
export function drawn(markup: string): SVGElement {
  const holder = document.createElement('template');
  holder.innerHTML = markup.replace(/>\s+</g, '><');
  const [node] = holder.content.children;
  if (!(node instanceof SVGElement)) throw new Error('Every drawing is one picture');
  return node;
}
export const picture = (name: Picture, size = 24) =>
  drawn(
    `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${all[name]}</svg>`,
  );

type Part = 'left' | 'right' | 'middle' | 'double';
/** A little mouse. The part that clicks is lit. */
export function mouse(part: Part | null, size = 24): SVGElement {
  const lit = (...names: Part[]) => (part && names.includes(part) ? ' class="lit"' : '');
  const twice =
    part === 'double'
      ? '<circle class="hole" cx="21" cy="24" r="8.6"/><path class="twice" transform="translate(14.4 19.4) scale(.58)" d="${TWICE}"/>'
      : '';
  return drawn(
    `<svg class="mouse" width="${size}" height="${size * 1.25}" viewBox="0 0 24 30" aria-hidden="true">
    <path${lit('left', 'double')} d="M11.2 1.5v12.3c-3.3-.1-6.2-.5-8.7-1.3v-1.7c0-5.6 3.4-9 8.7-9.3z"/>
    <path${lit('right')} d="M12.8 1.5v12.3c3.3-.1 6.2-.5 8.7-1.3v-1.7c0-5.6-3.4-9-8.7-9.3z"/>
    <path d="M2.5 14.1c2.8.9 6 1.3 9.5 1.3s6.7-.4 9.5-1.3v5.6c0 5.5-3.7 8.9-9.5 8.9s-9.5-3.4-9.5-8.9z"/>
    <rect class="hole" x="8.9" y="4.2" width="6.2" height="8" rx="3.1"/>
    <rect${lit('middle')} x="10.2" y="5.5" width="3.6" height="5.4" rx="1.8"/>${twice}</svg>`,
  );
}

const animal = (width: number, inside: string) =>
  drawn(
    `<svg class="animal" width="${width}" height="28" viewBox="0 0 ${width} 28" aria-hidden="true">${inside}</svg>`,
  );
/** The slow end of the line. */
export const turtle = () =>
  animal(
    38,
    `<path d="M29.4 19.6c.6-5 2-9.3 5-9.3a3.3 3.3 0 0 1 3.3 3.3c0 2.2-1.6 3.1-3.2 3.5-1.5.4-2.3 1.4-2.5 3.1z"/>
    <path d="M5.3 17.6C5.3 9.3 10.9 3.8 17.7 3.8s12.4 5.5 12.4 13.8z"/>
    <path d="M1.5 21.6c.6-1.9 2-2.6 3.6-2.6h26c1.3 0 2 .7 2 1.6s-.7 1.5-2 1.5H4.6c-1 0-1.8.1-2.3.4-.6.3-1-.2-.8-.9z"/>
    <path d="M8.2 21.5h6.2l-.9 3.8c-.2.9-.8 1.4-1.7 1.4h-1.5c-1 0-1.5-.6-1.6-1.5zM22 21.5h6.2l-.5 3.7c-.1.9-.6 1.5-1.6 1.5h-1.5c-.9 0-1.5-.5-1.7-1.4z"/>
    <path class="cut" d="M11.3 17.3l3.1-8h6.6l3.1 8M14.4 9.3 12.5 6.6M21 9.3l1.9-2.7"/>
    <circle class="hole" cx="35" cy="13" r=".9"/>`,
  );
/** The fast end. */
export const hare = () =>
  animal(
    42,
    `<path d="M28.5 8.9C24.6 7.8 18.9 5.2 16.7 1.9c-.7-1.1.1-2 1.4-1.7 4.6.8 10 4.3 12.3 7.3z"/>
    <path d="M30.5 7.9c-2.6-1.8-5.2-4.3-5.7-6.7-.2-1 .7-1.5 1.7-1C29.7 1.7 32.6 4.6 33.7 7.2z"/>
    <path d="M8.5 13.2c4.2-3.6 9.8-4.3 14.5-3.3 1.9-1.7 4.5-3.2 7.6-3.2 4.3 0 7.6 2.6 7.6 5.2 0 1.9-1.9 2.8-4.2 2.8-1.2 0-2 .6-2.9 1.8-.9 1.3-1.8 2.2-3 2.9l5.6 2.1 4.7.4c1.3.1 1.8.9 1.7 1.6-.1.8-.8 1.2-1.8 1.2l-5.7-.2c-.7 0-1.2-.2-1.8-.5l-7.5-3.8c-2.6.4-5.2.3-7.6-.4-1.1 1.3-2.5 2.4-4.5 3.3l-5.8 2.9c-1.1.5-2.1.3-2.5-.5s.1-1.6 1-2.1l4.8-3c-1.9-1.7-2.4-4.6-.2-7.2z"/>
    <circle cx="6.3" cy="13" r="2.7"/><circle class="hole" cx="32.6" cy="10.6" r="1"/>`,
  );
