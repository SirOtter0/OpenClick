import { Fault, requireThat, uid } from '../core/model';
import type { TargetSpec, ElementSpec, Target, Point } from '../core/model';
import { checkSpec } from '../core/validate';

export interface Position {
  x: number;
  y: number;
}
export interface Hit extends Position {
  node: Element;
}

export function pointAt({ x, y }: Position): Point {
  const spec = {
    kind: 'point' as const,
    x: Math.round(x + window.scrollX),
    y: Math.round(y + window.scrollY),
  };
  checkSpec(spec);
  return spec;
}

const inputs = [
  'input, textarea, select, option, optgroup, fieldset, form, [form], label, [autocomplete], [data-private]',
  '[contenteditable]:not([contenteditable=false i])',
  ...[
    'textbox',
    'searchbox',
    'combobox',
    'listbox',
    'checkbox',
    'radio',
    'slider',
    'switch',
    'spinbutton',
    'option',
  ].map((role) => '[role~=' + role + ' i]'),
].join(', ');
export function sensitive(node: Element): boolean {
  return Boolean(node.closest(inputs) || (node instanceof HTMLElement && node.isContentEditable));
}

function visible(node: Element) {
  requireThat(node.isConnected && node.ownerDocument === document, 'missing');
  requireThat(
    !node.closest('iframe, frame, object, embed') &&
      !node.shadowRoot &&
      node.getRootNode() === document,
    'frame',
  );
  requireThat(!node.closest('input[type=password], input[type=file]'), 'sensitive');
  requireThat(
    !node.closest(
      '[inert], :disabled, [disabled], [aria-disabled=true], [hidden], [aria-hidden=true]',
    ),
    'blocked',
  );
  if (node.checkVisibility)
    requireThat(
      node.checkVisibility({
        checkOpacity: true,
        checkVisibilityCSS: true,
        opacityProperty: true,
        visibilityProperty: true,
      }),
      'hidden',
    );
  else {
    const css = getComputedStyle(node);
    requireThat(
      css.display !== 'none' && css.visibility !== 'hidden' && css.opacity !== '0',
      'hidden',
    );
  }
}

function structuralPath(node: Element): number[] {
  const path: number[] = [];
  for (let n = node; n !== document.documentElement;) {
    const parent = n.parentElement;
    requireThat(parent && path.length < 64, 'frame');
    const index = Array.prototype.indexOf.call(parent.children, n) as number;
    requireThat(index >= 0, 'missing');
    path.unshift(index);
    n = parent;
  }
  requireThat(path.length > 0, 'missing');
  return path;
}

function candidate(spec: ElementSpec): Element {
  let el: Element = document.documentElement;
  for (const index of spec.path) {
    const child = el.children.item(index);
    requireThat(child, 'missing');
    el = child;
  }
  requireThat(el.localName === spec.tag, 'missing');
  return el;
}

function position(node: Element, spec: ElementSpec): Position {
  const rect = node.getBoundingClientRect();
  requireThat(rect.width > 0 && rect.height > 0, 'hidden');
  return { x: rect.left + spec.u * rect.width, y: rect.top + spec.v * rect.height };
}

export class Resolver {
  private bindings = new Map<string, WeakRef<Element>>();
  private pointer: Position | undefined;
  constructor(
    private readonly owns: (node: Element) => boolean = () => false,
    private readonly flip: () => void = () => {},
  ) {}

  get hasPointer() {
    return this.pointer !== undefined;
  }
  move(point: Position) {
    this.pointer = point;
  }
  clearPointer() {
    this.pointer = undefined;
  }

  hit(point: Position): Hit {
    const { x, y } = point;
    requireThat(x >= 0 && y >= 0 && x < window.innerWidth && y < window.innerHeight, 'hidden');
    let node = document.elementFromPoint(x, y);
    if (node && this.owns(node)) {
      // Our controls are no reason to stop. Try them at the other edge.
      this.flip();
      node = document.elementFromPoint(x, y);
      if (node && this.owns(node)) this.flip();
    }
    requireThat(node && !this.owns(node), 'blocked');
    visible(node);
    return { node, x, y };
  }

  identify({ node, x, y }: Hit): ElementSpec {
    visible(node);
    const rect = node.getBoundingClientRect();
    requireThat(rect.width > 0 && rect.height > 0, 'hidden');
    const relative = (v: number) => Math.min(0.9999, Math.max(0, v));
    const spec: ElementSpec = {
      kind: 'element',
      ref: uid(),
      path: structuralPath(node),
      tag: node.localName,
      u: relative((x - rect.left) / rect.width),
      v: relative((y - rect.top) / rect.height),
    };
    checkSpec(spec);
    this.bind(spec.ref, node);
    return spec;
  }

  private bind(ref: string, node: Element) {
    if (this.bindings.size >= 1024) {
      const oldest = this.bindings.keys().next().value;
      if (oldest) this.bindings.delete(oldest);
    }
    this.bindings.set(ref, new WeakRef(node));
  }
  forget(spec: TargetSpec) {
    if (spec.kind === 'element') this.bindings.delete(spec.ref);
  }

  // A saved address can suggest a node in a new document. It cannot authorize
  // a click. A trusted review action binds the exact nodes shown to the user.
  review(targets: Target[]): { hits: Hit[]; accept: () => void } | null {
    const proposed = new Map<string, { spec: ElementSpec; node: Element }>();
    const entries: { node: Element; spec: ElementSpec }[] = [];
    for (const { spec } of targets) {
      if (spec.kind !== 'element' || this.bindings.has(spec.ref)) continue;
      const node = candidate(spec);
      requireThat(!proposed.has(spec.ref) || proposed.get(spec.ref)?.node === node, 'invalid');
      proposed.set(spec.ref, { spec, node });
      entries.push({ spec, node });
    }
    if (!proposed.size) return null;
    const current = () => entries.map(({ node, spec }) => this.onNode(spec, node));
    current();
    return {
      get hits() {
        return current();
      },
      accept: () => {
        for (const { spec, node } of proposed.values()) {
          requireThat(candidate(spec) === node, 'missing');
          this.onNode(spec, node);
        }
        for (const { spec, node } of proposed.values()) this.bind(spec.ref, node);
      },
    };
  }

  private onNode(spec: ElementSpec, node: Element): Hit {
    requireThat(node.isConnected && node.localName === spec.tag, 'missing');
    const hit = this.hit(position(node, spec));
    requireThat(hit.node === node, 'blocked');
    return hit;
  }

  resolve(spec: TargetSpec): Hit {
    switch (spec.kind) {
      case 'cursor':
        if (!this.pointer) throw new Fault('missing');
        return this.hit(this.pointer);
      case 'point':
        return this.hit({ x: spec.x - window.scrollX, y: spec.y - window.scrollY });
      case 'element': {
        const entry = this.bindings.get(spec.ref);
        requireThat(entry, 'confirm');
        const node = entry.deref();
        requireThat(node, 'missing');
        return this.onNode(spec, node);
      }
    }
  }
}
