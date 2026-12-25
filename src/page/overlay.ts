import type { Position } from './targets';

interface Button {
  label: string;
  run: () => void;
  kind?: 'stop' | 'main';
}

const css = `
  :host{color-scheme:light}
  *{box-sizing:border-box;font:600 13px/1.35 system-ui,sans-serif;letter-spacing:normal}
  section{pointer-events:auto;background:#111b36;color:#fff;box-shadow:0 6px 26px #0e143447,0 0 0 1px #ffffff3d;
    border-radius:15px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;padding:7px;max-width:calc(100vw - 24px)}
  strong{padding:0 3px 0 7px;font-size:14px;display:flex;align-items:center;gap:6px}
  strong:before{content:'';border:3px solid #6c9dff;border-right-color:transparent;width:10px;height:10px;border-radius:50%;transform:rotate(35deg)}
  .rec strong:before{background:#ff6074;border-color:#ffd0d6;width:8px;height:8px}
  span{font-weight:500;color:#e3eafe;padding:0 5px}
  button{border:0;border-radius:9px;min-height:32px;padding:4px 11px;background:#303e60;color:#fff;cursor:pointer}
  button:disabled{opacity:.55;cursor:default}
  button:hover:not(:disabled){filter:brightness(1.2)}
  button:focus-visible{outline:3px solid #a9d2ff;outline-offset:1px}
  .main{background:#2456db}
  .stop{background:#bd2747}
  i{position:fixed;pointer-events:none;transform:translate(-50%,-50%);display:grid;place-items:center;
    width:24px;height:24px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 2px #1955ec,0 1px 9px #0c173c77;
    background:#1648cbe8;color:white;font:700 11px/1 system-ui,sans-serif;}
  i:empty{background:#3167ff33;width:20px;height:20px}
  i:empty:after{content:'';width:5px;height:5px;background:#fff;border-radius:50%;box-shadow:0 0 0 1px #1648cb}
  .box{pointer-events:none;position:fixed;border-radius:4px;box-shadow:inset 0 0 0 2px #1a5bfc,0 0 0 1px #fff;background:#2666ff19;}
  @media (forced-colors:active){section,button{border:1px solid}.box{outline:2px solid Highlight}}
`;
function button({ label, run, kind }: Button) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.className = kind ?? '';
  b.addEventListener('click', (e) => {
    if (e.isTrusted) {
      e.stopPropagation();
      run();
    }
  });
  // Pause and Resume share a place. A held key must not switch between them.
  b.addEventListener('keydown', (e) => {
    if (e.repeat && e.key === 'Enter') e.preventDefault();
  });
  return b;
}

const isModal = (node: unknown) => node instanceof HTMLDialogElement && node.matches(':modal');

export class Overlay {
  private host: HTMLElement | undefined;
  private root: ShadowRoot | undefined;
  private bar: HTMLElement | undefined;
  private layer: HTMLElement | undefined;
  private text: HTMLElement | undefined;
  private controls: { node: HTMLButtonElement; run: () => void }[] = [];
  private top = false;
  private frame: number | undefined;
  private layout: (() => void) | undefined;
  private observer: MutationObserver | undefined;
  private expiry: Animation | undefined;
  private appliedStyle = '';

  constructor(private readonly lost: () => void) {}
  owns = (node: Element) => node === this.host;
  get connected() {
    return Boolean(this.host?.isConnected && this.bar?.isConnected);
  }

