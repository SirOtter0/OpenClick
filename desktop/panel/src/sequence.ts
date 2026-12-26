// The steps of a sequence. Each one is a sentence too, with a dialog of its own.
import { LIMITS, uid } from '../../../src/core/model';
import type { Button, Step } from '../../../src/core/model';
import { el, numeric, rounded } from '../../../src/ui/dom';
import type { App } from './app';
import { newTarget } from './model';
import type { Target } from './model';
import { big, choice, line, measured, quiet, row } from './parts';
import type { Page } from './parts';
import { timing, verbOf } from './targets';
import type { Own } from './targets';
import { counted, sentence, some } from './words';

type Click = Extract<Step, { kind: 'click' }>;
type Wait = Extract<Step, { kind: 'wait' }>;

/** The steps of the profile, one after another. */
export function steps(app: App): Page {
  const { t, profile: p } = app;
  const { steps } = p.sequence;
  const tools = { up: t('up'), down: t('down'), remove: t('remove') };
  const rows = steps.map((step, i) => {
    const [title, detail] = describe(app, step);
    const remove = () => {
      app.edit(() => steps.splice(i, 1));
      // Not the next Delete button. A held key would clear row after row.
      const next = document.getElementById('edit-' + Math.min(i + 1, steps.length));
      (next ?? document.getElementById('add-click'))?.focus();
    };
    const open = () => editStep(app, i, structuredClone(step));
    return row(i, steps.length, title, detail, tools, open, (to) => app.move(steps, i, to), remove);
  });
  const click = big('add-click', t('steps.click'), () => addClick(app));
  const wait = quiet('add-wait', t('steps.wait'), () =>
    editStep(app, steps.length, { kind: 'wait', ms: 500 }),
  );
  click.disabled = wait.disabled = steps.length >= LIMITS.steps;
  return { body: rows, buttons: [click, wait] };
}

/** "3 clicks" and "A button in Google Chrome (2)". Only a speed of its own is worth a word. */
function describe(app: App, step: Step): [title: string, detail: string] {
  const { locale, profile: p } = app;
  if (step.kind === 'wait') return [some(locale, 'step.wait', step.ms / 1000).full, ''];
  const target = p.targets.find(({ id }) => id === step.targetId);
  const button = step.button ?? target?.button ?? p.button;
  const name = target ? sentence(nameIn(app, p.targets, target, button)) : '';
  const rate = step.intervalMs === null ? '' : ', ' + app.rate(step.intervalMs).full;
  return [some(locale, `step.${button}`, step.repeat).full, name + rate];
}

/** With several targets their numbers tell them apart. */
function nameIn(app: App, targets: Target[], target: Target, button: Button) {
  const name = app.nameOf(target, button);
  return targets.length > 1 ? `${name} (${targets.indexOf(target) + 1})` : name;
}

function addClick(app: App) {
  const { targets, sequence } = app.profile;
  const at = sequence.steps.length;
  const step: Click = { kind: 'click', targetId: '', button: null, intervalMs: null, repeat: 1 };
  const [first] = targets;
  if (first) editStep(app, at, { ...step, targetId: first.id });
  else elsewhere(app, at, step);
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
  const body = el('div', 'say');
  const targets = fresh ? [...p.targets, fresh] : p.targets;
  const draw = () => {
    const held = body.contains(document.activeElement) ? document.activeElement?.id : '';
    const lines =
      step.kind === 'wait'
        ? [line(pause(app, step))]
        : clicking(app, step, targets, draw, () => {
            app.close();
            elsewhere(app, at, step, fresh);
          });
    body.replaceChildren(...lines);
    if (held) document.getElementById(held)?.focus();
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
  const seconds = rounded(step.ms / 1000);
  const field = numeric('wait', app.t('wait'), seconds, 0.001, LIMITS.interval / 1000, 'any');
  app.draft(field, (value) => {
    step.ms = Math.round(value * 1000);
  });
  return measured(field, () => counted(app.locale, 'step.wait', step.ms / 1000));
}

function clicking(app: App, step: Click, targets: Target[], draw: () => void, other: () => void) {
  const { t, locale, profile: p } = app;
  const target = targets.find(({ id }) => id === step.targetId);
  const usual = target?.button ?? p.button;
  const usualMs = target?.intervalMs ?? p.intervalMs;
  const change = (values: Partial<Own>) => {
    Object.assign(step, values);
    draw();
  };
  const where = choice({
    id: 'step-target',
    title: t('target'),
    value: step.targetId,
    options: [
      ...targets.map(({ id }) => id),
      ...(p.targets.length < LIMITS.targets ? ['new'] : []),
    ],
    say: (id) => {
      const one = targets.find((target) => target.id === id);
      return one
        ? nameIn(app, targets, one, step.button ?? one.button ?? p.button)
        : t('target.new');
    },
    run: (id) => {
      if (id === 'new') {
        other();
        return;
      }
      step.targetId = id;
      draw();
    },
    lead: t('at', { target: '' }),
  });
  const repeat = numeric('repeat-step', t('repeatStep'), step.repeat, 1, LIMITS.repeats, '1');
  app.draft(repeat, (value) => {
    step.repeat = value;
  });
  return [
    line(verbOf(app, step, usual, usualMs, change)),
    line(where),
    line(measured(repeat, () => counted(locale, 'loops.times', step.repeat))),
    line(timing(app, step, usualMs, change, app.draft)),
  ];
}
