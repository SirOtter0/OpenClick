import type { Target, Button, Step, Sequence, Macro } from '../core/model';
import { buttons, getMacro, LIMITS, newTarget, requireThat } from '../core/model';
import { checkName } from '../core/validate';
import type { Popup } from './popup';
import type { Panel } from './panel';
import {
  btn,
  el,
  formField,
  grid,
  group,
  hint,
  icon,
  identify,
  numeric,
  rounded,
  select,
  textInput,
  tool,
} from './dom';
import type { Icon } from './dom';

export function targetName(app: Popup, target: Target) {
  const { spec } = target;
  if (spec.kind === 'element') return '<' + spec.tag + '>';
  if (spec.kind === 'point') return 'X ' + spec.x + ' · Y ' + spec.y;
  return app.t('cursor');
}
function selectedMacro(app: Popup) {
  return app.mode === 'macro' ? getMacro(app.profile) : undefined;
}
function track(app: Popup) {
  const m = selectedMacro(app);
  return { targets: m?.targets ?? app.profile.targets, sequence: m ?? app.profile.sequence };
}

export function pickMenu(app: Popup, replace: string | null) {
  const { profile: p, t } = app;
  const macro = selectedMacro(app);
  const { targets } = track(app);
  const pick = (kind: 'point' | 'element') => {
    app.close();
    if (p.pick !== kind)
      app.edit(() => {
        p.pick = kind;
      });
    app.act({ op: 'pick', kind, replace, macroId: macro?.id ?? null });
  };
  const cursor = () => {
    app.close();
    app.edit(() => {
      if (!replace) {
        targets.push(newTarget({ kind: 'cursor' }));
        listPositions.set(targets, firstOnPage(targets.length - 1));
      } else {
        const item = targets.find((a) => a.id === replace);
        requireThat(item, 'missing');
        item.spec = { kind: 'cursor' };
      }
    });
    if (app.status) app.act({ op: 'clear' });
  };
  const point = identify(
    'pick-point',
    btn(t('point'), () => pick('point'), 'option', 'aim'),
  );
  const element = identify(
    'pick-element',
    btn(t('element'), () => pick('element'), 'option', 'click'),
  );
  point.disabled = element.disabled = !app.canRun;
  app.modal({
    title: t('pickTitle'),
    body: el(
      'div',
      'stack tight',
      point,
      element,
      identify('pick-cursor', btn(t('cursor'), cursor, 'option', 'cursor')),
      hint(t('helpTargets')),
    ),
  });
}

export function rateFields(app: Panel, item: { button: Button | null; intervalMs: number | null }) {
  const { t } = app;
  const type = select<Button | ''>(
    'edit-button',
    t('button'),
    item.button ?? '',
    [['', t('inherit')], ...buttons.map((k) => [k, t(k)] as const)],
    (v) => {
      item.button = v || null;
    },
  );
  const ms = numeric(
    'edit-ms',
    t('interval'),
    item.intervalMs ?? app.profile.intervalMs,
    1000 / __FASTEST__,
    LIMITS.interval,
    'any',
  );
  const wrap = formField(t('interval') + ' · ms', ms);
  wrap.hidden = ms.disabled = item.intervalMs === null;
  const timing = select<'standard' | 'custom'>(
    'timing',
    t('interval'),
    item.intervalMs === null ? 'standard' : 'custom',
    [
      ['standard', t('inherit')],
      ['custom', t('custom')],
    ],
    (v) => {
      ms.disabled = wrap.hidden = v === 'standard';
    },
  );
  return {
    body: el(
      'div',
      'stack tight',
      grid(formField(t('button'), type), formField(t('interval'), timing)),
      wrap,
    ),
    save: () => {
      item.intervalMs = ms.disabled ? null : ms.valueAsNumber;
    },
  };
}

