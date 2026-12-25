// @vitest-environment jsdom
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { newTarget } from '../src/core/model';
import { pointAt, Resolver, sensitive } from '../src/page/targets';
import { dispatchClick } from '../src/page/dispatch';

// Vitest shadows JSDOM’s actual Window with a proxy. Restore its native getter for UIEvent.
Reflect.deleteProperty(document, 'defaultView');
let node: HTMLButtonElement;
let page: Resolver;
const at = vi.fn<(x: number, y: number) => Element | null>();
const rectangle = (left = 10, top = 20) => new DOMRect(left, top, 100, 60);
const coords = { x: 30, y: 50 };
beforeEach(() => {
  page = new Resolver();
  document.body.replaceChildren();
  node = document.createElement('button');
  document.body.append(node);
  node.getBoundingClientRect = () => rectangle();
  at.mockReset().mockReturnValue(node);
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: at });
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
});

describe('precise target selection', () => {
  it('tracks document coordinates through scroll and ignores points outside the viewport', () => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 200 });
    const point = pointAt(coords);
    expect(point.y).toBe(250);
    expect(page.resolve(point)).toEqual({ ...coords, node });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 301 });
    expect(() => page.resolve(point)).toThrow('hidden');
    expect(at).toHaveBeenCalledTimes(1);
  });
  it('requires a known cursor location and refuses its own UI', () => {
    const cursor = { kind: 'cursor' as const };
    expect(() => page.resolve(cursor)).toThrow('missing');
    page.move(coords);
    expect(page.hasPointer).toBe(true);
    expect(page.resolve(cursor).node).toBe(node);
    page.clearPointer();
    expect(page.hasPointer).toBe(false);
    expect(() => new Resolver(() => true).hit(coords)).toThrow('blocked');
  });
  it('moves its own UI once and puts it back if that did not help', () => {
    const own = document.createElement('div');
    const flip = vi.fn<() => void>();
    const resolver = new Resolver((element) => element === own, flip);
    at.mockReturnValueOnce(own);
    expect(resolver.hit(coords).node).toBe(node);
    expect(flip).toHaveBeenCalledTimes(1);
    at.mockReturnValue(own);
    expect(() => resolver.hit(coords)).toThrow('blocked');
    expect(flip).toHaveBeenCalledTimes(3);
  });
  it('follows layout, refuses occlusion and refuses silent replacements at the same address', () => {
    const spec = page.identify({ ...coords, node });
    node.getBoundingClientRect = () => rectangle(100, 50);
    expect(page.resolve(spec)).toEqual({ node, x: 120, y: 80 });
    at.mockReturnValue(document.body);
    expect(() => page.resolve(spec)).toThrow('blocked');
    const clone = node.cloneNode() as Element;
    node.replaceWith(clone);
    at.mockReturnValue(clone);
    expect(() => page.resolve(spec)).toThrow('missing');
    expect(page.review([newTarget(spec)])).toBeNull();
  });
  it('requires confirmation in a new document and verifies the reviewed identity a second time', () => {
    const spec = page.identify({ ...coords, node });
    const next = new Resolver();
    const review = next.review([newTarget(spec)]);
    expect(review?.hits[0]).toEqual({ node, ...coords });
    node.getBoundingClientRect = () => rectangle(100, 50);
    expect(review?.hits[0]).toEqual({ node, x: 120, y: 80 });
    expect(() => next.resolve(spec)).toThrow('confirm');
    review?.accept();
    expect(next.resolve(spec).node).toBe(node);
    next.forget(spec);
    const retry = next.review([newTarget(spec)]);
    node.replaceWith(node.cloneNode());
    expect(() => retry?.accept()).toThrow('missing');
    expect(() => next.resolve(spec)).toThrow('confirm');
  });
  it('does not store text, CSS, IDs, field values or URLs', () => {
    node.textContent = 'SECRET';
    node.id = 'SECRET';
    node.value = 'SECRET';
    expect(JSON.stringify(page.identify({ ...coords, node }))).not.toContain('SECRET');
  });
  it('refuses disabled, hidden, protected, embedded and unsupported content', () => {
    node.disabled = true;
    expect(() => page.hit(coords)).toThrow('blocked');
    node.disabled = false;
    const input = document.createElement('input');
    input.type = 'password';
    document.body.append(input);
    at.mockReturnValue(input);
    expect(() => page.hit(coords)).toThrow('sensitive');
    const frame = document.createElement('iframe');
    document.body.append(frame);
    at.mockReturnValue(frame);
    expect(() => page.hit(coords)).toThrow('frame');
    at.mockReturnValue(null);
    expect(() => page.hit(coords)).toThrow('blocked');
  });
  // Icon libraries hide the drawing inside a button from screen readers only.
  it('accepts an icon that everyone else can see', () => {
    const icon = document.createElement('i');
    icon.setAttribute('aria-hidden', 'true');
    icon.getBoundingClientRect = () => rectangle();
    node.append(icon);
    at.mockReturnValue(icon);
    expect(page.hit(coords).node).toBe(icon);
    expect(page.resolve(page.identify({ ...coords, node: icon })).node).toBe(icon);
    node.disabled = true;
    expect(() => page.hit(coords)).toThrow('blocked');
  });
  // Switches and games put a transparent control over what they draw.
  it('clicks a transparent control at a point, but does not select it', () => {
    const spec = page.identify({ ...coords, node });
    for (const style of ['opacity: 0', 'visibility: hidden', 'display: none']) {
      node.setAttribute('style', style);
      expect(page.resolve(pointAt(coords)).node).toBe(node);
      expect(() => page.identify({ ...coords, node })).toThrow('hidden');
      expect(() => page.resolve(spec)).toThrow('hidden');
    }
    node.removeAttribute('style');
    expect(page.resolve(spec).node).toBe(node);
  });
  it('finds an element in a deep page, whatever its name', () => {
    const names = ['my_app-button', 'o:p', 'x-' + 'long-'.repeat(15) + 'name'];
    const texts = document.createElementNS('http://www.w3.org/2000/svg', 'textPath');
    for (const element of [...names.map((name) => document.createElement(name)), texts]) {
      let parent = document.body;
      for (let i = 0; i < 100; i++) parent = parent.appendChild(document.createElement('div'));
      parent.append(element);
      element.getBoundingClientRect = () => rectangle();
      at.mockReturnValue(element);
      const spec = page.identify({ ...coords, node: element });
      expect(page.resolve(spec).node).toBe(element);
      expect(new Resolver().review([newTarget(spec)])?.hits[0]?.node).toBe(element);
    }
  });
  it('excludes detached form controls and custom widgets from recording', () => {
    node.setAttribute('form', 'outside');
    expect(sensitive(node)).toBe(true);
    node.removeAttribute('form');
    for (const role of [
      'checkbox',
      'slider',
      'SPINBUTTON',
      'radio',
      'option',
      'switch',
      'combobox',
      'textbox',
    ]) {
      node.setAttribute('role', role);
      expect(sensitive(node)).toBe(true);
    }
    node.setAttribute('role', 'button');
    expect(sensitive(node)).toBe(false);
  });
  it('detects sensitive ancestors including editable content', () => {
    expect(sensitive(node)).toBe(false);
    const form = document.createElement('form');
    form.append(node);
    document.body.append(form);
    expect(sensitive(node)).toBe(true);
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    editor.append(node);
    document.body.append(editor);
    expect(sensitive(node)).toBe(true);
  });
});

