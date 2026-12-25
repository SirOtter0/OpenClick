import { browser } from 'wxt/browser';
import { getActive, getMacro, newLibrary, problem, requireThat, uid } from '../core/model';
import type { Library, ErrorCode, Profile, Mode } from '../core/model';
import { checkLibrary } from '../core/validate';
import { detect } from '../i18n/page';
import { translate } from '../i18n/strings';
import type { Key } from '../i18n/strings';
import {
  library,
  rawLibrary,
  saveEdit,
  openTab,
  shortcuts,
  control,
  halt,
  openImporter,
} from '../platform/browser';
import type { Intent, Status, View } from '../platform/protocol';
import { btn, el, group, icon, identify, tool, saveFile, segmented, hint } from './dom';
import { clicker, controls, statPanel, patchStats } from './clicker';
import { targetList, trackEditor } from './tracks';
import { preferences, help, profiles, keySettings } from './preferences';

type Screen = 'main' | 'targets' | 'stats' | 'profiles' | 'settings' | 'help' | 'shortcuts';
type Input = HTMLInputElement | HTMLSelectElement;
type Modal = {
  title: string;
  body: HTMLElement;
  submit?: () => void;
  action?: string;
  danger?: boolean;
};
const stateKey = (s: Status | null) =>
  [s?.stats.state, s?.tool, s?.issue, s?.backgroundId].join('-');

export class Popup {
  data: Library = newLibrary();
  status: Status | null = null;
  tab = 0;
  keys: Awaited<ReturnType<typeof shortcuts>> = [];
  screen: Screen = 'main';
  private trail: Screen[] = [];
  private loadIssue: ErrorCode | null = null;
  private notice: ErrorCode | null = null;
  private saving: Promise<void> | undefined;
  private failedSave = false;
  private editId: string | null = null;
  private acting = false;
  private refreshTimer: number | undefined;
  private readonly events = new AbortController();
  private epoch = 0;
  private loaded = false;
  // The Across tabs run of another tab, and its ID once that page has replied.
  private away = false;
  private remoteId: string | null = null;
  private opener = '';
  private readonly box = el('dialog');
  private readonly alert = el('div', 'alert');
  private readonly message = el('span');
  private readonly shell = el('div', 'shell');
  private readonly root: HTMLElement;
  constructor(root: HTMLElement) {
    this.root = root;
    this.alert.setAttribute('role', 'alert');
    this.alert.hidden = true;
    this.root.append(this.shell, this.box);
    document.addEventListener(
      'keydown',
      (e) => {
        // A held Enter presses again and again, and one place can start, pause
        // and resume. Only the speed steps gain from it.
        const { target } = e;
        if (e.repeat && e.key === 'Enter' && target instanceof HTMLButtonElement)
          if (!target.matches('.adjust')) e.preventDefault();
        if (e.key !== 'Escape' || this.box.open) return;
        const live = this.busy || this.acting;
        if (live) e.preventDefault();
        // A silent page may hide a run. Stop it, and let the panel close too.
        if (live || (this.loaded && this.waiting)) this.act({ op: 'stop' });
      },
      { signal: this.events.signal },
    );
    window.addEventListener('pagehide', () => this.dispose(), { signal: this.events.signal });
  }
  dispose() {
    this.events.abort();
    this.epoch++;
    window.clearTimeout(this.refreshTimer);
  }
  get profile(): Profile {
    return getActive(this.data);
  }
  get locale() {
    return detect(this.data.language, browser.i18n.getUILanguage());
  }
  t = (key: Key) => translate(this.locale, key);
  get busy() {
    const status = this.status;
    return Boolean(
      status &&
      (status.stats.state === 'RUNNING' ||
        status.stats.state === 'PAUSED' ||
        status.tool !== 'none'),
    );
  }
  // No reply from the page yet, or none any more.
  get waiting() {
    return this.loadIssue === 'unresponsive' || (!this.status && !this.loadIssue);
  }
  get canRun() {
    return Boolean(this.status && !this.loadIssue);
  }
  get hasProgram() {
    const p = this.profile;
    if (p.mode === 'click') return p.targets.length > 0;
    const steps = p.mode === 'sequence' ? p.sequence.steps : getMacro(p)?.steps;
    return Boolean(steps?.some((step) => step.kind === 'click'));
  }
  get mode(): Mode {
    return this.profile.mode;
  }
  get statusKey(): Key {
    const s = this.status;
    if (!s && this.waiting) return 'connecting';
    if (s?.tool === 'pick') return 'pickState';
    if (s?.tool === 'record') return 'recording';
    if (s?.tool === 'saving' || s?.tool === 'review') return s.tool;
    if (s?.issue) return 'ERROR';
    return s?.stats.state ?? 'IDLE';
  }