function editTarget(app: Popup, index: number) {
  const { t } = app;
  const { targets } = track(app);
  const old = targets[index];
  if (!old) return;
  const item = structuredClone(old);
  const fields = rateFields(app, item);
  const body = el(
    'div',
    'stack',
    btn(t('repick'), () => pickMenu(app, item.id), 'outline', 'aim'),
  );
  let savePosition = () => {};
  if (item.spec.kind === 'point') {
    const pos = item.spec;
    const x = numeric('x', 'X', pos.x, -LIMITS.coordinate, LIMITS.coordinate);
    const y = numeric('y', 'Y', pos.y, -LIMITS.coordinate, LIMITS.coordinate);
    body.append(grid(formField('X', x), formField('Y', y)));
    savePosition = () => {
      pos.x = x.valueAsNumber;
      pos.y = y.valueAsNumber;
    };
  }
  body.append(fields.body);
  app.modal({
    title: t('editTarget') + ' ' + (index + 1),
    body,
    submit: () => {
      fields.save();
      savePosition();
      app.edit(() => {
        targets[index] = item;
      });
      if (app.status) app.act({ op: 'clear' });
    },
  });
}

// Keep the editor position local to this array and popup. A long imported
// track should never require thousands of DOM rows to edit its last step.
const pageSize = 50;
const listPositions = new WeakMap<unknown[], number>();
const firstOnPage = (index: number) => Math.floor(index / pageSize) * pageSize;

/** Opens a list at this item the next time that it is drawn. */
export function reveal(items: unknown[], index: number) {
  listPositions.set(items, firstOnPage(index));
}

export function move<T>(items: T[], index: number, direction: 1 | -1) {
  const dest = index + direction;
  const first = items[index],
    second = items[dest];
  if (first === undefined || second === undefined) return;
  items[dest] = first;
  items[index] = second;
  listPositions.set(items, firstOnPage(dest));
}

export function row<T>(
  app: Panel,
  items: T[],
  index: number,
  title: string,
  description: string,
  symbol: Icon,
  edit: () => void,
  remove: () => void,
) {
  const { t } = app;
  const order = index + 1;
  const moveRow = (direction: 1 | -1) => {
    const changed = app.edit(() => move(items, index, direction));
    if (!changed) return;
    const dest = order + direction;
    const kind = direction === 1 ? 'down-' : 'up-';
    const button = document.getElementById(kind + dest);
    const focus =
      button instanceof HTMLButtonElement && !button.disabled
        ? button
        : document.getElementById('edit-' + dest);
    focus?.focus();
  };
  const up = identify(
    'up-' + order,
    tool(t('up') + ' ' + order, () => moveRow(-1), 'up'),
  );
  const down = identify(
    'down-' + order,
    tool(t('down') + ' ' + order, () => moveRow(1), 'down'),
  );
  up.disabled = index === 0;
  down.disabled = index === items.length - 1;
  const editButton = identify('edit-' + order, btn(title, edit, 'edit-row'));
  editButton.replaceChildren(
    el('span', 'num', String(order)),
    icon(symbol),
    el('span', 'entry', el('b', '', title), el('small', '', description)),
  );
  editButton.title = t('edit') + ' ' + order;
  return el(
    'div',
    'list-row',
    editButton,
    up,
    down,
    tool(t('remove') + ' ' + order, remove, 'trash', 'delete'),
  );
}

export function paged(app: Panel, items: unknown[], render: (i: number) => HTMLElement) {
  const count = items.length;
  const list = el('div', 'list');
  const start = Math.min(listPositions.get(items) ?? 0, firstOnPage(Math.max(0, count - 1)));
  listPositions.set(items, start);
  for (let i = start; i < Math.min(start + pageSize, count); i++) list.append(render(i));
  if (count <= pageSize) return list;
  const ranges = Array.from({ length: Math.ceil(count / pageSize) }, (_, i) => {
    const from = i * pageSize;
    return [
      String(from),
      from + 1 + '–' + Math.min(count, from + pageSize) + ' / ' + count,
    ] as const;
  });
  const control = select('list-range', app.t('listRange'), String(start), ranges, (value) => {
    listPositions.set(items, Number(value));
    app.draw(true);
    const scroll = document.getElementById('list-range')?.closest('.scroll');
    if (scroll) scroll.scrollTop = 0;
  });
  return el(
    'div',
    'paged-list',
    el('label', 'range-bar', el('span', 'caption', app.t('listRange')), control),
    list,
  );
}

