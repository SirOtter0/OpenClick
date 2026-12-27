import { uid } from '../../../src/core/model';
import type { Button, Unit } from '../../../src/core/model';
import { detect } from '../../../src/i18n/page';
import { el, identify, label } from '../../../src/ui/dom';
import type { Child } from '../../../src/ui/dom';
import { faultOf, rust } from './bridge';
import type { Answer, Intent, Opening, Pulse, Question, Said, Which } from './bridge';
import { clicks, limited } from './clicks';
import { help } from './help';
import { namesOf } from './keys';
import {
  bare,
  complete,
  done,
  faceOf,
  lineOf,
  nameOf,
  newTarget,
  paced,
  quickest,
  rateOf,
  ready,
  stateOf,
  strictest,
  used,
} from './model';
import type { Fact, Library, Line, Place, Profile, Report, Target, Tried, Way } from './model';
import { leave } from './motion';
import { alive, big, caps, pictures, refresh, round, tell, tool } from './parts';
import type { Dock, Page, Wire } from './parts';
import { drawn, hare, mouse, picture } from './pictures';
import type { Picture } from './pictures';
import { profileChoice, profiles } from './profiles';
import { steps } from './sequence';
import { settings } from './settings';
import { details, result, resultButton } from './stats';
import { targetList, targetPage } from './targets';
import { say, some } from './words';
import type { Word } from './words';

type Screen =
  ('main' | 'targets' | 'target' | 'steps') | ('stats' | 'profiles' | 'settings' | 'help');
interface Box {
  title: string;
  body?: HTMLElement;
  /** The dialog closes afterwards, unless this says no. */
  submit?: () => void | false;
  action?: string;
  danger?: boolean;
  /** What it has counts at once, so there is nothing to cancel. */
  light?: boolean;
  /** Another button, after the one that submits. */
  more?: HTMLElement | false;
  /** However it is closed. */
  closed?: () => void;
  /** Cancel has the focus, because the keys were meant for something else. */
  careful?: boolean;
}
interface Notice {
  word: Word;
  values?: Record<string, string>;
  /** Where the person can do something about it. */
  go?: 'settings';
}
/** The second half of a double click comes this soon, and this near. */
const TWICE = { ms: 500, px: 24 };
/** Everything that a click changes the screen with. */
const PRESSED = 'button, .press';

export class App {
  facts: Fact[];
  /** The shortcuts that another program has. */
  taken: Which[];
  report: Report | null = null;
  readonly version: string;
  readonly t = (word: Word, values?: Record<string, string>) => say(this.locale, word, values);
  private readonly system: Opening['system'];
  private screen: Screen = 'main';
  /** The screens to go back to, and what had the focus there. */
  private readonly trail: { screen: Screen; place: string }[] = [];
  /** The target that has its own screen now. */
  private edited = '';
  /** What the file has. */
  private kept: Library;
  private unsaved = false;
  private saving: Promise<void> | null = null;
  /** How many changes could not be saved. */
  private losses = 0;
  private notice: Notice | null = null;
  private listening: Promise<unknown> = Promise.resolve();
  private tried: (Tried & { id: string }) | null = null;
  /** The target of the last Try, and whether there is another way to click it. */
  private trying = { id: '', another: false };
  /** The dialog asks about the targets that Rust has marked. */
  private asking = false;
  /** The person knows how the last run ended. */
  private seen = false;
  /** One thing at a time. Only Stop does not wait. */
  private acting = false;
  private slow: Word | null = null;
  /** An answer counts only if nothing was asked after it. */
  private order = 0;
  private timer: number | undefined;
  private opener = '';
  private beside = false;
  /** Enter is down, and this window has not lost the keyboard since. */
  private enter = false;
  /** The last click, and what it was on. */
  private last = { time: -TWICE.ms, x: 0, y: 0, on: '' };
  private readonly shell = el('div', 'shell');
  private readonly box = el('dialog');
  private readonly alert = el('div', 'alert');
  private readonly lines = el('div', 'lines');
  /** What the lines show. */
  private told = '';
  /** Says each change to a screen reader. It stays when the rest is drawn again. */
  private readonly voice = identify('voice', el('p', 'voice'));