describe('components', () => {
  // jsdom has no layout. A root says what lies at the point, topmost first. The
  // browser names the component itself where only its text or its box is hit.
  function component(parent: Node, shows: (host: Element, root: ShadowRoot) => Element[]) {
    const host = document.createElement('x-button');
    host.getBoundingClientRect = () => rectangle();
    const root = host.attachShadow({ mode: 'open' });
    root.append(document.createElement('button'));
    Object.defineProperty(root, 'elementsFromPoint', { value: () => shows(host, root) });
    parent.appendChild(host);
    return host;
  }
  const part = (host: Element) => {
    const button = host.shadowRoot?.querySelector('button');
    if (!button) throw Error('no part');
    return button;
  };
  const simple = () => component(document.body, (host) => [part(host), host, document.body]);

  it('clicks what a component shows at the point, not the component', () => {
    const host = simple();
    at.mockReturnValue(host);
    expect(page.hit(coords)).toEqual({ ...coords, node: part(host) });
    expect(page.resolve(pointAt(coords)).node).toBe(part(host));
  });
  it('goes below the text in a slot and into nested components', () => {
    const outer = component(document.body, (host, root) => [
      host,
      root.querySelector('x-button') ?? host,
      document.body,
    ]);
    const inner = component(outer.shadowRoot ?? outer, (host) => [part(host), host]);
    at.mockReturnValue(outer);
    expect(page.hit(coords).node).toBe(part(inner));
  });
  it('takes a component as a whole if nothing in it is at the point', () => {
    const host = component(document.body, () => [document.body]);
    at.mockReturnValue(host);
    expect(page.hit(coords).node).toBe(host);
  });
  it('refuses a part of a disabled, protected or embedding component', () => {
    const host = simple();
    at.mockReturnValue(host);
    host.setAttribute('disabled', '');
    expect(() => page.hit(coords)).toThrow('blocked');
    host.removeAttribute('disabled');
    part(host).disabled = true;
    expect(() => page.hit(coords)).toThrow('blocked');
    const around = document.createElement('div');
    around.inert = true;
    around.setAttribute('inert', '');
    host.replaceWith(around);
    around.append(host);
    part(host).disabled = false;
    expect(() => page.hit(coords)).toThrow('blocked');
    for (const [tag, code] of [
      ['iframe', 'frame'],
      ['input', 'sensitive'],
    ] as const) {
      const inside = document.createElement(tag);
      inside.setAttribute('type', 'password');
      const other = component(document.body, () => [inside]);
      other.shadowRoot?.append(inside);
      at.mockReturnValue(other);
      expect(() => page.hit(coords)).toThrow(code);
    }
  });
  it('outlines what would be selected', () => {
    const host = simple();
    at.mockReturnValue(host);
    part(host).getBoundingClientRect = () => rectangle(50, 50);
    expect(page.outline(page.hit(coords))).toEqual(rectangle());
    part(host).style.opacity = '0';
    expect(() => page.outline(page.hit(coords))).toThrow('hidden');
  });
  it('remembers a part as a place in its component', () => {
    const host = simple();
    at.mockReturnValue(host);
    const spec = page.identify(page.hit(coords));
    expect(spec).toMatchObject({ tag: 'x-button', path: [1, 1], u: 0.2, v: 0.5 });
    expect(page.resolve(spec).node).toBe(part(host));
    // The component may draw itself again. It is still the one selected.
    part(host).replaceWith(document.createElement('button'));
    expect(page.resolve(spec).node).toBe(part(host));
    const review = new Resolver().review([newTarget(spec)]);
    expect(review?.hits[0]?.node).toBe(part(host));
    at.mockReturnValue(simple());
    expect(() => page.resolve(spec)).toThrow('blocked');
  });
});