  async start() {
    const { epoch } = this;
    const opening = this.connect();
    const [data, keys] = await Promise.all([
      library({ type: 'load' }).catch((error: unknown) => problem(error)),
      shortcuts().catch(() => []),
    ]);
    this.keys = keys;
    if (typeof data !== 'string') {
      this.data = data;
      // Nearly every page replies within this pause. Never flash a waiting
      // state for those, and never hold the panel for a page that is stuck.
      const pause = new Promise<null>((resolve) => window.setTimeout(resolve, 200, null));
      if (!(await Promise.race([opening, pause]))) {
        this.loaded = true;
        this.draw();
      }
    }
    const view = await opening;
    // A damaged library must not remove access to a live remote stop.
    if (typeof data === 'string' && !view.remote) return this.recovery(data);
    if (epoch !== this.epoch) return; // A stop has already asked again.
    this.loaded = true;
    this.accept(view);
    this.draw(true);
    void this.poll();
  }

  // A page out of reach says nothing about the saved library. Never reject.
  private async connect(): Promise<View> {
    try {
      return await openTab();
    } catch (error) {
      return { tabId: 0, status: null, issue: problem(error) };
    }
  }
  private accept(view: View) {
    const away = view.remote === true;
    // A stuck page keeps its last known state, which may include a live run.
    const stale = view.issue === 'unresponsive' && view.tabId === this.tab && away === this.away;
    if (!stale) {
      this.status = view.status;
      this.remoteId = away ? (view.status?.backgroundId ?? null) : null;
    }
    this.tab = view.tabId;
    this.away = away;
    this.loadIssue = view.issue;
    if (this.notice === 'unresponsive') this.notice = null;
  }

  // Only a library that was read and rejected may be replaced. A storage or
  // worker failure is no evidence against the saved profiles.
  private recovery(error: ErrorCode) {
    const t = this.t;
    const damaged = !['storage', 'disconnected', 'failed', 'conflict'].includes(error);
    this.loadIssue = error;
    this.shell.replaceChildren(
      this.header(),
      el(
        'section',
        'stack padded',
        el('h2', '', t(error)),
        damaged && hint(t('recoveryHelp')),
        btn(t('reload'), () => location.reload(), 'primary', 'reset'),
        damaged &&
          identify(
            'save-copy',
            btn(t('saveCopy'), () => this.copy(), 'outline', 'export'),
          ),
        damaged &&
          identify(
            'reset-data',
            btn(
              t('recovery'),
              () =>
                this.confirm(
                  t('recoveryHelp'),
                  () => {
                    void library({ type: 'recover' })
                      .then(() => this.start())
                      .catch((e) => this.recovery(problem(e)));
                  },
                  t('recovery'),
                ),
              'danger',
            ),
          ),
      ),
    );
  }
  private copy() {
    void rawLibrary()
      .then((json) => saveFile('OpenClick-backup.json', json))
      .catch(() => this.recovery('storage'));
  }