  constructor(
    root: HTMLElement,
    opening: Opening,
    public library: Library,
    pulse: Pulse | null,
  ) {
    this.facts = opening.facts;
    this.taken = opening.taken;
    this.system = opening.system;
    this.version = opening.version;
    this.kept = structuredClone(library);
    this.alert.setAttribute('role', 'alert');
    this.voice.setAttribute('role', 'status');
    root.replaceChildren(this.shell, this.box, this.voice);
    document.addEventListener('keydown', (event) => this.key(event));
    document.addEventListener('keyup', ({ key }) => {
      if (key === 'Enter') this.enter = false;
    });
    window.addEventListener('blur', () => (this.enter = false));
    document.addEventListener('click', (event) => this.twice(event), true);
    // Beside a dialog that has nothing to cancel. A hand that slips out of a field is not there.
    this.box.addEventListener('mousedown', ({ target }) => {
      this.beside = target === this.box && 'light' in this.box.dataset;
    });
    this.box.addEventListener('click', ({ target }) => {
      if (this.beside && target === this.box) this.dismiss();
    });
    document.addEventListener('visibilitychange', () => void this.ask());
    this.box.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.dismiss();
    });
    // What it had is over. Its IDs would be there twice.
    this.box.addEventListener('close', () => {
      if (!this.box.open) this.box.replaceChildren();
    });
    if (this.taken.includes('stop')) {
      const keys = namesOf(this.locale, library.keys.stop);
      this.notice = { word: 'taken', values: { keys }, go: 'settings' };
    }
    this.accept(pulse?.run ?? null);
    this.draw();
    if (pulse?.wanted) this.press();
    void this.ask();
  }

  get profile(): Profile {
    const { active, profiles } = this.library;
    const profile = profiles.find(({ id }) => id === active);
    if (!profile) throw new Error('Rust has checked that it is there');
    return profile;
  }
  get locale() {
    return detect(this.library.language, this.system);
  }
  private get target() {
    return this.screen === 'target'
      ? this.profile.targets.find(({ id }) => id === this.edited)
      : undefined;
  }
  get busy() {
    return this.report !== null && this.report.phase !== 'ended';
  }
  private get paused() {
    return this.report?.phase === 'paused';
  }
  get ready() {
    return ready(this.profile);
  }
  /** The only target. With several of them each has its own Try. */
  get single(): Target | undefined {
    const { mode, at, targets } = this.profile;
    return mode === 'click' && at === 'targets' && targets.length === 1 ? targets[0] : undefined;
  }
  /** The end of a run is told until the person does something else. */
  private get current() {
    return this.seen && !this.busy ? null : this.report;
  }
  private methodOf(target: Target, clicked: Button): Fact['method'] {
    const { id, place, way } = target;
    // Only the left button can press a control.
    if (clicked !== 'left' || !place.control || way === 'point') return 'point';
    // What Rust says is about the button of the target, and a step may have another one.
    const own = target.button ?? this.profile.button;
    return (own === 'left' && this.facts.find((fact) => fact.id === id)?.method) || 'press';
  }
  /** "a button in Google Chrome" */
  nameOf(target: Target, clicked = target.button ?? this.profile.button) {
    return nameOf(this.locale, target, this.methodOf(target, clicked));
  }
  /** "10 clicks a second", or "0.1 seconds apart" */
  rate(intervalMs: number, unit: Unit = this.profile.unit): string {
    return some(this.locale, `rate.${unit}`, rateOf(unit, intervalMs));
  }
  /** Another speed. The only target may have had one of its own. */
  pace(intervalMs: number) {
    this.profile.intervalMs = intervalMs;
    if (this.single) this.single.intervalMs = null;
  }
  /** Another kind of click. */
  clicking(button: Button) {
    const { profile, single } = this;
    this.edit(() => {
      profile.button = button;
      if (single) single.button = null;
      const now = done(profile).intervalMs;
      if (paced(button, now) !== now) this.pace(paced(button, now));
    });
  }

  private key(event: KeyboardEvent) {
    // A held Enter presses again and again, and one place can start, pause and resume.
    // While the panel is away it does not hear that the key comes up, and for two seconds the
    // browser takes the next press for the same one.
    if (event.key === 'Enter') {
      const button = event.target instanceof HTMLButtonElement;
      if (event.repeat && this.enter && button) event.preventDefault();
      this.enter = true;
    }
    // The same Escape may just have closed a dialog.
    const escape = event.key === 'Escape' && !event.repeat;
    if (escape && !this.box.open && this.busy) this.act('stop');
  }
  /** The second half of a double click falls on what has just come there. A key does not. */
  private twice(event: MouseEvent) {
    if (!event.detail) return;
    const { last } = this;
    const { clientX: x, clientY: y, timeStamp: time } = event;
    const node = (event.target as Element).closest<HTMLElement>(PRESSED);
    const on = node ? `${node.id} ${node.getAttribute('aria-label') ?? node.textContent}` : '';
    const near = time - last.time < TWICE.ms && Math.hypot(x - last.x, y - last.y) < TWICE.px;
    if (near && last.on && (on !== last.on || node?.dataset.once !== undefined)) {
      event.preventDefault();
      event.stopPropagation();
    } else this.last = { time, x, y, on };
  }

  /** Says whether the run has another state. */
  private accept(report: Report | null): boolean {
    const before = stateOf(this.current) + this.report?.why;
    this.report = report;
    if (this.busy) this.seen = false;
    return stateOf(this.current) + report?.why !== before;
  }
  private async ask() {
    window.clearTimeout(this.timer);
    if (document.hidden) return;
    const { order } = this;
    const pulse = await rust.status().catch(() => null);
    if (pulse && order === this.order && !this.acting) {
      // Somebody has stopped it with the shortcut or with the icon.
      if (this.asking && !pulse.asking) {
        this.asking = false;
        this.close();
      }
      if (this.accept(pulse.run) && !this.box.open) this.draw(true);
      else this.patch();
    }
    if (pulse?.wanted) this.press();
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.ask(), this.busy ? 250 : 1000);
  }

  /** Shows this afterwards, if it is there. */
  edit(change: () => void, redraw = true, show = ''): void {
    change();
    this.tried = this.notice = null;
    this.seen = true;
    this.unsaved = true;
    this.saving ??= this.save().finally(() => {
      this.saving = null;
    });
    if (redraw) this.draw(true, true, show);
    else this.patch();
  }
  /** One after another. Of the changes made meanwhile only the last one counts. */
  private async save() {
    while (this.unsaved) {
      this.unsaved = false;
      const sent = structuredClone(this.library);
      try {
        const facts = await rust.save(sent);
        this.kept = sent;
        const changed = JSON.stringify(facts) !== JSON.stringify(this.facts);
        this.facts = facts;
        if (changed) this.draw(true);
      } catch (error) {
        this.losses++;
        this.unsaved = false;
        this.library = structuredClone(this.kept);
        this.notice = { word: faultOf(error) };
        // A dialog would go on with what is gone.
        this.box.close();
        this.draw(true);
      }
    }
  }
  /** Another place in the order. The focus goes along. */
  move<T>(list: T[], from: number, to: number) {
    const place = 'edit-' + (to + 1);
    this.edit(() => list.splice(to, 0, ...list.splice(from, 1)), true, place);
    this.focus('#' + place);
  }

  private async doing(slow: Word, work: (current: () => boolean) => Promise<void>) {
    if (this.acting) return;
    this.acting = true;
    this.notice = null;
    const order = ++this.order;
    const current = () => order === this.order;
    const { losses } = this;
    const timer = window.setTimeout(() => {
      this.slow = slow;
      this.patch();
    }, 300);
    try {
      while (this.saving) await this.saving;
      if (losses === this.losses) await work(current);
    } catch (error) {
      if (current()) {
        this.notice = { word: faultOf(error) };
        this.answered();
      }
    }
    window.clearTimeout(timer);
    this.slow = null;
    this.acting = false;
    if (!current()) return;
    // What was asked meanwhile may tell how it was before.
    this.order++;
    this.draw(true, true);
  }

  act(intent: Intent) {
    if (intent === 'stop') void this.now(() => rust.act('stop'));
    else if (intent !== 'start' || !this.invalid())
      void this.doing('moment', async (current) => {
        const answer = await rust.act(intent);
        if (current()) this.take(answer);
      });
  }
  /** What the person does not have to wait for. */
  private async now(work: () => Promise<Answer>) {
    const order = ++this.order;
    try {
      const answer = await work();
      if (order === this.order && answer.kind === 'done') this.accept(answer.status);
    } catch (error) {
      this.notice = { word: faultOf(error) };
    }
    if (order === this.order) this.draw(true, true);
  }
  /** What the shortcut wanted. */
  private press() {
    if (!this.box.open) this.act(this.paused ? 'resume' : 'start');
  }

  private take(answer: Answer) {
    if (answer.kind === 'ask') {
      this.question(answer);
      return;
    }
    this.answered();
    if (answer.kind === 'lost') {
      const { program } = answer;
      this.notice = { word: 'lost', values: { program } };
    } else if (answer.kind === 'tried') {
      this.tried = { ...this.trying, outcome: answer.outcome };
      this.seen = true;
    } else {
      this.tried = null;
      this.accept(answer.status);
    }
  }
  /** Rust shows a window with the targets marked, and clicks nothing before the person says that
   *  they are right. */
  private question({ program, targets, at, of }: Question) {
    const { t } = this;
    const next = round('next', t('ask.next'), picture('loop', 28), () => this.reply('next'));
    const turn = t('ask.turn', { at: String(at), of: String(of) });
    const again = this.asking && at > 1;
    this.asking = true;
    this.modal({
      title: t(targets > 1 ? 'ask.many' : 'ask.one'),
      body: el(
        'div',
        '',
        el('p', '', t(targets > 1 ? 'ask.many.help' : 'ask.one.help', { program })),
        of > 1 && identify('turn', el('p', 'note', turn)),
      ),
      action: t('ask.yes'),
      more: of > 1 && next,
      submit: () => this.reply('yes'),
      careful: true,
    });
    // The person may want to go on to the next one with the same key.
    if (again) next.focus();
  }
  private reply(said: Said): false {
    for (const button of this.box.querySelectorAll('button'))
      button.disabled = button.id !== 'cancel';
    void this.doing('moment', async (current) => {
      const answer = await rust.answer(said);
      // The places that the person has confirmed are new.
      const opening = said === 'yes' ? await rust.load() : null;
      if (!current()) return;
      if (opening?.library) {
        this.library = opening.library;
        this.kept = structuredClone(opening.library);
        this.facts = opening.facts;
      }
      this.take(answer);
    });
    return false;
  }
  /** The question is over. */
  private answered() {
    if (!this.asking) return;
    this.asking = false;
    this.close();
  }

  /** The person points at a place, or gives up. */
  choose(id: string, button: Button, way: Way, then: (place: Place | null) => void) {
    void this.doing('moment', async () => then(await rust.pick(id, button, way)));
  }
  /** A new target, or a new place for one. */
  pick(old?: Target, way: Way = 'auto') {
    const id = old?.id ?? uid();
    this.choose(id, old?.button ?? this.profile.button, way, (place) => {
      if (!place) return;
      const { targets } = this.profile;
      const target = targets.find((target) => target.id === id);
      const save = () => {
        if (target) Object.assign(target, { place, way: place.control ? way : 'auto' });
        else targets.push(newTarget(id, place));
        complete(this.profile);
      };
      this.edit(save, true, target ? '' : `edit-${targets.length + 1}`);
    });
  }

  /** One click, exactly as Start would make it. */
  attempt(id: string, first = true) {
    if (this.invalid()) return;
    void this.doing('trying', async (current) => {
      this.tried = null;
      const other = this.facts.some((fact) => fact.id === id && fact.other);
      this.trying = { id, another: first && other };
      const answer = await rust.attempt(id);
      if (current()) this.take(answer);
    });
  }
  /** Nothing happened. Goes on with the other way, or says that there is none. */
  private another() {
    const { tried } = this;
    const target = this.profile.targets.find(({ id }) => id === tried?.id);
    if (!tried || !target) return;
    const pressed = this.methodOf(target, target.button ?? this.profile.button) === 'press';
    this.edit(() => {
      target.way = !tried.another ? 'auto' : pressed ? 'point' : 'press';
    });
    if (tried.another) this.attempt(target.id, false);
    else {
      this.tried = { ...tried, outcome: 'none' };
      this.patch();
    }
  }

  /** The old keys stay if another program has the new ones. */
  shortcut(which: Which, keys: string | null) {
    void this.doing('moment', async (current) => {
      const now = await rust.shortcut(which, keys);
      this.library.keys = now.keys;
      this.kept.keys = now.keys;
      this.taken = now.taken;
      if (current()) this.tried = null;
    });
  }
  /** One after the other, or the last word could be the first one. */
  listen(on: boolean) {
    this.listening = this.listening
      .then(() => rust.listen(on))
      .catch(() => {
        this.notice = { word: 'failed' };
        this.drawAlert();
      });
  }

  /** A number counts as soon as it is right. */
  readonly number: Wire = (input, accept) => {
    input.addEventListener('keydown', (event) => {
      // In a dialog the same key says that this is all.
      if (event.key === 'Enter' && !input.form && input.reportValidity()) input.blur();
    });
    return this.wire(input, () => this.edit(() => accept(input.valueAsNumber), false));
  };
  /** The same in a dialog, where nothing counts before the person saves it. */
  readonly draft: Wire = (input, accept) =>
    this.wire(input, () => {
      accept(input.valueAsNumber);
      refresh(this.box);
    });
  private wire(input: HTMLInputElement, accept: () => void) {
    input.addEventListener('input', () => {
      const { valid } = input.validity;
      input.setAttribute('aria-invalid', String(!valid));
      if (valid) accept();
    });
    return input;
  }
  private invalid() {
    const wrong = this.shell.querySelector<HTMLInputElement>('input:invalid');
    wrong?.reportValidity();
    wrong?.focus();
    return wrong !== null;
  }

  go(screen: Screen) {
    this.trail.push({ screen: this.screen, place: this.focused });
    this.screen = screen;
    this.notice = this.tried = null;
    this.draw();
    this.focusTitle();
  }
  /** The screen of one target. */
  open({ id }: Target) {
    this.edited = id;
    this.go('target');
  }
  private back() {
    const { screen, place } = this.trail.pop() ?? { screen: 'main', place: '' };
    this.screen = screen;
    this.notice = this.tried = null;
    this.draw();
    this.focus(place, true);
  }

  // A redraw replaces every control. Its ID, or its words and its turn among equal ones,
  // finds the same control again.
  private places() {
    const places = new Map<string, HTMLElement>();
    const all = 'button, input, select, footer, [tabindex="0"]';
    for (const node of this.shell.querySelectorAll<HTMLElement>(all)) {
      const words = '=' + (node.getAttribute('aria-label') ?? node.textContent);
      // This one starts, pauses and resumes, and then it is not the same any more.
      const other = !node.id || node.id === 'primary';
      let place = (node.id && '#' + node.id) + (other ? words : '');
      while (places.has(place)) place += '=';
      places.set(place, node);
    }
    return places;
  }
  private get focused() {
    for (const [place, node] of this.places()) if (node === document.activeElement) return place;
    return '';
  }
  /** Returns to the same control. If it is gone, what the person did leads on to the next thing
   *  to do. After anything else the focus stays beside the buttons, because a key that is still
   *  held would press them. */
  private focus(place: string, own = false) {
    if (!place) return;
    const places = this.places();
    // Whoever has paused may want to go on with the same key.
    const [pause, resume] = ['#primary=' + this.t('pause'), '#primary=' + this.t('resume')];
    const other = own && { [pause]: resume, [resume]: pause }[place];
    const same = places.get(place) ?? places.get(other || '');
    const next = this.shell.querySelector<HTMLElement>(own ? '.big:enabled' : 'footer');
    const near = same?.matches(':disabled') === false ? same : next;
    if (near) near.focus({ preventScroll: true });
    else this.focusTitle();
  }
  private focusTitle() {
    const title = this.shell.querySelector('h1');
    if (title) title.tabIndex = -1;
    title?.focus({ preventScroll: true });
  }

  private drawAlert() {
    const { notice, t } = this;
    this.alert.hidden = !notice;
    if (!notice) return;
    const close = () => {
      this.notice = null;
      this.alert.hidden = true;
    };
    const { word, values, go } = notice;
    const there = go && tool('to-' + go, t(go), picture('gear', 22), () => this.go(go));
    const shut = tool('close', t('close'), picture('close', 22), close);
    this.alert.replaceChildren(
      ...el('div', '', el('span', '', t(word, values)), there, shut).childNodes,
    );
  }

  private get title() {
    const { t, screen, target, profile } = this;
    if (target) return t('target.title', { at: String(profile.targets.indexOf(target) + 1) });
    if (screen === 'stats') return t('details');
    return screen === 'main' || screen === 'target' ? '' : t(screen);
  }
  private header() {
    const { t, screen, busy, profile } = this;
    const state = busy && el('b', 'state', t(stateOf(this.report)));
    if (screen !== 'main') {
      const back = tool('back', t('back'), picture('back', 26), () => this.back());
      return el('header', '', back, el('h1', '', this.title), state);
    }
    const mode = pictures<Profile['mode']>(
      'mode',
      t('mode'),
      profile.mode,
      [
        { value: 'click', title: t('mode.click'), art: mouse(null, 19) },
        { value: 'sequence', title: t('mode.sequence'), art: picture('steps', 22) },
      ],
      (mode) =>
        this.edit(() => {
          profile.mode = mode;
        }),
    );
    const open = tool('settings', t('settings'), picture('gear', 26), () => this.go('settings'));
    return el('header', '', state || profileChoice(this) || el('span'), !busy && mode, open);
  }
  private page(): Page {
    const { screen, target } = this;
    if (target) return targetPage(this, target);
    if (screen === 'targets') return targetList(this);
    if (screen === 'steps') return steps(this);
    if (screen === 'profiles') return profiles(this);
    if (screen === 'settings') return settings(this);
    if (screen === 'help') return help(this);
    return screen === 'stats' ? details(this) : clicks(this);
  }
  /** Stop is on every screen, at the place of Start. */
  private running(): Dock {
    const { t, paused, screen } = this;
    const stop = big('stop', t('stop'), picture('stop', 42), () => this.act('stop'));
    return [
      paused
        ? round('primary', t('resume'), picture('play', 28), () => this.act('resume'))
        : round('primary', t('pause'), picture('pause', 28), () => this.act('pause')),
      limited(this) ? el('div', 'way', stop, this.progress()) : stop,
      screen === 'main' &&
        round('statistics', t('details'), picture('chart', 28), () => this.go('stats')),
    ];
  }
  /** A ring around Stop that closes until the limit. */
  private progress() {
    const ring = drawn(
      `<svg width="100" height="100" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/>
      <circle class="done" cx="50" cy="50" r="47" pathLength="100"/></svg>`,
    );
    const node = identify('progress', label(el('div', 'progress', ring), this.t('progress')));
    node.setAttribute('role', 'progressbar');
    return alive(node, () => {
      const part = Math.round((this.report?.stats.progress ?? 0) * 100);
      node.setAttribute('aria-valuenow', String(part));
      ring.lastElementChild?.setAttribute('stroke-dasharray', `${part} 200`);
    });
  }

  /** `own` is what the person has just done here. */
  draw(keep = false, own = false, show = '') {
    const { shell } = this;
    const scrolled = (keep && shell.querySelector('.body')?.scrollTop) || 0;
    const focused = keep ? this.focused : '';
    const face = faceOf(this.report);
    const { face: last } = shell.dataset;
    const change = last === undefined || last === face ? null : leave(shell);
    document.documentElement.dataset.theme = this.library.theme;
    document.documentElement.lang = this.locale;
    this.drawAlert();
    // It is gone, because it was deleted or could not be saved.
    if (this.screen === 'target' && !this.target) this.screen = this.trail.pop()?.screen ?? 'main';
    const page = this.page();
    const dock = this.busy ? this.running() : page.dock;
    const area = el('div', 'body ' + this.screen, ...page.body);
    const footer = el('footer', '', this.lines, docked(dock));
    footer.tabIndex = -1;
    shell.dataset.face = face;
    shell.classList.toggle('main', this.screen === 'main');
    shell.classList.toggle('running', this.report?.phase === 'running');
    shell.classList.toggle('busy', this.busy);
    shell.replaceChildren(this.header(), this.alert, area, ...(dock ? [footer] : []));
    this.patch();
    // Nothing can be changed during a run, so there is nothing to do with a row.
    if (this.busy) lockRows(area);
    area.scrollTop = scrolled;
    if (show) reveal(show);
    else if (!keep)
      area.querySelector('.profile[aria-pressed="true"]')?.scrollIntoView({ block: 'center' });
    // With nothing inside that can have the focus, the keyboard still has to scroll it.
    const still = !area.querySelector(':is(button, input, select):enabled');
    if (still && area.scrollHeight > area.clientHeight) {
      identify('scroll', label(area, this.title)).setAttribute('role', 'group');
      area.tabIndex = 0;
    }
    this.focus(focused, own);
    change?.();
  }

  /** The one line above the buttons. */
  private get line(): Line | null {
    const { slow, screen, target, profile, tried, busy } = this;
    if (slow) return { word: slow };
    if (!busy && screen === 'steps')
      return profile.sequence.steps.length ? null : { word: 'steps.help' };
    if (!busy && screen !== 'main' && !target) return null;
    const ids = (target ? [target] : used(profile)).map(({ id }) => id);
    const line = lineOf(target && !busy ? null : this.current, tried, strictest(this.facts, ids));
    if (line || target) return line;
    if (!this.ready) {
      const clicks = profile.mode === 'click' || used({ ...profile, mode: 'click' }).length === 0;
      const some = profile.sequence.steps.some(({ kind }) => kind === 'click');
      return { word: clicks && (profile.mode === 'click' || some) ? 'pick.help' : 'steps.help' };
    }
    return profile.at === 'pointer' ? this.switch : null;
  }
  /** While the mouse itself clicks, only the keyboard is free to end that. */
  private get switch(): Line | null {
    const { library, taken, busy, paused } = this;
    const { stop, toggle } = library.keys;
    if (toggle && !taken.includes('toggle'))
      return { word: paused ? 'keys.on' : busy ? 'keys.off' : 'keys.toggles', keys: toggle };
    if (!busy) return { word: 'pointer.help' };
    return paused || taken.includes('stop') ? null : { word: 'keys.off', keys: stop };
  }
  /** What changes without a redraw: the counter, the numbers and the lines. */
  private patch() {
    refresh(this.shell);
    refresh(this.box);
    this.alert.hidden = !this.notice;
    const { t, profile, target, line, busy, locale } = this;
    const ask = line?.ask;
    const said = !line ? '' : line.bare ? bare(t(line.word)) : t(ask ? 'try.count' : line.word);
    const before = ask ? t('try.sent') : line?.keys && namesOf(locale, line.keys);
    const state = t(stateOf(this.current));
    const heard = [before, said].filter(Boolean).join(' ');
    tell(this.voice, line?.run ? t(line.word) : [state, heard].filter(Boolean).join('. '));
    const speed = target ? (target.intervalMs ?? profile.intervalMs) : quickest(profile);
    const fast = !busy && (target !== undefined || this.screen === 'main') && speed < 25;
    const over = this.screen === 'main' && !fast && !ask ? result(this) : '';
    const told = JSON.stringify([line, said, fast, over, locale]);
    if (this.told === told) return;
    this.told = told;
    const held = this.lines.contains(document.activeElement) && document.activeElement?.id;
    const art = line && looks[line.word];
    const text = identify(
      'line',
      el(
        'p',
        line?.strong ? 'strong' : '',
        art && picture(art, 22),
        line?.keys && caps(locale, line.keys),
        line?.keys && ' ',
        said && el('span', '', said),
      ),
    );
    const yes = () => {
      this.tried = null;
      this.draw(true, true);
    };
    const parts: Child[] = [
      over && resultButton(this, over),
      ask
        ? el(
            'div',
            'ask',
            text,
            tool('counted', t('ask.yes'), picture('check'), yes),
            tool('another', t(ask), picture('close'), () => this.another()),
          )
        : text,
      fast && identify('fast', el('p', '', hare(), el('span', '', t('fast')))),
    ];
    this.lines.replaceChildren(...el('div', '', ...parts).childNodes);
    if (held)
      (
        document.getElementById(held) ??
        document.getElementById('try') ??
        this.shell.querySelector<HTMLElement>('.big:enabled')
      )?.focus();
  }

  close() {
    this.box.close();
    this.draw(true);
    // The browser returns to the opener only if no edit has redrawn it.
    if (!this.focused) this.focus(this.opener, true);
  }
  /** Escape, or the last button. */
  private dismiss() {
    const { asking } = this;
    this.asking = false;
    this.close();
    if (asking) void this.now(() => rust.answer('cancel'));
  }
  /** Whether what the dialog has can be taken now. */
  permit(allowed: boolean) {
    const ok = this.box.querySelector<HTMLButtonElement>('#ok');
    if (ok) ok.disabled = !allowed;
  }
  modal({ title, body, submit, action, danger, light, more, closed, careful }: Box) {
    const { t, box } = this;
    const art = picture(danger ? 'trash' : 'check', 42);
    const ok = big('ok', action ?? t(light ? 'done' : 'save'), art, () => {});
    ok.type = 'submit';
    if (danger) ok.classList.add('danger');
    const cancel = round('cancel', t('cancel'), picture('close', 28), () => this.dismiss());
    const dock = docked([!light && cancel, ok, more]);
    const form = el('form', '', el('h2', '', title), body, dock);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (submit?.() !== false) this.close();
    });
    if (!box.contains(document.activeElement)) this.opener = this.focused;
    box.setAttribute('aria-label', title);
    if (light) box.dataset.light = '';
    else delete box.dataset.light;
    box.replaceChildren(form);
    if (closed) box.addEventListener('close', closed, { once: true });
    if (!box.open) box.showModal();
    if (careful) cancel.focus();
  }
  /** The question says it all. */
  confirm(title: string, submit: () => void) {
    this.modal({ title, submit, action: this.t('remove'), danger: true, careful: true });
  }
}

