// What the screens are made of: round buttons with a picture and a word, rows, and numbers with
// a minus and a plus.
import { btn, el, identify, label } from '../../../src/ui/dom';
import type { Child } from '../../../src/ui/dom';
import { namesOf } from './keys';
import type { Locale } from '../../../src/core/model';
import { nudge } from './model';
import { picture } from './pictures';

/** A screen: what it shows, and the buttons that stay below it. The big one is in the middle. */
export interface Page {
  body: Child[];
  dock?: Dock;
}
export type Dock = [left: Child, middle: Child, right?: Child];

const living = new WeakMap<Element, () => void>();
/** Something that follows the values while they change. */
export function alive<T extends HTMLElement>(node: T, update: () => void): T {
  update();
  living.set(node, update);
  node.dataset.live = '';
  return node;
}
export function refresh(root: ParentNode) {
  for (const node of root.querySelectorAll('[data-live]')) living.get(node)?.();
}
/** A reader notices every change, even one that changes nothing. */
export function tell(node: Element, text: string) {
  if (node.textContent !== text) node.textContent = text;
}
/** What a reader calls it, and what the pointer shows. */
export function entitle<T extends HTMLElement>(node: T, title: string): T {
  if (node.title === title) return node;
  node.title = title;
  return label(node, title);
}
/** Draws the inside again, and the focus stays where it was. */
export function fill(body: HTMLElement, children: Child[]) {
  const held = body.contains(document.activeElement) ? document.activeElement?.id : '';
  body.replaceChildren(...el('div', '', ...children).childNodes);
  if (held) document.getElementById(held)?.focus();
}

/** What cannot be changed now looks quiet. */
export function lock<T extends HTMLElement>(node: T, locked = true): T {
  const all = 'button, input, select';
  if (locked)
    for (const control of node.querySelectorAll<HTMLButtonElement>(all)) control.disabled = true;
  return node;
}

/** A round picture with its word below. */
export function round(id: string, title: string, art: Node, run: () => void, cls = '') {
  const button = btn('', run, ('round ' + cls).trim());
  button.append(el('span', 'disc', art), el('small', '', title));
  return identify(id, button);
}
/** The one thing to do now. */
export const big = (id: string, title: string, art: Node, run: () => void) =>
  round(id, title, art, run, 'big');
/** A picture alone, for what everybody knows. */
export function tool(id: string, title: string, art: Node, run: () => void) {
  const button = btn('', run, 'tool');
  button.append(art);
  return identify(id, entitle(button, title));
}

export interface Option<T extends string> {
  value: T;
  title: string;
  art: Child;
}
/** Some pictures, and one of them is chosen. The start of their IDs is the same. */
export function pictures<T extends string>(
  id: string,
  title: string,
  chosen: T,
  options: readonly Option<T>[],
  run: (value: T) => void,
  /** With their words below them, or side by side in one bar. */
  words = false,
) {
  const node = label(el('div', words ? 'kinds' : 'switch'), title);
  node.setAttribute('role', 'group');
  for (const { value, title, art } of options) {
    // What it is already may have a number of its own, which another choice would replace.
    const choose = () => {
      if (value !== chosen) run(value);
    };
    const name = `${id}-${value}`;
    const mark = art instanceof Node ? art : el('span', 'text', art);
    const button = words ? round(name, title, mark, choose) : tool(name, title, mark, choose);
    // A word is its own name. The longer one is only for the pointer.
    if (mark !== art) button.removeAttribute('aria-label');
    button.setAttribute('aria-pressed', String(value === chosen));
    node.append(button);
  }
  return node;
}

/** A list of names. The browser opens it, so it can be longer than the window. */
export function names<T extends string>(
  id: string,
  title: string,
  chosen: T,
  options: readonly (readonly [value: T, name: string])[],
  run: (value: T) => void,
) {
  const list = identify(id, label(el('select'), title));
  for (const [value, name] of options) {
    const item = el('option', '', name);
    item.value = value;
    item.selected = value === chosen;
    list.append(item);
  }
  list.addEventListener('change', () => run(list.value as T));
  return el('span', 'names', list, picture('down', 18));
}

/** Gives a field its use: what happens with a number that can be. */
export type Wire = (input: HTMLInputElement, accept: (value: number) => void) => HTMLInputElement;

/** A number with less and more. Both write into the field, as the person would. */
export function stepper(
  input: HTMLInputElement,
  [less, more]: readonly [string, string],
  options: { least?: number; suffix?: string; before?: Child; unit?: Child } = {},
) {
  const { least = 0, suffix = '', before, unit } = options;
  const by = (step: 1 | -1) => () => {
    const now = input.validity.valid ? input.valueAsNumber : Number(input.min);
    const next = nudge(now, step, least);
    input.value = String(Math.min(Number(input.max), Math.max(Number(input.min), next)));
    input.dispatchEvent(new Event('input'));
  };
  const change = (button: HTMLElement) => {
    // The hand stays at the number, so that Enter says that this is all.
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
      input.focus();
    });
    return button;
  };
  return el(
    'div',
    'stepper',
    change(tool('less' + suffix, less, picture('minus'), by(-1))),
    el('span', 'amount', before, input, unit),
    change(tool('more' + suffix, more, picture('plus'), by(1))),
  );
}

/** A picture in a circle, at the start of a row. */
export const pic = (art: Node) => el('span', 'pic', art);
/** One thing after another in a list. */
export const item = (art: Node, title: Child, ...rest: Child[]) =>
  el('div', 'item', pic(art), el('span', 'name', title), ...rest);
/** A row that leads somewhere, or does something, wherever it is pressed. */
export function door(id: string, art: Node, title: string, run: () => void, ...rest: Child[]) {
  const button = btn('', run, 'item');
  button.append(pic(art), el('span', 'name', title));
  // Without the spaces a reader would make one word of all.
  for (const part of rest) if (part) button.append(' ', part);
  return identify(id, button);
}
/** Something that is on or off. */
export function toggle(
  id: string,
  art: Node,
  title: string,
  on: boolean,
  run: (on: boolean) => void,
) {
  const button = btn('', () => run(!on), 'item toggle');
  button.append(pic(art), el('span', 'name', title), el('span', 'track'));
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(on));
  return identify(id, button);
}

/** Keys as they look on the keyboard. */
export function caps(locale: Locale, keys: string) {
  const all = namesOf(locale, keys).split(' + ');
  return el('span', 'caps', ...all.flatMap((key, i) => [i > 0 && ' ', el('kbd', '', key)]));
}

/** One of several things in an order. */
export function row(
  at: number,
  of: number,
  art: Node,
  title: string,
  detail: string,
  names: Record<'up' | 'down' | 'remove', string>,
  open: () => void,
  move: (to: number) => void,
  remove: () => void,
) {
  const number = String(at + 1);
  const main = btn('', open, 'open');
  main.append(el('span', 'name', title), detail && el('span', 'detail', detail));
  const act = (name: keyof typeof names, art: Node, run: () => void) => {
    const button = tool(`${name}-${number}`, names[name], art, run);
    // The next row comes to the same place, and the second half of a double click with it.
    button.dataset.once = '';
    return button;
  };
  const up = act('up', picture('up', 22), () => move(at - 1));
  const down = act('down', picture('down', 22), () => move(at + 1));
  up.disabled = at === 0;
  down.disabled = at === of - 1;
  return el(
    'div',
    'item entry',
    of > 1 && el('span', 'at', number),
    pic(art),
    identify('edit-' + number, main),
    el('span', 'tools', up, down, act('remove', picture('trash', 22), remove)),
  );
}