export function targetList(app: Popup) {
  const { t } = app;
  const { targets, sequence } = track(app);
  const list = paged(app, targets, (i) => {
    const target = targets[i];
    requireThat(target);
    const name = targetName(app, target);
    const details = [
      t(target.button ?? app.profile.button),
      rounded(target.intervalMs ?? app.profile.intervalMs) + ' ms',
    ].join(' · ');
    const remove = () =>
      app.confirm(t('deleteTarget'), () => {
        app.edit(() => {
          targets.splice(i, 1);
          sequence.steps = sequence.steps.filter(
            (s) => s.kind !== 'click' || s.targetId !== target.id,
          );
        });
        if (app.status) app.act({ op: 'clear' });
      });
    return row(
      app,
      targets,
      i,
      name,
      details,
      target.spec.kind === 'cursor' ? 'cursor' : 'aim',
      () => editTarget(app, i),
      remove,
    );
  });
  const add = identify(
    'add-target',
    btn(t('addTarget'), () => pickMenu(app, null), 'primary', 'plus'),
  );
  add.disabled = targets.length >= LIMITS.targets;
  const panel = el(
    'fieldset',
    'stack',
    add,
    hint(t('targetHelp')),
    targets.length ? list : el('p', 'empty', t('emptyTargets')),
  );
  panel.disabled = app.busy;
  return el('section', 'scroll padded', panel);
}

function editStep(app: Popup, index: number, kind?: 'wait' | 'click') {
  const { t } = app;
  const { sequence, targets } = track(app);
  const first = targets[0];
  if (kind === 'click' && !first) {
    app.go('targets');
    return;
  }
  const old = sequence.steps[index];
  const step: Step = old
    ? structuredClone(old)
    : kind === 'wait'
      ? { kind, ms: 500 }
      : { kind: 'click', targetId: first?.id ?? '', button: null, intervalMs: null, repeat: 1 };
  const title = old
    ? t('editStep') + ' ' + (index + 1)
    : t(kind === 'wait' ? 'addWait' : 'addClick');
  const save = () =>
    app.edit(() => {
      sequence.steps[index] = step;
      listPositions.set(sequence.steps, firstOnPage(index));
    });
  if (step.kind === 'wait') {
    const ms = numeric('wait', t('wait'), step.ms, 1, LIMITS.interval);
    app.modal({
      title,
      body: formField(t('wait') + ' · ms', ms),
      submit: () => {
        step.ms = ms.valueAsNumber;
        save();
      },
    });
    return;
  }
  const target = select(
    'step-target',
    t('target'),
    step.targetId,
    targets.map((a, i) => [a.id, i + 1 + ' · ' + targetName(app, a)]),
    (v) => {
      step.targetId = v;
    },
  );
  const repetitions = numeric('repeat-step', t('repeatStep'), step.repeat, 1, LIMITS.repeats);
  const overrides = rateFields(app, step);
  app.modal({
    title,
    body: el(
      'div',
      'stack tight',
      formField(t('target'), target),
      overrides.body,
      formField(t('repeatStep'), repetitions),
    ),
    submit: () => {
      overrides.save();
      step.repeat = repetitions.valueAsNumber;
      save();
    },
  });
}

export function loopSettings(app: Panel, sequence: Sequence) {
  const { t } = app;
  const kind = sequence.loops === 0 ? 'infinite' : sequence.loops === 1 ? 'once' : 'times';
  const options = select<'once' | 'times' | 'infinite'>(
    'loops',
    t('loops'),
    kind,
    [
      ['once', t('once')],
      ['times', t('times')],
      ['infinite', t('infinite')],
    ],
    (value) =>
      app.edit(() => {
        sequence.loops = value === 'once' ? 1 : value === 'infinite' ? 0 : 2;
      }),
    'repeat',
  );
  const count =
    kind === 'times'
      ? app.number(numeric('loop-count', t('times'), sequence.loops, 1, LIMITS.repeats), (v) => {
          sequence.loops = v;
        })
      : null;
  return group(
    options,
    count,
    btn(t('targets'), () => app.go('targets'), 'outline compact', 'aim'),
  );
}