/** What goes with a line. */
const looks: Partial<Record<Word, Picture>> = {
  'pick.help': 'aim',
  trying: 'glass',
  moment: 'glass',
  'try.skipped': 'close',
  'try.none': 'close',
  'advice.free': 'cover',
  'advice.part': 'eye',
  'advice.point': 'eye',
  'wait.sight': 'eye',
  'wait.edge': 'eye',
  'wait.gone': 'aim',
  'wait.silent': 'glass',
  'wait.away': 'pointer',
  'wait.administrator': 'shield',
  'pause.resized': 'window',
  'pause.slept': 'moon',
  'pause.locked': 'shield',
  'end.limit': 'check',
  'end.done': 'check',
  'end.closed': 'close',
  'end.failed': 'close',
  'pointer.help': 'pointer',
};

/** The big button is always in the middle. */
const docked = (dock: Dock = [false, false]) =>
  el('div', 'dock', ...[0, 1, 2].map((i) => dock[i] || el('span')));

/** A row gets its height when it comes into sight, so the first try can end beside it. */
function reveal(id: string, tries = 4) {
  document.getElementById(id)?.closest('.item')?.scrollIntoView({ block: 'nearest' });
  if (tries) requestAnimationFrame(() => reveal(id, tries - 1));
}
function lockRows(area: HTMLElement) {
  for (const button of area.querySelectorAll<HTMLButtonElement>('.entry button'))
    button.disabled = true;
}
