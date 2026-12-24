const paths = {
  mouse: 'M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0z M12 3v6 M6 10h12',
  click: 'M5 5l2 2M11 2v3M2 11h3M10 10l10 4-4.1 1.7L14 20zM16 16l5 5',
  sequence: 'M4 5h4v4H4z M16 15h4v4h-4z M12 7h3a4 4 0 0 1 0 8H9a2 2 0 0 0-2 2v2',
  macro: 'M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0M9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
  settings:
    'M9.5 3l.6-1h4l.7 2 2 .9 2.2-.5 2 3.5-1.6 1.7.2 2.6 1.5 1.8-2 3.5-2.2-.5-2 1-.7 2.5h-4L9.3 18l-2-1-2.3.5-2-3.5 1.5-1.8v-2.5L3 8l2-3.6 2.2.5 2-1zM9 11a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
  profiles: 'M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  next: 'M9 6l6 6-6 6',
  back: 'M20 12H4m7-7-7 7 7 7',
  repeat: 'M3 11V9a3 3 0 0 1 3-3h14m-3-3 3 3-3 3 M21 13v2a3 3 0 0 1-3 3H4m3-3-3 3 3 3',
  aim: 'M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0M12 2v5M12 17v5M2 12h5M17 12h5M11 12h2',
  cursor: 'M4 3l16.5 7-7 2.5L11 20z M14 13l6 6',
  list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
  play: 'M6 4.5q0-2 2-.8L20 11q1.5 1 0 2L8 20.3q-2 1.2-2-.8z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  stop: 'M5 7q0-2 2-2h10q2 0 2 2v10q0 2-2 2H7q-2 0-2-2z',
  reset: 'M4 5v6h6M4 11a8 8 0 1 1 2 7',
  stats: 'M4 19V9M12 19V4M20 19v-7',
  clock: 'M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0M12 7v5l3 2',
  close: 'M6 6l12 12M6 18 18 6',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 14h12l1-14 M10 10v6m4-6v6',
  edit: 'M4 16L16.5 3.5a1.5 1.5 0 0 1 2 0l2 2a1.5 1.5 0 0 1 0 2L8 20l-5 1zM14 6l4 4',
  copy: 'M9 8h11v13H9z M5 16H3V3h11v2',
  tabs: 'M3 16V5q0-2 2-2h10q2 0 2 2v1 M8 9h12q1 0 1 1v10q0 1-1 1H8q-1 0-1-1V10q0-1 1-1z M7 13h14',
  check: 'M4 12l5 5L20 6',
  import: 'M12 16V3M7 11l5 5 5-5M4 16v4h16v-4',
  export: 'M12 16V3M7 8l5-5 5 5M4 16v4h16v-4',
  keys: 'M2 5h20v14H2zM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
  help: 'M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2M12 17h.01',
  alert: 'M12 8v5M12 16h.01M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0',
  speed: 'M3 17a10 10 0 1 1 18 0M12 14l5-5M7 17h10',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
};
export type Icon = keyof typeof paths;
export function icon(name: Icon, size = 18) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  const filled = ['play', 'stop', 'pause'].includes(name);
  svg.setAttribute('fill', filled ? 'currentColor' : 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', filled ? '1' : name === 'more' ? '4' : '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}

export type Child = Node | string | undefined | false | null;
export function el<T extends keyof HTMLElementTagNameMap>(
  tag: T,
  cls = '',
  ...children: Child[]
): HTMLElementTagNameMap[T] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  for (const item of children)
    if (item !== undefined && item !== null && item !== false) node.append(item);
  return node;
}
export function identify<T extends HTMLElement>(id: string, node: T): T {
  node.id = id;
  return node;
}
export function label<T extends HTMLElement>(node: T, description: string): T {
  node.setAttribute('aria-label', description);
  return node;
}
export function btn(title: string, run: () => void, cls = '', symbol?: Icon, small = false) {
  const button = el('button', cls, symbol && icon(symbol), !small && title);
  button.type = 'button';
  if (small) {
    label(button, title);
    button.title = title;
  }
  button.addEventListener('click', run);
  return button;
}
export function tool(title: string, run: () => void, symbol: Icon, cls = '') {
  return btn(title, run, 'tool ' + cls, symbol, true);
}
export function formField(text: string, control: HTMLElement) {
  return el('label', 'field', el('span', 'caption', text), control);
}
export function select<T extends string>(
  id: string,
  title: string,
  value: T,
  pairs: readonly (readonly [T, string])[],
  onSelect: (v: T) => void,
  symbol?: Icon,
) {
  const sel = identify(id, label(el('select'), title));
  for (const [v, text] of pairs) {
    const option = el('option', '', text);
    option.value = v;
    option.selected = v === value;
    sel.append(option);
  }
  sel.addEventListener('change', () => onSelect(sel.value as T));
  return el(
    'div',
    symbol ? 'select with-icon' : 'select',
    symbol && icon(symbol),
    sel,
    icon('down', 15),
  );
}
export function numeric(
  id: string,
  title: string,
  value: number,
  min: number,
  max: number,
  step = '1',
) {
  const input = identify(id, label(el('input'), title));
  input.type = 'number';
  input.min = String(min);
  input.max = String(max);
  input.step = step;
  input.required = true;
  input.inputMode = step === '1' ? 'numeric' : 'decimal';
  input.value = String(value);
  input.addEventListener('focus', () => input.select());
  return input;
}
export function textInput(title: string, value: string) {
  const input = label(el('input'), title);
  input.type = 'text';
  input.value = value;
  input.required = true;
  input.maxLength = 60;
  input.autocomplete = 'off';
  return input;
}
export function group(...elements: Child[]) {
  return el('div', 'row', ...elements);
}
export function grid(...elements: Child[]) {
  return el('div', 'grid', ...elements);
}
export function hint(message: string) {
  return el('p', 'hint', message);
}
export function nav(title: string, run: () => void, symbol: Icon, detail?: string) {
  const button = btn(title, run, 'nav', symbol);
  button.append(el('span', 'tail', detail), icon('next', 16));
  return button;
}
export function segmented<T extends string>(
  title: string,
  active: T,
  options: readonly (readonly [T, string, Icon?])[],
  onSelect: (value: T) => void,
) {
  const row = label(el('div', 'segmented'), title);
  row.setAttribute('role', 'group');
  for (const [id, name, symbol] of options) {
    const b = btn(name, () => onSelect(id), '', symbol);
    b.setAttribute('aria-pressed', String(id === active));
    b.dataset.option = id;
    row.append(b);
  }
  return row;
}
export function saveFile(name: string, json: string) {
  const link = el('a');
  link.download = name;
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
export function displayTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60]
    .slice(total >= 3600 ? 0 : 1)
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}
export function rounded(value: number): number {
  return Number(value.toPrecision(6));
}
