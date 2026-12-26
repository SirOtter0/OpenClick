import { uid } from '../../../src/core/model';
import { detect } from '../../../src/i18n/page';
import type { Key } from '../../../src/i18n/strings';
import { patchStats, statPanel } from '../../../src/ui/clicker';
import { btn, el, group, hint, icon, identify, label, segmented, tool } from '../../../src/ui/dom';
import type { Panel } from '../../../src/ui/panel';
import { reveal } from '../../../src/ui/tracks';
import { faultOf, rust } from './bridge';
import type { Answer, Intent, Opening, Pulse, Question, Said, Which } from './bridge';
import { clicks, controls } from './clicks';
import { help } from './help';
import { namesOf } from './keys';
import { bare, lineOf, newTarget, stateOf, strictest, used, view } from './model';
import type { Fact, Library, Line, Profile, Report, Target, Tried, Way } from './model';
import { profiles } from './profiles';
import { sequence } from './sequence';
import { settings } from './settings';
import { targetEditor, targetList } from './targets';
import { say } from './words';
import type { Word } from './words';

type Screen = 'main' | 'targets' | 'target' | 'stats' | 'profiles' | 'settings' | 'help';
interface Box {
  title: string;
  body: HTMLElement;
  /** The dialog closes afterwards, unless this says no. */
  submit?: () => void | false;
  action?: string;
  danger?: boolean;
  /** Another button, before the one that submits. */
  more?: HTMLElement | false;
  /** However it is closed. */
  closed?: () => void;
}
interface Notice {
  word: Word;
  values?: Record<string, string>;
  /** Where the person can do something about it. */
  go?: 'settings';
}

export class App implements Panel {
  facts: Fact[];
  /** The shortcuts that another program has. */
  taken: Which[];
  status: ReturnType<typeof view> = null;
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
  private report: Report | null = null;
  /** The person knows how the last run ended. */
  private seen = false;
  /** One thing at a time. Only Stop does not wait. */
  private acting = false;
  private slow: Word | null = null;
  /** An answer counts only if nothing was asked after it. */
  private order = 0;
  private timer: number | undefined;
  private opener = '';
  private readonly shell = el('div', 'shell');
  private readonly box = el('dialog');
  private readonly alert = el('div', 'alert');
  private readonly lines = el('div', 'lines');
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
    document.addEventListener('visibilitychange', () => void this.ask());
    this.box.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.dismiss();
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
  get paused() {
    return this.report?.phase === 'paused';
  }
  /** There is something to click. */
  get ready() {
    return used(this.profile).length > 0;
  }
  /** The target that Try clicks. With several of them each has its own Try. */
  get single(): Target | undefined {
    const { mode, targets } = this.profile;
    return mode === 'click' && targets.length === 1 ? targets[0] : undefined;
  }
  /** The end of a run is told until the person does something else. */
  private get current() {
    return this.seen && !this.busy ? null : this.report;
  }
  get state() {
    return stateOf(this.current);
  }
  // The words of this program win over those of the extension, and it has more states.
  get statusKey() {
    return this.state as Key;
  }
  methodOf({ id, place }: Target): Fact['method'] {
    const fact = this.facts.find((fact) => fact.id === id);
    return fact?.method ?? (place.control ? 'press' : 'point');
  }

  private key(event: KeyboardEvent) {
    // A held Enter presses again and again, and one place can start, pause and resume. Only
    // the steps of the speed gain from it.
    const { target } = event;
    if (event.repeat && event.key === 'Enter' && target instanceof HTMLButtonElement)
      if (!target.matches('.adjust')) event.preventDefault();
    // The same Escape may just have closed a dialog.
    const escape = event.key === 'Escape' && !event.repeat;
    if (escape && !this.box.open && this.busy) this.act({ op: 'stop' });
  }

