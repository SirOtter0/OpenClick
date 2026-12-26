// The picture that is the panel: a mouse, its cable, and what gets the clicks. Every part of it
// is a button.
import type { Button } from '../../../src/core/model';
import { btn, el, identify, label } from '../../../src/ui/dom';
import type { Child } from '../../../src/ui/dom';
import type { App } from './app';
import { complete, done, programName, rateOf } from './model';
import type { At, Step } from './model';
import { alive, entitle, fill, pictures, tell } from './parts';
import { CURSOR, drawn, mouse, picture, TWICE } from './pictures';
import { speedSheet } from './speed';
import { counted, number, sentence } from './words';

// All of it is drawn on 340 x 212.
const LEFT = 'M60 31.1V109.5Q32 108.5 4 100V88C4 52 26 31.6 60 31.1Z';
const RIGHT = 'M64 31.1V109.5Q92 108.5 120 100V88C120 52 98 31.6 64 31.1Z';
const BODY = 'M4 104.3Q32 113 62 113.5T120 104.3V144C120 184 96 208 62 208S4 184 4 144Z';
const PLUGGED = 'M62 32V30C62 14 74 4 90 4H230C246 4 258 14 258 30V40';
const LOOSE = 'M62 32V30C62 14 74 4 90 4H120C136 4 148 14 148 30V64';
const LEASH =
  'M62 32V30C62 14 74 4 90 4H296C312 4 322 14 322 30V132C322 160 304 172 286 160L276 150';
const PLUG = '<path class="plug" d="M248 41h20v9h-20z"/>';
const PINS = '<path class="plug" d="M141 64h14v11h-14zM145 77v6M151 77v6"/>';
const ARROW = `<path class="arrow" transform="translate(140 -8) scale(1.52)" d="${CURSOR}"/>`;
const LOGO = `<svg class="logo" width="78" height="76" viewBox="13 9 104 101" aria-hidden="true">
  <path class="ring" d="M88 51a33 33 0 1 0-37 37"/><path d="${CURSOR}"/></svg>`;

const parts: Record<Button, string> = {
  left: `<svg width="56" height="79" viewBox="4 31 56 79" aria-hidden="true"><path class="fill" d="${LEFT}"/></svg>`,
  right: `<svg width="56" height="79" viewBox="64 31 56 79" aria-hidden="true"><path class="fill" d="${RIGHT}"/></svg>`,
  middle: `<svg width="31" height="51" viewBox="0 0 31 51" aria-hidden="true"><rect class="gap" width="31" height="51" rx="15.5"/>
    <rect class="fill" x="4.5" y="4.5" width="22" height="42" rx="11"/><path class="ribs" d="M10.5 19.5h10M10.5 25.5h10M10.5 31.5h10"/></svg>`,
  double: `<svg width="43" height="43" viewBox="0 0 43 43" aria-hidden="true"><circle class="gap" cx="21.5" cy="21.5" r="21.5"/>
    <circle class="fill" cx="21.5" cy="21.5" r="17"/><path class="ribs" transform="translate(10.4 14.4)" d="${TWICE}"/></svg>`,
};
/** In the order of a hand: from left to right, and then what is not on every mouse. */
const order = ['left', 'middle', 'right', 'double'] as const;

export function scene(app: App): HTMLElement {
  const { profile: p, busy } = app;
  const pointer = p.at === 'pointer';
  const sequence = p.mode === 'sequence';
  const cable = pointer ? LEASH : p.targets.length ? PLUGGED : LOOSE;
  const end = pointer ? ARROW : p.targets.length ? PLUG : PINS;
  const drawing = drawn(
    `<svg class="drawing" width="340" height="212" viewBox="0 0 340 212" aria-hidden="true">
    <path class="cable" d="${cable}"/><path class="dots" d="${cable}"/>${end}
    ${sequence ? '' : `<path class="mousing" d="${BODY}"/>`}</svg>`,
  );
  const node = el(
    'div',
    'scene',
    drawing,
    ...(sequence ? [strip(app)] : [...order.map((name) => part(app, name)), rate(app)]),
    !pointer && (window(app) as Child),
    !busy && where(app),
  );
  // The dots go as fast as the clicks, as long as an eye can follow them.
  const beat = Math.max(0.33, done(p).intervalMs / 1000);
  node.style.setProperty('--beat', `${Math.min(beat, 3)}s`);
  return node;
}

