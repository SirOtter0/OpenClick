// The steps of a sequence. Each one has a dialog of its own.
import { LIMITS, uid } from '../../../src/core/model';
import type { Button } from '../../../src/core/model';
import { el, numeric, rounded } from '../../../src/ui/dom';
import type { App } from './app';
import { newTarget } from './model';
import type { Click, Step, Target, Wait } from './model';
import { big, fill, item, names, round, row, stepper } from './parts';
import type { Page } from './parts';
import { mouse, picture } from './pictures';
import { kindsOf, timing } from './targets';
import type { Own } from './targets';
import { sentence, some } from './words';

/** The steps of the profile, one after another. */
export function steps(app: App): Page {
  const { t, profile: p } = app;
  const { steps } = p.sequence;
  const tools = { up: t('up'), down: t('down'), remove: t('remove') };
  const rows = steps.map((step, i) => {
    const [title, detail, art] = describe(app, step);
    const remove = () => {
      app.edit(() => steps.splice(i, 1));
      // Not the next Delete button. A held key would clear row after row.
      const next = document.getElementById('edit-' + Math.min(i + 1, steps.length));
      (next ?? document.getElementById('add-click'))?.focus();
    };
    const open = () => editStep(app, i, structuredClone(step));
    const move = (to: number) => app.move(steps, i, to);
    return row(i, steps.length, art, title, detail, tools, open, move, remove);
  });
  const click = big('add-click', t('steps.click'), mouse(null, 34), () => addClick(app));
  const wait = round('add-wait', t('steps.wait'), picture('glass', 28), () =>
    editStep(app, steps.length, { kind: 'wait', ms: 500 }),
  );
  click.disabled = wait.disabled = steps.length >= LIMITS.steps;
  return { body: rows, dock: [false, click, wait] };
}

/** The target of a step. At the pointer it has none. */
function targetOf({ profile: p }: App, step: Click, targets = p.targets): Target | undefined {
  if (p.at === 'pointer') return undefined;
  return targets.find(({ id }) => id === step.targetId) ?? targets[0];
}

/** "3 clicks" and "A button in Google Chrome (2)". Only what is not the same everywhere is worth
 *  a word. */
function describe(app: App, step: Step): [title: string, detail: string, art: Node] {
  const { locale, profile: p } = app;
  if (step.kind === 'wait')
    return [some(locale, 'step.wait', step.ms / 1000), '', picture('glass')];
  const target = targetOf(app, step);
  const button = step.button ?? target?.button ?? p.button;
  const detail = [
    target && p.targets.length > 1 && sentence(nameIn(app, p.targets, target, button)),
    step.intervalMs !== null && app.rate(step.intervalMs),
  ];
  const title = some(locale, `step.${button}`, step.repeat);
  return [title, detail.filter(Boolean).join(', '), mouse(button, 21)];
}

/** With several targets their numbers tell them apart. */
function nameIn(app: App, targets: Target[], target: Target, button: Button) {
  const name = app.nameOf(target, button);
  return targets.length > 1 ? `${name} (${targets.indexOf(target) + 1})` : name;
}

function addClick(app: App) {
  const { targets, sequence, at } = app.profile;
  const step: Click = { kind: 'click', targetId: null, button: null, intervalMs: null, repeat: 1 };
  const [first] = targets;
  if (first) step.targetId = first.id;
  if (first || at === 'pointer') editStep(app, sequence.steps.length, step);
  else elsewhere(app, sequence.steps.length, step);
}
/** The step gets a new target. If the person gives up, it keeps the one that it had. */
function elsewhere(app: App, at: number, step: Click, old?: Target) {
  const id = uid();
  app.choose(id, step.button ?? app.profile.button, 'auto', (place) => {
    if (place) editStep(app, at, { ...step, targetId: id }, newTarget(id, place));
    else if (step.targetId) editStep(app, at, step, old);
  });
}

/** Changes a step, or adds one. Nothing counts before the person saves it, and neither does a
 *  target that was chosen just for this step. */
function editStep(app: App, at: number, step: Step, fresh?: Target) {
  const { t, profile: p } = app;
  const { sequence } = p;
  const number = String(at + 1);
  const added = t(step.kind === 'wait' ? 'steps.wait' : 'steps.click');
  const title = at < sequence.steps.length ? t('step.title', { at: number }) : added;
  const body = el('div', 'set list');
  const targets = fresh ? [...p.targets, fresh] : p.targets;
  const draw = () => {
    if (step.kind === 'wait') {
      fill(body, [pause(app, step)]);
      return;
    }
    const other = () => {
      app.close();
      elsewhere(app, at, step, fresh);
    };
    fill(body, clicking(app, step, targets, draw, other));
  };
  draw();
  app.modal({
    title,
    body,
    submit: () =>
      app.edit(
        () => {
          if (fresh && step.kind === 'click' && step.targetId === fresh.id) p.targets.push(fresh);
          sequence.steps[at] = step;
        },
        true,
        'edit-' + number,
      ),
  });
}

function pause(app: App, step: Wait) {
  const { t } = app;
  const seconds = rounded(step.ms / 1000);
  const field = numeric('wait', t('wait'), seconds, 0.001, LIMITS.interval / 1000, 'any');
  app.draft(field, (value) => {
    step.ms = Math.round(value * 1000);
  });
  return stepper(field, [t('decrease'), t('increase')], { unit: 's' });
}

function clicking(app: App, step: Click, targets: Target[], draw: () => void, other: () => void) {
  const { t, profile: p } = app;
  const target = targetOf(app, step, targets);
  const usual = target?.button ?? p.button;
  const usualMs = target?.intervalMs ?? p.intervalMs;
  const change = (values: Partial<Own>) => {
    Object.assign(step, values);
    draw();
  };
  const options = targets.map((one) => {
    const button = step.button ?? one.button ?? p.button;
    return [one.id, sentence(nameIn(app, targets, one, button))] as const;
  });
  if (p.targets.length < LIMITS.targets) options.push(['new', t('target.new')]);
  const where = names('step-target', t('target'), target?.id ?? '', options, (id) => {
    if (id === 'new') {
      other();
      return;
    }
    step.targetId = id;
    draw();
  });
  const repeat = numeric('repeat-step', t('repeatStep'), step.repeat, 1, LIMITS.repeats, '1');
  app.draft(repeat, (value) => {
    step.repeat = value;
  });
  return [
    kindsOf(app, step, usual, usualMs, change),
    stepper(repeat, [t('decrease'), t('increase')], { before: '×' }),
    p.at === 'targets' && item(picture('window'), '', where),
    ...timing(app, step, usualMs, change, app.draft),
  ];
}