function macroSettings(app: Popup, m: Macro) {
  const { profile: p, t } = app;
  const choose = select(
    'macro-list',
    t('chooseMacro'),
    m.id,
    p.macros.map((a) => [a.id, a.name]),
    (v) =>
      app.edit(() => {
        p.macroId = v;
      }),
    'macro',
  );
  const rename = () => {
    const name = textInput(t('name'), m.name);
    app.modal({
      title: t('rename'),
      body: formField(t('name'), name),
      submit: () => {
        const value = name.value.trim();
        checkName(value);
        app.edit(() => {
          m.name = value;
        });
      },
    });
  };
  const remove = () =>
    app.confirm(t('deleteMacro'), () =>
      app.edit(() => {
        p.macros = p.macros.filter((a) => a !== m);
        p.macroId = p.macros[0]?.id ?? null;
      }),
    );
  return group(
    choose,
    tool(t('rename'), rename, 'edit'),
    tool(t('remove'), remove, 'trash', 'delete'),
    tool(t('newRecording'), () => app.act({ op: 'record' }), 'macro', 'record'),
  );
}

export function trackEditor(app: Popup) {
  const { profile: p, t } = app;
  const m = selectedMacro(app);
  if (p.mode === 'macro' && !m) {
    const record = identify(
      'record',
      btn(t('record'), () => app.act({ op: 'record' }), 'primary', 'macro'),
    );
    record.disabled = !app.canRun;
    return el(
      'div',
      'empty-recording',
      el('div', 'empty-graphic', icon('macro', 34)),
      el('h2', '', t('noMacros')),
      hint(t('macroHelp')),
      record,
    );
  }
  const { targets, sequence } = track(app);
  const { steps } = sequence;
  const addClick = identify(
    'add-click',
    btn(t('addClick'), () => editStep(app, steps.length, 'click'), 'outline compact', 'plus'),
  );
  const addWait = identify(
    'add-wait',
    btn(t('addWait'), () => editStep(app, steps.length, 'wait'), 'outline compact', 'clock'),
  );
  addClick.disabled = addWait.disabled = steps.length >= LIMITS.steps;
  const list = paged(app, steps, (index) => {
    const item = steps[index];
    requireThat(item);
    const target = item.kind === 'click' ? targets.findIndex((t) => t.id === item.targetId) : -1;
    const type =
      item.kind === 'click' ? (item.button ?? targets[target]?.button ?? p.button) : null;
    const title = type ? t(type) + ' · ' + (target + 1) : t('wait');
    const desc =
      item.kind === 'wait'
        ? item.ms + ' ms'
        : '×' +
          item.repeat +
          '  ·  ' +
          rounded(item.intervalMs ?? targets[target]?.intervalMs ?? p.intervalMs) +
          ' ms';
    return row(
      app,
      steps,
      index,
      title,
      desc,
      item.kind === 'wait' ? 'clock' : 'click',
      () => editStep(app, index),
      () => {
        if (!app.edit(() => steps.splice(index, 1))) return;
        // Not the next Delete button. A held key would clear row after row.
        const next = document.getElementById('edit-' + Math.min(index + 1, steps.length));
        (next ?? document.getElementById('add-click'))?.focus();
      },
    );
  });
  return el(
    'div',
    'track stack tight',
    m && macroSettings(app, m),
    loopSettings(app, sequence),
    grid(addClick, addWait),
    el(
      'div',
      'scroll steps',
      steps.length
        ? list
        : el(
            'div',
            'empty',
            icon('sequence', 28),
            el('h2', '', t('noSteps')),
            hint(t('startSequence')),
          ),
    ),
  );
}