  // Firefox can destroy a content world on uninstall without a final JS
  // callback. The browser hides the entire layer unless a live session renews it.
  renew() {
    if (this.expiry) this.expiry.currentTime = 0;
  }
  get expired() {
    return this.expiry?.playState === 'finished';
  }
  private mount() {
    if (this.host?.isConnected) return;
    const host = document.createElement('div');
    this.host = host;
    const rules = {
      all: 'initial',
      position: 'fixed',
      display: 'block',
      left: '0',
      transform: 'none',
      'z-index': '2147483647',
      'pointer-events': 'none',
      width: '100%',
      height: 'auto',
      visibility: 'visible',
      opacity: '1',
      direction: 'ltr',
    };
    for (const [key, value] of Object.entries(rules))
      host.style.setProperty(key, value, 'important');
    this.position();
    host.setAttribute('popover', 'manual');
    const root = host.attachShadow({ mode: 'closed' });
    this.root = root;
    const style = document.createElement('style');
    style.textContent = css;
    this.layer = document.createElement('div');
    this.bar = document.createElement('section');
    this.bar.style.margin = 'auto';
    this.bar.style.width = 'max-content';
    const wrapper = document.createElement('div');
    wrapper.append(this.layer, this.bar);
    root.append(style, wrapper);
    document.documentElement.append(host);
    this.layerStep('showPopover');
    this.expiry = wrapper.animate?.([{ visibility: 'visible' }, { visibility: 'hidden' }], {
      delay: 2800,
      duration: 1,
      fill: 'forwards',
    });
    this.observer = new MutationObserver((records) => {
      if (
        !host.isConnected ||
        host.parentNode !== document.documentElement ||
        host.hidden ||
        host.inert ||
        host.getAttribute('popover') !== 'manual' ||
        host.style.cssText !== this.appliedStyle
      ) {
        this.clear();
        this.lost();
      } else if (records.some(({ target }) => target instanceof HTMLDialogElement)) this.raise();
    });
    this.observer.observe(document.documentElement, { childList: true });
    this.observer.observe(host, { attributes: true });
    this.observer.observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['open'],
    });
  }
  // Only the top layer is drawn over a page element in full screen, and the
  // latest arrival wins. The page can refuse either step. The fixed position
  // is still enough outside full screen.
  private layerStep(step: 'showPopover' | 'hidePopover') {
    try {
      this.host?.[step]?.();
    } catch {
      return;
    }
  }
  raise() {
    this.layerStep('hidePopover');
    this.layerStep('showPopover');
  }
  flip = () => {
    this.top = !this.top;
    this.position();
  };
  private position() {
    this.host?.style.setProperty('top', this.top ? '14px' : 'auto', 'important');
    this.host?.style.setProperty('bottom', this.top ? 'auto' : '14px', 'important');
    this.appliedStyle = this.host?.style.cssText ?? '';
  }
  show(label: string, buttons: Button[], moveLabel: string, recording = false) {
    this.mount();
    if (!this.bar) return;
    this.bar.style.display = 'flex';
    this.bar.className = recording ? 'rec' : '';
    const brand = document.createElement('strong');
    brand.textContent = 'OpenClick';
    this.text = document.createElement('span');
    this.text.setAttribute('role', 'status');
    this.text.textContent = label;
    this.controls = [...buttons, { label: '↕', run: this.flip }].map((item) => ({
      node: button(item),
      run: item.run,
    }));
    const nodes = this.controls.map(({ node }) => node);
    nodes.at(-1)?.setAttribute('aria-label', moveLabel);
    nodes.at(-1)?.setAttribute('title', moveLabel);
    const focused = this.root?.activeElement;
    const place = focused ? Array.from(this.bar.children).indexOf(focused) : -1;
    this.bar.replaceChildren(brand, this.text, ...nodes);
    const next = this.bar.children[place];
    if (next instanceof HTMLElement) next.focus({ preventScroll: true });
    if (recording) this.enableSave(false);
  }
  // A modal dialog of the page makes everything outside it inert. The browser
  // then reports a press on these controls as one on that dialog.
  inertPress(e: MouseEvent): (() => void) | undefined {
    const within = (node: Element | undefined) => {
      if (!node) return false;
      const { left, right, top, bottom } = node.getBoundingClientRect();
      return e.clientX >= left && e.clientX < right && e.clientY >= top && e.clientY < bottom;
    };
    if (!within(this.bar)) return undefined;
    const path = e.composedPath();
    // A popover that the page has opened since then is drawn above them.
    if (path.some((node) => node instanceof Element && node.hasAttribute('popover')))
      return undefined;
    if (![...path, ...document.querySelectorAll('dialog[open]')].some(isModal)) return undefined;
    const control = this.controls.find(({ node }) => !node.disabled && within(node));
    return control?.run ?? (() => {});
  }
  enableSave(ready: boolean) {
    const save = this.bar?.querySelector<HTMLButtonElement>('.main');
    if (save) save.disabled = !ready;
  }
  label(text: string) {
    if (this.text && this.text.textContent !== text) this.text.textContent = text;
  }
  hideBar() {
    if (this.bar) {
      this.bar.replaceChildren();
      this.bar.style.display = 'none';
    }
    this.text = undefined;
  }
  mark(points: Position[], box?: DOMRect) {
    this.mount();
    if (!this.layer) return;
    const dots = points.map(({ x, y }, i) => {
      const dot = document.createElement('i');
      if (points.length > 1) dot.textContent = String(i + 1);
      dot.style.left = x + 'px';
      dot.style.top = y + 'px';
      return dot;
    });
    this.layer.replaceChildren(...dots);
    if (box) {
      const shape = document.createElement('div');
      shape.className = 'box';
      Object.assign(shape.style, {
        left: box.left + 'px',
        top: box.top + 'px',
        width: box.width + 'px',
        height: box.height + 'px',
      });
      this.layer.prepend(shape);
    }
  }

  private redraw = () => {
    if (this.frame !== undefined) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = undefined;
      this.layout?.();
    });
  };
  follow(layout: () => void) {
    this.layout = layout;
    window.addEventListener('scroll', this.redraw, true);
    window.addEventListener('resize', this.redraw);
    this.redraw();
  }
  clear() {
    this.expiry?.cancel();
    this.expiry = undefined;
    this.observer?.disconnect();
    this.observer = undefined;
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.layout = undefined;
    window.removeEventListener('scroll', this.redraw, true);
    window.removeEventListener('resize', this.redraw);
    this.host?.remove();
    this.host = this.root = this.bar = this.text = this.layer = undefined;
    this.controls = [];
  }
}