  /** Says whether the run has another state. */
  private accept(report: Report | null): boolean {
    const before = this.state + this.report?.why;
    this.report = report;
    this.status = view(report);
    if (this.busy) this.seen = false;
    return this.state + report?.why !== before;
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

  edit(change: () => void, redraw = true): boolean {
    change();
    this.tried = this.notice = null;
    this.seen = true;
    this.unsaved = true;
    this.saving ??= this.save().finally(() => {
      this.saving = null;
    });
    if (redraw) this.draw(true);
    else this.patch();
    return true;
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
    this.draw(true);
  }

  act({ op }: { op: Intent }) {
    if (op === 'stop') void this.now(() => rust.act('stop'));
    else if (op !== 'start' || !this.invalid())
      void this.doing('moment', async (current) => {
        const answer = await rust.act(op);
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
    if (order === this.order) this.draw(true);
  }
  /** What the shortcut wanted. */
  private press() {
    if (!this.box.open) this.act({ op: this.paused ? 'resume' : 'start' });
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
    const again = this.asking;
    const next = identify(
      'next',
      btn(t('ask.next'), () => this.reply('next'), 'outline'),
    );
    const turn = t('ask.turn', { at: String(at), of: String(of) });
    this.asking = true;
    this.modal({
      title: t(targets > 1 ? 'ask.many' : 'ask.one'),
      body: el(
        'div',
        'stack tight',
        el('p', '', t(targets > 1 ? 'ask.many.help' : 'ask.one.help', { program })),
        of > 1 && identify('turn', hint(turn)),
      ),
      action: t('ask.yes'),
      more: of > 1 && next,
      submit: () => this.reply('yes'),
    });
    // The person may want to go on to the next one with the same key.
    if (again && at > 1) next.focus();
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

  /** The person chooses a new target, or a new place for one. */
  pick(old?: Target, way: Way = 'auto') {
    void this.doing('moment', async () => {
      const id = old?.id ?? uid();
      const place = await rust.pick(id, old?.button ?? this.profile.button, way);
      if (!place) return;
      this.edit(() => {
        const { targets } = this.profile;
        const target = targets.find((target) => target.id === id);
        if (target) Object.assign(target, { place, way: place.control ? way : 'auto' });
        else reveal(targets, targets.push(newTarget(id, place)) - 1);
      });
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
    const other = this.methodOf(target) === 'press' ? 'point' : 'press';
    this.edit(() => {
      target.way = tried.another ? other : 'auto';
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
      .catch(() => this.showError('failed'));
  }

  number(input: HTMLInputElement, accept: (value: number) => void) {
    input.addEventListener('input', () => {
      input.setAttribute('aria-invalid', String(!input.validity.valid));
      if (input.validity.valid) this.edit(() => accept(input.valueAsNumber), false);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && input.reportValidity()) input.blur();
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
  back() {
    const { screen, place } = this.trail.pop() ?? { screen: 'main', place: '' };
    this.screen = screen;
    this.notice = this.tried = null;
    this.draw();
    this.focus(place);
  }

  // A redraw replaces every control. Its ID, or its words and its turn among equal ones,
  // finds the same control again.
  private places() {
    const places = new Map<string, HTMLElement>();
    const all = 'button, input, select, footer, [tabindex="0"]';
    for (const node of this.shell.querySelectorAll<HTMLElement>(all)) {
      const words = node.dataset.option ?? node.getAttribute('aria-label') ?? node.textContent;
      let place = node.id ? '#' + node.id : '=' + words;
      while (places.has(place)) place += '=';
      places.set(place, node);
    }
    return places;
  }
  private get focused() {
    for (const [place, node] of this.places()) if (node === document.activeElement) return place;
    return '';
  }
  // Return to the same control, or beside it if it is gone or disabled. Never choose Start
  // instead, because a key that is still held would press it.
  private focus(place: string) {
    if (!place) return;
    const same = this.places().get(place);
    const near = same?.matches(':disabled') === false ? same : this.shell.querySelector('footer');
    if (near) near.focus({ preventScroll: true });
    else this.focusTitle();
  }
  private focusTitle() {
    const title = this.shell.querySelector('h1');
    if (title) title.tabIndex = -1;
    title?.focus({ preventScroll: true });
  }

  showError(word: Word) {
    this.notice = { word };
    this.drawAlert();
  }
  private drawAlert() {
    const { notice, t } = this;
    this.alert.hidden = !notice;
    const close = () => {
      this.notice = null;
      this.alert.hidden = true;
    };
    if (!notice) return;
    const { word, values, go } = notice;
    const there = go && btn(t(go), () => this.go(go));
    const text = el(
      'span',
      '',
      t(word, values),
      there && ' ',
      there && identify('to-' + go, there),
    );
    this.alert.replaceChildren(icon('alert'), text, tool(t('close'), close, 'close'));
  }

  private get title() {
    const { t, screen, target, profile } = this;
    if (target) return t('editTarget') + ' ' + (profile.targets.indexOf(target) + 1);
    return screen === 'main' ? t(profile.mode) : t(screen);
  }
  private header() {
    const { t, screen, state } = this;
    const main = screen === 'main';
    const open = (name: 'profiles' | 'settings') =>
      identify(
        name,
        tool(t(name), () => this.go(name), name),
      );
    return el(
      'header',
      '',
      !main &&
        identify(
          'back',
          tool(t('back'), () => this.back(), 'back'),
        ),
      !main && el('h1', '', this.title),
      el('span', 'state ' + state, el('i'), t(state)),
      el('div', 'spacer'),
      main && el('div', 'head-tools', open('profiles'), open('settings')),
      !main && this.busy && tool(t('stop'), () => this.act({ op: 'stop' }), 'stop', 'danger'),
    );
  }
  private main() {
    const { t, profile, busy } = this;
    const tabs = segmented<Profile['mode']>(
      t('mode'),
      profile.mode,
      [
        ['click', t('click'), 'click'],
        ['sequence', t('sequence'), 'sequence'],
      ],
      (mode) =>
        this.edit(() => {
          profile.mode = mode;
        }),
    );
    tabs.classList.add('tabs');
    for (const tab of tabs.querySelectorAll('button')) tab.disabled = busy;
    const settings = profile.mode === 'click' ? this.fields('', clicks(this)) : sequence(this);
    const area = el('div', 'configuration', settings);
    return el('div', 'main', tabs, area, controls(this, this.lines));
  }
  /** What cannot be changed during a run. */
  fields(className: string, ...children: (Node | false | null)[]) {
    const fields = el('fieldset', className, ...children);
    fields.disabled = this.busy;
    return fields;
  }
  private content() {
    const { screen, target } = this;
    if (target) return targetEditor(this, target, this.lines);
    if (screen === 'targets') return targetList(this);
    if (screen === 'profiles') return profiles(this);
    if (screen === 'settings') return settings(this);
    if (screen === 'help') return help(this);
    return screen === 'stats' ? statPanel(this) : this.main();
  }
  draw(keep = false) {
    const part = () =>
      this.shell.querySelector<HTMLElement>('.scroll') ??
      this.shell.querySelector<HTMLElement>('.configuration');
    const scrolled = keep ? part()?.scrollTop : 0;
    const focused = keep ? this.focused : '';
    document.documentElement.dataset.theme = this.library.theme;
    document.documentElement.lang = this.locale;
    this.drawAlert();
    // It is gone, because it could not be saved.
    if (this.screen === 'target' && !this.target) this.screen = this.trail.pop()?.screen ?? 'main';
    this.shell.replaceChildren(this.header(), this.alert, this.content());
    this.patch();
    const area = part();
    if (area) {
      area.scrollTop = scrolled ?? 0;
      // With nothing inside that can have the focus, the keyboard still has to scroll it.
      const still = !area.querySelector(':is(button, input, select):enabled');
      if (still && area.scrollHeight > area.clientHeight) {
        identify('scroll', label(area, this.title)).setAttribute('role', 'group');
        area.tabIndex = 0;
      }
    }
    this.focus(focused);
  }

  /** What changes without a redraw: the counter and the lines above the buttons. */
  private patch() {
    patchStats(this);
    const { t, profile, slow, tried, target } = this;
    const clicked = target ? [target] : used(profile);
    const ids = clicked.map(({ id }) => id);
    const line: Line | null = slow
      ? { word: slow, tone: 'info' }
      : lineOf(target ? null : this.current, tried, strictest(this.facts, ids));
    const text = line ? (line.bare ? bare(t(line.word)) : t(line.word)) : '';
    const spoken = [t(this.state), text].filter(Boolean).join('. ');
    if (this.voice.textContent !== spoken) this.voice.textContent = spoken;
    const fast = clicked.some(({ intervalMs }) => (intervalMs ?? profile.intervalMs) < 25);
    const shown = JSON.stringify([line, text, fast]);
    if (this.lines.dataset.shown === shown) return;
    this.lines.dataset.shown = shown;
    const held = this.lines.contains(document.activeElement);
    const again = line?.ask && btn(t(line.ask), () => this.another());
    this.lines.replaceChildren(
      line
        ? el(
            'p',
            'line ' + line.tone,
            icon(line.tone === 'good' ? 'check' : 'alert', 16),
            identify(
              'line',
              el('span', '', text, again && ' ', again && identify('another', again)),
            ),
          )
        : identify('line', el('span')),
      fast
        ? el('p', 'line info', icon('speed', 16), identify('fast', el('span', '', t('fast'))))
        : '',
    );
    if (held) this.focus(again ? '#another' : '#try');
  }

  close() {
    this.box.close();
    this.draw(true);
    // The browser returns to the opener only if no edit has redrawn it.
    if (!this.focused) this.focus(this.opener);
  }
  /** Escape, or the first button. */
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
  modal({ title, body, submit, action, danger, more, closed }: Box) {
    const { t } = this;
    const cancel = identify(
      'cancel',
      btn(t(submit ? 'cancel' : 'close'), () => this.dismiss(), 'outline'),
    );
    const ok = submit && btn(action ?? t('save'), () => {}, danger ? 'solid-danger' : 'primary');
    if (ok) identify('ok', ok).type = 'submit';
    const form = el('form', 'stack', el('h2', '', title), body, group(cancel, more, ok));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (submit?.() !== false) this.close();
    });
    if (!this.box.contains(document.activeElement)) this.opener = this.focused;
    this.box.setAttribute('aria-label', title);
    this.box.replaceChildren(form);
    if (closed) this.box.addEventListener('close', closed, { once: true });
    if (!this.box.open) this.box.showModal();
  }
  confirm(message: string, run: () => void, action = this.t('remove')) {
    this.modal({ title: action, body: el('p', '', message), submit: run, action, danger: true });
  }
}
