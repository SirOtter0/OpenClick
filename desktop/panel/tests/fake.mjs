/** Takes the place of Rust in the checks of the panel. It runs inside the page, so it can use
 *  only what it is given. `window.fake` is there for the check to look at and to change. */
export function fake(setup) {
  const { library, issue = null, system = 'es', taken = [], report = null, wanted = false } = setup;
  const point = ({ way }, button) => way === 'point' || (button ?? profile().button) !== 'left';
  const page = /^(chrome|msedge|electron)\.exe$/;
  const profile = () => rust.library.profiles.find(({ id }) => id === rust.library.active);
  const facts = () =>
    profile().targets.map((target) => {
      const { program, control } = target.place;
      const method = !control || point(target, target.button) ? 'point' : 'press';
      const other = Boolean(control) && (target.button ?? profile().button) === 'left';
      const advice =
        method === 'press'
          ? program === 'msedge.exe'
            ? 'part'
            : 'free'
          : program === 'firefox.exe'
            ? 'free'
            : page.test(program)
              ? 'part'
              : 'point';
      return { id: target.id, method, other, advice };
    });
  const opening = () => ({
    library: rust.library,
    issue: rust.issue,
    facts: rust.library ? facts() : [],
    system,
    version: '0.1.0',
    taken: rust.taken,
  });
  const stats = (more) => ({
    ...{ state: 'IDLE', error: null, mode: 'click', awaiting: false, requestedCps: 10 },
    ...{ actions: 0, events: 0, elapsedMs: 0, effectiveCps: 0, meanLagMs: 0, maxLagMs: 0 },
    ...{ remainingDelayMs: 0, runActions: 0, runElapsedMs: 0, actionIndex: 0, actionCount: 1 },
    ...{ repetition: 0, loops: 0, progress: null },
    ...more,
  });
  const states = { running: 'RUNNING', waiting: 'RUNNING', paused: 'PAUSED', ended: 'IDLE' };
  const rust = {
    library,
    issue,
    taken,
    report: null,
    /** What the panel has asked, in order. */
    asked: [],
    /** The next answers. Without one the usual thing happens. */
    places: [],
    outcomes: [],
    answers: [],
    /** The panel is asked about a target, and what the person wanted before that. */
    asking: false,
    pending: null,
    /** The shortcut could not start. */
    wanted,
    /** The fault that a command gives from now on. */
    faults: {},
    /** How long the next commands take, or what they wait for. */
    slow: {},
    /** The run gets another phase. */
    now(phase, why, more) {
      const state = states[phase];
      const { at } = profile();
      rust.report = { phase, at, ...(why && { why }), stats: stats({ state, ...more }) };
    },
  };
  const prepared = (pending) => {
    const next = rust.answers.shift();
    if (next?.kind === 'ask') Object.assign(rust, { asking: true, pending });
    return next;
  };
  const commands = {
    load: opening,
    save({ library: next }) {
      // The panel cannot change the shortcuts in this way.
      rust.library = { ...structuredClone(next), keys: rust.library.keys };
      return facts();
    },
    status() {
      const { report: run, asking, wanted } = rust;
      rust.wanted = false;
      return { run, asking, wanted };
    },
    pick: () => rust.places.shift() ?? null,
    attempt: (args) =>
      prepared(() => commands.attempt(args)) ?? {
        kind: 'tried',
        outcome: rust.outcomes.shift() ?? 'sent',
      },
    answer({ said }) {
      rust.asking = false;
      const { pending } = rust;
      const next = said === 'cancel' ? null : prepared(pending);
      if (next) return next;
      return said === 'yes' ? pending() : { kind: 'done', status: rust.report };
    },
    act({ intent }) {
      const next = prepared(() => commands.act({ intent }));
      if (next) return next;
      const { stats: old } = rust.report ?? { stats: stats({}) };
      if (intent === 'stop') rust.asking = false;
      if (intent === 'start') rust.now('running');
      if (intent === 'pause') rust.now('paused', 'person', { ...old, state: 'PAUSED' });
      if (intent === 'resume') rust.now('running', undefined, { ...old, state: 'RUNNING' });
      if (intent === 'stop') rust.now('ended', 'person', { ...old, state: 'IDLE' });
      if (intent === 'reset') rust.report = { ...rust.report, stats: stats({ state: old.state }) };
      return { kind: 'done', status: rust.report };
    },
    listen: () => null,
    shortcut({ which, keys }) {
      rust.library.keys = { ...rust.library.keys, [which]: keys };
      rust.taken = rust.taken.filter((one) => one !== which);
      return { keys: rust.library.keys, taken: rust.taken };
    },
    recover() {
      rust.issue = null;
      rust.library = rust.fresh;
      return opening();
    },
  };
  if (report) rust.now(...report);
  window.fake = rust;
  window.__TAURI_INTERNALS__ = {
    async invoke(command, args) {
      rust.asked.push([command, structuredClone(args)]);
      const slow = rust.slow[command];
      await (slow > 0 ? new Promise((done) => setTimeout(done, slow)) : slow);
      if (rust.faults[command]) throw rust.faults[command];
      return structuredClone(commands[command](args)) ?? null;
    },
  };
}