/** One button of the mouse. */
function part(app: App, name: Button): Child {
  const { profile: p, t, busy } = app;
  const { button } = done(p);
  // Not every mouse has one, so it is only there when it says something.
  if (name === 'double' && busy && button !== name) return false;
  const node = btn('', () => app.clicking(name), 'part ' + name);
  node.append(drawn(parts[name]));
  node.setAttribute('aria-pressed', String(name === button));
  if (name === button || (name === 'left' && button === 'double')) node.classList.add('lit');
  node.disabled = busy;
  return identify('button-' + name, entitle(node, t(`click.${name}`)));
}

/** The speed is written on the back of the mouse. */
function rate(app: App) {
  const { profile: p, t, locale, busy } = app;
  const count = el('b');
  const button = btn('', () => speedSheet(app), 'rate');
  const unit = el('span');
  button.append(count, ' ', unit);
  button.disabled = busy;
  return alive(identify('rate', button), () => {
    const now = done(p).intervalMs;
    const text = number(locale, rateOf(p.unit, now));
    tell(count, text);
    tell(unit, t(`unit.${p.unit}`));
    button.style.setProperty('--wide', String(width(text)));
    // Its name is what it shows, so that a voice can call it.
    button.title = app.rate(now);
  });
}
/** How wide a number is, for a letter of 1 px. */
export function width(text: string) {
  const digits = text.replace(/\D/g, '').length;
  return digits * 0.55 + (text.length - digits) * 0.2;
}

/** The window that gets the clicks, or an empty frame. */
function window(app: App) {
  const { profile: p, t, busy } = app;
  const [first, second] = p.targets;
  if (!first) {
    // The big button does the same for the keyboard and for a reader.
    const frame = el('span', 'frame press', picture('aim', 72));
    frame.addEventListener('click', () => app.pick());
    return frame;
  }
  const several = second && t('target.several', { count: String(p.targets.length) });
  const button = btn(
    '',
    () => (several ? app.go('targets') : app.pick(first)),
    several ? 'window several' : 'window',
  );
  const name = several ?? programName(first.place.program);
  button.append(el('span', 'bar', el('span', 'long', name), picture('close', 17)), drawn(LOGO));
  button.disabled = busy;
  const target = sentence(app.nameOf(first));
  return identify('target', entitle(button, several ?? t('target.again', { target })));
}

function where(app: App) {
  const { profile: p, t } = app;
  const node = pictures<At>(
    'at',
    t('at'),
    p.at,
    [
      { value: 'targets', title: t('at.targets'), art: picture('window', 22) },
      { value: 'pointer', title: t('at.pointer'), art: picture('pointer', 22) },
    ],
    (at) =>
      app.edit(() => {
        p.at = at;
        if (at === 'targets') complete(p);
      }),
  );
  node.classList.add('where');
  return node;
}

const SHOWN = 4;
/** The steps in place of the mouse. During a run the one that it is at is lit. */
function strip(app: App) {
  const { profile: p, t, locale, busy } = app;
  const { steps } = p.sequence;
  const open = () => app.go('steps');
  if (!steps.length) {
    const none = el('div', 'strip press', el('span', 'bead none', picture('plus', 22)));
    none.addEventListener('click', open);
    return none;
  }
  const node = identify('strip', el('div', busy ? 'strip' : 'strip press'));
  node.setAttribute('role', 'img');
  if (!busy) node.addEventListener('click', open);
  let shown = '';
  return alive(node, () => {
    const at = busy ? (app.report?.stats.actionIndex ?? 0) : -1;
    if (shown === String(at)) return;
    shown = String(at);
    const more = !busy && steps.length > SHOWN ? steps.length - SHOWN + 1 : 0;
    const from = Math.max(0, Math.min(at - 1, steps.length - SHOWN));
    const some = steps.slice(from, from + SHOWN - (more ? 1 : 0));
    fill(node, [
      ...some.map((step, i) => bead(app, step, from + i === at)),
      more > 0 && el('span', 'bead more', `+${number(locale, more)}`),
    ]);
    const count = String(steps.length);
    label(
      node,
      busy
        ? t('steps.at', { at: String(at + 1), of: count })
        : counted(locale, 'steps.count', steps.length).replace('{n}', number(locale, steps.length)),
    );
  });
}
function bead({ profile: p, locale }: App, step: Step, now: boolean) {
  const wait = step.kind === 'wait';
  const target = !wait && p.at === 'targets' && p.targets.find(({ id }) => id === step.targetId);
  const button = wait ? null : (step.button ?? (target || null)?.button ?? p.button);
  const text = wait ? `${number(locale, step.ms / 1000)} s` : `×${number(locale, step.repeat)}`;
  return el(
    'span',
    now ? 'bead now' : 'bead',
    wait ? picture('glass', 24) : mouse(button, 21),
    el('span', 'long', text),
  );
}