describe('synthetic mouse families', () => {
  it.each([
    ['left', 0, 1, 'pointerdown mousedown pointerup mouseup click'],
    ['right', 2, 2, 'pointerdown mousedown pointerup mouseup contextmenu auxclick'],
    ['middle', 1, 4, 'pointerdown mousedown pointerup mouseup auxclick'],
    [
      'double',
      0,
      1,
      'pointerdown mousedown pointerup mouseup click pointerdown mousedown pointerup mouseup click dblclick',
    ],
  ] as const)('sends %s events in order', (button, index, mask, sequence) => {
    const received: MouseEvent[] = [];
    for (const name of new Set(sequence.split(' ')))
      node.addEventListener(name, (e) => {
        received.push(e as MouseEvent);
        e.preventDefault();
      });
    expect(dispatchClick({ ...coords, node }, button)).toBe(sequence.split(' ').length);
    expect(received.map((e) => e.type).join(' ')).toBe(sequence);
    for (const event of received) {
      expect(event.isTrusted).toBe(false);
      expect(event.button).toBe(index);
      expect(event.buttons).toBe(event.type.endsWith('down') ? mask : 0);
      expect(event.clientX).toBe(30);
    }
    if (button === 'double') expect(received.at(-1)?.detail).toBe(2);
  });
  it('honors inline cancellation without firing the rest of the gesture', () => {
    let active = true;
    node.addEventListener('mousedown', () => {
      active = false;
    });
    expect(dispatchClick({ ...coords, node }, 'double', () => active)).toBe(2);
  });
});