  private async poll() {
    const { status, waiting } = this;
    if (!waiting && (!status || this.loadIssue)) return;
    if (this.remoteId && this.remoteId !== status?.backgroundId) return;
    const epoch = this.epoch;
    const current = () => epoch === this.epoch && !this.acting;
    try {
      if (!this.acting && !this.box.open) {
        if (waiting || !status) {
          const before = [stateKey(status), this.loadIssue, this.away].join();
          const view = await this.connect();
          if (current()) {
            this.accept(view);
            // Repeat neither an announcement nor a redraw for the same silence.
            if (before !== [stateKey(this.status), this.loadIssue, this.away].join()) {
              if (status && status.tool !== 'none') await this.refresh();
              this.draw(true);
            }
          }
        } else {
          const value = await control(this.tab, status.documentId, this.data.revision, {
            op: 'status',
          });
          if (current()) {
            this.status = value;
            if (stateKey(value) !== stateKey(status)) {
              if (status.tool !== 'none' && value.tool === 'none') await this.refresh();
              this.draw(true);
            } else patchStats(this);
          }
        }
      }
    } catch (error) {
      if (epoch === this.epoch) {
        this.loadIssue = problem(error);
        this.draw(true);
      }
    }
    if (epoch === this.epoch) this.scheduleRefresh();
  }
  private scheduleRefresh() {
    window.clearTimeout(this.refreshTimer);
    if (!this.events.signal.aborted && !document.hidden && (!this.loadIssue || this.waiting))
      this.refreshTimer = window.setTimeout(() => void this.poll(), this.busy ? 250 : 1000);
  }
  private async refresh() {
    await this.flush();
    this.data = await library({ type: 'load' });
  }
  private async persist() {
    // Send synchronously on each valid edit. The service worker owns the queue
    // even if the popup disappears before the previous write replies.
    const id = uid();
    const after = this.editId;
    this.editId = id;
    try {
      const revision = await saveEdit(this.data, id, after);
      if (this.editId === id) this.data.revision = revision;
    } catch (e) {
      if (!this.failedSave) this.showError(problem(e));
      this.failedSave = true;
    } finally {
      if (this.editId === id) {
        this.editId = null;
        this.saving = undefined;
      }
    }
  }
  private async flush() {
    while (this.saving) await this.saving;
    requireThat(!this.failedSave, 'conflict');
  }

  edit(fn: () => void, redraw = true): boolean {
    if (this.failedSave) {
      this.showError('conflict');
      return false;
    }
    const prior = structuredClone(this.data);
    try {
      fn();
      checkLibrary(this.data);
    } catch (error) {
      this.data = prior;
      this.showError(problem(error));
      this.draw();
      return false;
    }
    this.notice = null;
    this.saving = this.persist();
    if (redraw) this.draw(true);
    else this.errorText();
    return true;
  }

