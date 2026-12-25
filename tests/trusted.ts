// No script can create a trusted event, and jsdom follows that rule. Present
// chosen events as trusted to the listeners added after this import. Their
// dispatch, propagation and cancellation stay real.
const chosen = new WeakSet<Event>();
type Listener = (event: Event) => void;
type Add = (type: string, listener: unknown, options?: unknown) => void;

const present = (event: Event) =>
  new Proxy(event, {
    get(target, key) {
      if (key === 'isTrusted') return true;
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === 'function' ? (value as Listener).bind(target) : value;
    },
  });

for (const owner of [window, EventTarget.prototype]) {
  const add = Reflect.get(owner, 'addEventListener') as Add;
  Reflect.set(owner, 'addEventListener', function (this: unknown, ...args: Parameters<Add>) {
    const [type, listener, options] = args;
    // The session removes these two by reference, and no test trusts them.
    if (typeof listener !== 'function' || type === 'scroll' || type === 'resize')
      return add.apply(this, args);
    add.call(
      this,
      type,
      (event: Event) => (listener as Listener)(chosen.has(event) ? present(event) : event),
      options,
    );
  });
}

export function trusted<T extends Event>(event: T, node: EventTarget, at?: number): T {
  if (at !== undefined) Object.defineProperty(event, 'timeStamp', { value: at });
  chosen.add(event);
  node.dispatchEvent(event);
  return event;
}

export const mouse = (type: string, init: MouseEventInit = {}) =>
  new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    detail: type.startsWith('pointer') ? 0 : 1,
    clientX: 10,
    clientY: 15,
    ...init,
  });

// One physical press, in the order both browsers send it.
export function press(node: EventTarget, at: number, count = 1, init: MouseEventInit = {}) {
  const types = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];
  if (count === 2) types.push('dblclick');
  return types.map((type) =>
    trusted(
      mouse(type, { ...init, detail: type.startsWith('pointer') ? 0 : count }),
      node,
      type.endsWith('down') ? at : at + 50,
    ),
  );
}
