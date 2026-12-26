// What the screens are made of: sentences whose underlined words can be changed, two kinds of
// buttons, and rows.
import { btn, el, icon, identify, label, tool } from '../../../src/ui/dom';
import type { Child, Icon } from '../../../src/ui/dom';
import type { Phrase } from './words';

/** A screen: what it shows, and the one or two buttons that stay below it. */
export interface Page {
  body: Child[];
  buttons?: [big: HTMLElement, quiet?: HTMLElement | false];
}

const living = new WeakMap<Element, () => void>();
/** Something that follows the values while the person types. */
export function alive<T extends HTMLElement>(node: T, update: () => void): T {
  update();
  living.set(node, update);
  node.dataset.live = '';
  return node;
}
export function refresh(root: ParentNode) {
  for (const node of root.querySelectorAll('[data-live]')) living.get(node)?.();
}
/** An open list and a reader notice every change, even one that changes nothing. */
export function tell(node: Element, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

/** What cannot be changed now looks like the rest of the sentence. */
export function lock<T extends HTMLElement>(node: T, locked = true): T {
  const all = 'button, input, select';
  if (locked)
    for (const control of node.querySelectorAll<HTMLButtonElement>(all)) control.disabled = true;
  return node;
}

/** A text with something else than words in its holes. */
export function phrase(text: string, holes: Readonly<Record<string, Child>>): Child[] {
  return text.split(/(\{\w+\})/).map((part) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    return name === undefined ? part : holes[name];
  });
}

/** Words that are underlined, because they can be changed. */
export const words = (text: string) => el('span', 'words', text);
/** A place in the sentence that is still empty. */
export function hole(run: () => void) {
  const blank = el('span', 'hole');
  // The big button does the same for the keyboard and for a reader.
  blank.addEventListener('click', run);
  return blank;
}
/** A whole line that leads somewhere, with the underlined words in its hole. */
export function link(id: string, text: string, name: string, run: () => void) {
  const button = btn('', run, 'link');
  for (const part of phrase(text, { target: words(name) })) if (part) button.append(part);
  button.title = button.textContent;
  return identify(id, button);
}

/** Words that open a list. They may have a number with a field of its own. */
export function choice<T extends string>({
  id,
  title,
  value,
  options,
  say,
  run,
  lead = '',
  field,
}: {
  id: string;
  /** What a screen reader calls it. */
  title: string;
  value: T;
  options: readonly T[];
  say: (option: T) => Phrase | string;
  run: (option: T) => void;
  /** What comes before, without a line below it. */
  lead?: string;
  field?: HTMLInputElement | undefined;
}) {
  const list = identify(id, label(el('select'), title));
  const items = options.map((option) => {
    const item = el('option');
    item.value = option;
    item.selected = option === value;
    return item;
  });
  list.append(...items);
  list.addEventListener('change', () => run(list.value as T));
  const before = words('');
  const after = words('');
  const last = el('span', 'last');
  const mark = icon('down', 13);
  let shown: string | undefined;
  // A reader gets all of this from the list itself.
  for (const node of [before, after]) node.setAttribute('aria-hidden', 'true');
  const update = () => {
    const texts = options.map((option) => {
      const text = say(option);
      return typeof text === 'string' ? { open: text, full: text } : text;
    });
    for (const [i, item] of items.entries()) tell(item, texts[i]?.full ?? '');
    const [start = '', end = ''] = (texts[options.indexOf(value)]?.open ?? '').split('{n}');
    const text = field ? end : start;
    if (field) tell(before, start);
    if (text === shown) return;
    shown = text;
    // The mark never stands alone in a line.
    const cut = text.lastIndexOf(' ') + 1;
    last.replaceChildren(text.slice(cut), mark);
    after.replaceChildren(text.slice(0, cut), last);
  };
  return alive(el('span', 'choice', lead, before, field && fitted(field), after, list), update);
}

/** Gives a field its use: what happens with a number that can be. */
export type Wire = (input: HTMLInputElement, accept: (value: number) => void) => HTMLInputElement;

/** A field is as wide as the number in it. The same number lies below it, and nobody sees it. */
function fitted(input: HTMLInputElement) {
  const node = words('');
  node.classList.add('amount');
  node.append(input);
  const fit = () => {
    if (!input.validity.badInput) node.dataset.text = input.value || '0';
  };
  input.addEventListener('input', () => {
    // The browser does not tell what it has while that is no number.
    if (input.validity.badInput) node.dataset.text += '0';
    fit();
  });
  return alive(node, fit);
}
/** A number among words that cannot be changed. They lead to it, because it can be tiny. */
export function measured(field: HTMLInputElement, say: () => string) {
  const before = el('span');
  const after = el('span');
  return alive(el('label', '', before, fitted(field), after), () => {
    const [start = '', end = ''] = say().split('{n}');
    tell(before, start);
    tell(after, end);
  });
}

/** The one thing to do now, and the other one. */
export const big = (id: string, title: string, run: () => void) =>
  identify(id, btn(title, run, 'big'));
export const quiet = (id: string, title: string, run: () => void) =>
  identify(id, btn(title, run, 'quiet'));

/** One line of a sentence. */
export const line = (...parts: Child[]) => el('p', '', ...parts);

/** A line of a list that leads to another screen. */
export function door(id: string, title: string, run: () => void, detail = '') {
  const button = btn(title, run, 'door');
  button.append(el('span', 'detail', detail), icon('next', 13));
  return identify(id, button);
}

/** One of several things in an order. */
export function row(
  at: number,
  of: number,
  title: string,
  detail: string,
  tools: Record<'up' | 'down' | 'remove', string>,
  open: () => void,
  move: (to: number) => void,
  remove: () => void,
) {
  const number = String(at + 1);
  const main = btn('', open, 'open');
  main.append(el('span', 'name', title), el('span', 'detail', detail));
  const act = (name: keyof typeof tools, symbol: Icon, run: () => void) =>
    identify(`${name}-${number}`, tool(tools[name], run, symbol));
  const up = act('up', 'up', () => move(at - 1));
  const down = act('down', 'down', () => move(at + 1));
  up.disabled = at === 0;
  down.disabled = at === of - 1;
  return el(
    'div',
    'row',
    el('span', 'at', number),
    identify('edit-' + number, main),
    el('span', 'tools', up, down, act('remove', 'trash', remove)),
  );
}