  number(input: HTMLInputElement, accept: (value: number) => void) {
    input.addEventListener('input', () => {
      input.setAttribute('aria-invalid', String(!input.validity.valid));
      if (input.validity.valid) this.edit(() => accept(input.valueAsNumber), false);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && input.reportValidity()) input.blur();
    });
    return input;
  }

  private invalid() {
    const bad = this.shell.querySelector<Input>('input:invalid, select:invalid');
    if (bad) {
      bad.reportValidity();
      bad.focus();
      return true;
    }
    return false;
  }

  async openImport() {
    if (this.busy || this.acting) return;
    this.acting = true;
    try {
      await this.flush();
      if (this.status && !this.waiting)
        await control(this.tab, this.status.documentId, this.data.revision, { op: 'clear' });
      await openImporter();
    } catch (error) {
      this.showError(problem(error));
    } finally {
      this.acting = false;
    }
  }

  act(intent: Intent) {
    const stop = intent.op === 'stop';
    if (!stop && (this.acting || this.away)) return;
    if ((intent.op === 'start' || intent.op === 'background') && this.invalid()) return;
    const run = async () => {
      const { status: before, waiting } = this;
      if (waiting ? !stop : !before) {
        this.showError(this.loadIssue ?? 'unresponsive');
        return;
      }
      const epoch = ++this.epoch;
      this.acting = true;
      this.notice = null;
      try {
        if (waiting || !before) {
          // No document can confirm itself. Take the route of the shortcut,
          // which stays queued in a stuck page until it can run.
          await halt();
          const view = await this.connect();
          if (epoch !== this.epoch) return;
          this.accept(view);
          this.draw(true);
          return;
        }
        if (!['stop', 'pause', 'reset'].includes(intent.op)) await this.flush();
        if (epoch !== this.epoch) return;
        const result = await control(
          this.tab,
          before.documentId,
          this.data.revision,
          this.remoteId ? { op: 'stopBackground', runId: this.remoteId } : intent,
        );
        if (epoch !== this.epoch) return;
        this.status = result;
        if (intent.op === 'pick' || intent.op === 'record' || result.tool === 'review') {
          window.close();
          return;
        }
        this.draw(true);
      } catch (error) {
        if (epoch !== this.epoch) return;
        const code = problem(error);
        if (code === 'unresponsive') {
          // The page may still have begun. Offer Stop while asking again.
          this.loadIssue = code;
          this.draw(true);
        } else this.showError(code);
      } finally {
        if (epoch === this.epoch) {
          this.acting = false;
          this.scheduleRefresh();
        }
      }
    };
    void run();
  }

  private header() {
    const t = this.t;
    const logo = el('img');
    logo.src = '/icons/64.png';
    logo.width = 32;
    logo.height = 32;
    logo.alt = '';
    const onMain = this.screen === 'main';
    const header = el(
      'header',
      '',
      onMain ? logo : tool(t('back'), () => this.back(), 'back'),
      el('h1', '', this.screen === 'main' ? 'OpenClick' : t(this.screen)),
    );
    if (this.loaded) {
      const ended = this.remoteId && this.remoteId !== this.status?.backgroundId;
      const key = ended ? 'IDLE' : this.statusKey;
      const badge = el('span', 'state ' + key, el('i'), t(key));
      badge.setAttribute('role', 'status');
      header.append(badge);
      if (this.away) return header;
      if (onMain) {
        header.append(
          el(
            'div',
            'head-tools',
            identify(
              'profiles',
              tool(t('profiles'), () => this.go('profiles'), 'profiles'),
            ),
            identify(
              'settings',
              tool(t('settings'), () => this.go('settings'), 'settings'),
            ),
          ),
        );
      } else {
        header.append(el('div', 'spacer'));
        if (this.busy)
          header.append(tool(t('stop'), () => this.act({ op: 'stop' }), 'stop', 'danger'));
      }
    }
    return header;
  }

  go(screen: Screen) {
    if (this.screen !== screen) this.trail.push(this.screen);
    this.screen = screen;
    this.notice = null;
    this.draw();
    this.focusHeader();
  }
  back() {
    this.screen = this.trail.pop() ?? 'main';
    this.notice = null;
    this.draw();
    this.focusHeader();
  }
  private focusHeader() {
    const h = this.shell.querySelector('h1');
    if (h) {
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    }
  }
  // A redraw replaces every control. Its ID, or its words and its turn among
  // equal ones, finds the same control again.
  private places() {
    const places = new Map<string, HTMLElement>();
    for (const node of this.shell.querySelectorAll<HTMLElement>('button, input, select, footer')) {
      const words = node.dataset.option ?? node.getAttribute('aria-label') ?? node.textContent;
      let place = node.id ? '#' + node.id : '=' + words;
      while (places.has(place)) place += '=';
      places.set(place, node);
    }
    return places;
  }
  private get focused() {
    if (!this.shell.contains(document.activeElement)) return '';
    for (const [place, node] of this.places()) if (node === document.activeElement) return place;
    return '';
  }
  // Return to the same control, or beside it if it is gone or disabled. Never
  // choose Start instead, because a key that is still held would play again.
  private focus(place: string) {
    if (!place) return;
    const same = this.places().get(place);
    const near = same?.matches(':disabled') === false ? same : this.shell.querySelector('footer');
    if (near) near.focus({ preventScroll: true });
    else this.focusHeader();
  }
  showError(code: ErrorCode) {
    this.notice = code;
    this.errorText();
  }
  private errorText() {
    const code = this.notice ?? this.loadIssue ?? this.status?.issue;
    // Reloading the panel cannot help with the page itself.
    const recover =
      this.failedSave ||
      code === 'conflict' ||
      (this.loadIssue && !['restricted', 'unresponsive', 'loading'].includes(this.loadIssue));
    this.alert.hidden = !code;
    this.message.textContent = code ? this.t(code) : '';
    this.alert.replaceChildren(
      icon('alert'),
      this.message,
      recover
        ? btn(this.t('reload'), () => location.reload(), 'compact')
        : tool(
            this.t('close'),
            () => {
              this.notice = null;
              if (this.status?.issue) this.act({ op: 'stop' });
              else this.alert.hidden = true;
            },
            'close',
          ),
    );
  }
  private main() {
    const t = this.t;
    const tabs = segmented<Mode>(
      t('mode'),
      this.mode,
      [
        ['click', t('click'), 'click'],
        ['sequence', t('sequence'), 'sequence'],
        ['macro', t('macro'), 'macro'],
      ],
      (mode) => {
        if (this.busy) return;
        this.edit(() => {
          this.profile.mode = mode;
        });
      },
    );
    tabs.classList.add('tabs');
    for (const b of tabs.querySelectorAll('button')) b.disabled = this.busy;
    const content = el('fieldset', '', this.mode === 'click' ? clicker(this) : trackEditor(this));
    content.disabled = this.busy;
    return el('div', 'main', tabs, el('div', 'configuration', content), controls(this));
  }

  confirmBackground() {
    if (this.busy || this.acting || this.invalid()) return;
    const t = this.t;
    const shortcut = this.keys.find((k) => k.name === 'stop')?.shortcut;
    this.modal({
      title: t('backgroundTitle'),
      body: el(
        'div',
        'stack',
        el('p', '', t('backgroundHelp')),
        el('p', '', t('backgroundStop')),
        shortcut && group(icon('keys'), el('kbd', '', shortcut), t('stop')),
      ),
      action: t('start'),
      submit: () => this.act({ op: 'background' }),
    });
  }

  private remote() {
    const t = this.t;
    const running =
      this.waiting || (this.status?.backgroundId === this.remoteId && !this.loadIssue);
    const cell = (key: 'actions' | 'effective' | 'elapsed') =>
      el('span', 'metric', el('span', '', t(key)), identify('stat-' + key, el('b')));
    return el(
      'section',
      'remote stack padded',
      group(icon('tabs', 22), el('h2', '', t(running || this.loadIssue ? 'remoteTitle' : 'ended'))),
      running && hint(t('remoteHelp')),
      running &&
        this.status &&
        el('div', 'row summary-stats', cell('actions'), cell('effective'), cell('elapsed')),
      running
        ? identify(
            'stop',
            btn(t('stop'), () => this.act({ op: 'stop' }), 'solid-danger', 'stop'),
          )
        : btn(t('close'), () => window.close(), 'outline'),
    );
  }

  draw(keep = false) {
    const old = this.shell.querySelector('.scroll') ?? this.shell.querySelector('.configuration');
    const pos = keep ? (old?.scrollTop ?? 0) : 0;
    const focused = keep ? this.focused : '';
    document.documentElement.dataset.theme = this.data.theme;
    document.documentElement.lang = this.locale;
    const pages = {
      main: () => this.main(),
      targets: () => targetList(this),
      stats: () => statPanel(this),
      settings: () => preferences(this),
      profiles: () => profiles(this),
      help: () => help(this),
      shortcuts: () => keySettings(this),
    };
    const body = this.away ? this.remote() : pages[this.screen]();
    this.errorText();
    this.shell.replaceChildren(this.header(), this.alert, body);
    const area = this.shell.querySelector('.scroll') ?? this.shell.querySelector('.configuration');
    if (area) area.scrollTop = pos;
    this.focus(focused);
    patchStats(this);
  }
  close() {
    this.box.close();
    // The browser returns to the opener only if no edit has redrawn it.
    if (!this.focused) this.focus(this.opener);
  }
  modal({ title, body, submit, action, danger }: Modal) {
    const t = this.t;
    const cancel = btn(t(submit ? 'cancel' : 'close'), () => this.close(), 'outline');
    const ok = submit
      ? btn(action ?? t('save'), () => {}, danger ? 'solid-danger' : 'primary')
      : null;
    if (ok) ok.type = 'submit';
    const warning = el('p', 'form-error');
    warning.setAttribute('role', 'alert');
    const form = el('form', 'stack', el('h2', '', title), body, warning, group(cancel, ok));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!submit) return;
      try {
        submit();
        this.close();
      } catch (error) {
        warning.textContent = t(problem(error));
      }
    });
    if (!this.box.contains(document.activeElement)) this.opener = this.focused;
    this.box.setAttribute('aria-label', title);
    this.box.replaceChildren(form);
    if (!this.box.open) this.box.showModal();
  }
  confirm(message: string, run: () => void, action = this.t('remove')) {
    this.modal({ title: action, body: el('p', '', message), submit: run, action, danger: true });
  }
}
