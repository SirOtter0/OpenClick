import { uid } from '../../../src/core/model';
import type { Button, Unit } from '../../../src/core/model';
import { detect } from '../../../src/i18n/page';
import { btn, el, identify, label, tool } from '../../../src/ui/dom';
import { faultOf, rust } from './bridge';
import type { Answer, Intent, Opening, Pulse, Question, Said, Which } from './bridge';
import { clicks, profileChoice } from './clicks';
import { help } from './help';
import { namesOf } from './keys';
import { bare, faceOf, lineOf, nameOf, newTarget, rateOf, stateOf, strictest, used } from './model';
import type { Fact, Library, Line, Place, Profile, Report, Target, Tried, Way } from './model';
import { leave } from './motion';
import { big, quiet, refresh, tell } from './parts';
import type { Page, Wire } from './parts';
import { profiles } from './profiles';
import { steps } from './sequence';
import { settings } from './settings';
import { details } from './stats';
import { targetList, targetPage } from './targets';
import { say, some } from './words';
import type { Phrase, Word } from './words';

type Screen =
  ('main' | 'targets' | 'target' | 'steps') | ('stats' | 'profiles' | 'settings' | 'help');
interface Box {
  title: string;
  body?: HTMLElement;
  /** The dialog closes afterwards, unless this says no. */
  submit?: () => void | false;
  action?: string;
  danger?: boolean;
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
/** A double click on Start must not press Stop, which takes its place. */
const TWICE = 400;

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
  /** The buttons at the bottom, and since when they are there. */
  private pair = '';
  private since = -TWICE;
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
    document.addEventListener('click', (event) => this.twice(event), true);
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
  /** There is something to click. */
  get ready() {
    return used(this.profile).length > 0;
  }
  /** The only target. With several of them each has its own Try. */
  get single(): Target | undefined {
    const { mode, targets } = this.profile;
    return mode === 'click' && targets.length === 1 ? targets[0] : undefined;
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
  /** "10 times a second", or "0.1 seconds apart" */
  rate(intervalMs: number, unit: Unit = this.profile.unit): Phrase {
    return some(this.locale, `rate.${unit}`, rateOf(unit, intervalMs));
  }

  private key(event: KeyboardEvent) {
    // A held Enter presses again and again, and one place can start, pause and resume.
    const button = event.target instanceof HTMLButtonElement;
    if (event.repeat && event.key === 'Enter' && button) event.preventDefault();
    // The same Escape may just have closed a dialog.
    const escape = event.key === 'Escape' && !event.repeat;
    if (escape && !this.box.open && this.busy) this.act('stop');
  }
  /** The second half of a double click falls on buttons that have just come. A key does not. */
  private twice(event: MouseEvent) {
    const late = performance.now() - this.since >= TWICE;
    if (late || !event.detail || !(event.target as Element).closest('.buttons')) return;
    event.preventDefault();
    event.stopPropagation();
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
    const next = quiet('next', t('ask.next'), () => this.reply('next'));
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
      if (event.key === 'Enter' && input.reportValidity()) input.blur();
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
      // The two at the bottom change what they do, and then they are not the same any more.
      const other = !node.id || node.closest('.buttons');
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
    const same = this.places().get(place);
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
    const there = go && btn(t(go), () => this.go(go));
    const link = there && identify('to-' + go, there);
    const text = el('span', '', t(word, values), there && ' ', link);
    this.alert.replaceChildren(text, tool(t('close'), close, 'close'));
  }

  private get title() {
    const { t, screen, target, profile } = this;
    if (target) return t('target.title', { at: String(profile.targets.indexOf(target) + 1) });
    if (screen === 'stats') return t('details');
    return screen === 'main' || screen === 'target' ? '' : t(screen);
  }
  private header() {
    const { t, screen, busy } = this;
    const state = busy && el('b', 'state', t(stateOf(this.report)));
    if (screen === 'main') {
      const open = tool(t('settings'), () => this.go('settings'), 'settings');
      open.querySelector('path')?.setAttribute('d', SLIDERS);
      return el('header', '', state || profileChoice(this), identify('settings', open));
    }
    const back = tool(t('back'), () => this.back(), 'back');
    return el('header', '', identify('back', back), el('h1', '', this.title), state);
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
  /** Stop is on every screen, at the same place. */
  private running(): NonNullable<Page['buttons']> {
    const { t, paused } = this;
    const stop = () => this.act('stop');
    if (paused)
      return [
        big('primary', t('resume'), () => this.act('resume')),
        quiet('stop', t('stop'), stop),
      ];
    return [big('stop', t('stop'), stop), quiet('primary', t('pause'), () => this.act('pause'))];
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
    const buttons = this.busy ? this.running() : page.buttons;
    const area = el('div', 'body ' + this.screen, ...page.body);
    const pair = el('div', 'buttons', ...(buttons ?? []));
    const footer = el('footer', '', this.lines, pair);
    footer.tabIndex = -1;
    shell.dataset.face = face;
    shell.replaceChildren(this.header(), this.alert, area, ...(buttons ? [footer] : []));
    if (this.pair !== pair.textContent) this.since = performance.now();
    this.pair = pair.textContent;
    this.patch();
    // Nothing can be changed during a run, so there is nothing to do with a row.
    if (this.busy) lockRows(area);
    area.scrollTop = scrolled;
    const here = show ? document.getElementById(show)?.closest('.row') : null;
    if (here) here.scrollIntoView({ block: 'nearest' });
    else if (!keep)
      area.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'center' });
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
    if (!busy && screen === 'profiles') return null;
    if (!busy && screen === 'targets') return { word: 'targets.order' };
    if (!busy && screen === 'steps')
      return profile.sequence.steps.length ? null : { word: 'steps.help' };
    const clicked = target ? [target] : used(profile);
    const ids = clicked.map(({ id }) => id);
    const line = lineOf(target && !busy ? null : this.current, tried, strictest(this.facts, ids));
    if (line || clicked.length) return line;
    return { word: profile.mode === 'click' ? 'pick.help' : 'steps.help' };
  }
  /** What changes without a redraw: the counter, the words of the numbers and the lines. */
  private patch() {
    refresh(this.shell);
    this.alert.hidden = !this.notice;
    const { t, profile, target, line } = this;
    const text = line ? (line.bare ? bare(t(line.word)) : t(line.word)) : '';
    const state = t(stateOf(this.current));
    tell(this.voice, line?.run ? t(line.word) : [state, text].filter(Boolean).join('. '));
    const clicked = target ? [target] : used(profile);
    const fast = clicked.some(({ intervalMs }) => (intervalMs ?? profile.intervalMs) < 25);
    const told = JSON.stringify([line, text, fast]);
    if (this.told === told) return;
    this.told = told;
    const held = this.lines.contains(document.activeElement);
    const again = line?.ask && btn(t(line.ask), () => this.another());
    this.lines.replaceChildren(
      identify(
        'line',
        el(
          'p',
          line?.strong ? 'strong' : '',
          text,
          again && ' ',
          again && identify('another', again),
        ),
      ),
      ...(fast ? [identify('fast', el('p', '', t('fast')))] : []),
    );
    if (held) (again || document.getElementById('try'))?.focus();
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
  modal({ title, body, submit, action, danger, more, closed, careful }: Box) {
    const { t } = this;
    const ok = submit && big('ok', action ?? t('save'), () => {});
    if (ok) ok.type = 'submit';
    if (danger) ok?.classList.add('danger');
    const cancel = quiet('cancel', t(submit ? 'cancel' : 'close'), () => this.dismiss());
    const buttons = el('div', 'buttons', ok, more, cancel);
    const form = el('form', '', el('h2', '', title), body, buttons);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (submit?.() !== false) this.close();
    });
    if (!this.box.contains(document.activeElement)) this.opener = this.focused;
    this.box.setAttribute('aria-label', title);
    this.box.replaceChildren(form);
    this.since = performance.now();
    if (closed) this.box.addEventListener('close', closed, { once: true });
    if (!this.box.open) this.box.showModal();
    if (careful) cancel.focus();
  }
  /** The question says it all. */
  confirm(title: string, submit: () => void) {
    this.modal({ title, submit, action: this.t('remove'), danger: true, careful: true });
  }
}

/** Two lines with a knob: what is behind this button is set once. */
const SLIDERS =
  'M4 8h8M18 8h2M4 16h2M12 16h8M12.5 8a2.75 2.75 0 1 0 5.5 0a2.75 2.75 0 1 0-5.5 0' +
  'M6 16a2.75 2.75 0 1 0 5.5 0a2.75 2.75 0 1 0-5.5 0';

function lockRows(area: HTMLElement) {
  for (const button of area.querySelectorAll<HTMLButtonElement>('.row button'))
    button.disabled = true;
}
