import { LIMITS, requireThat } from '../../../src/core/model';
import type { Step } from '../../../src/core/model';
import {
  btn,
  el,
  formField,
  grid,
  hint,
  icon,
  identify,
  numeric,
  rounded,
  select,
} from '../../../src/ui/dom';
import type { Icon } from '../../../src/ui/dom';
import { loopSettings, paged, rateFields, reveal, row } from '../../../src/ui/tracks';
import type { App } from './app';
import { nameOf } from './model';
import { slowed } from './targets';

/** The steps of the profile, one after another. */
export function sequence(app: App) {
  const { t, profile: p } = app;
  const { steps } = p.sequence;
  const add = (kind: Step['kind'], word: 'addClick' | 'addWait', symbol: Icon) => {
    const button = btn(t(word), () => editStep(app, steps.length, kind), 'outline compact', symbol);
    button.disabled = steps.length >= LIMITS.steps;
    return identify('add-' + kind, button);
  };
  const list = paged(app, steps, (index) => {
    const step = steps[index];
    requireThat(step);
    const [title, details] = describe(app, step);
    const remove = () => {
      app.edit(() => steps.splice(index, 1));
      // Not the next Delete button. A held key would clear row after row.
      const next = document.getElementById('edit-' + Math.min(index + 1, steps.length));
      (next ?? document.getElementById('add-click'))?.focus();
    };
    const symbol = step.kind === 'wait' ? 'clock' : 'click';
    return row(app, steps, index, title, details, symbol, () => editStep(app, index), remove);
  });
  const nothing = el(
    'div',
    'empty',
    icon('sequence', 28),
    el('h2', '', t('noSteps')),
    hint(t('startSequence')),
  );
  const buttons = grid(add('click', 'addClick', 'plus'), add('wait', 'addWait', 'clock'));
  return el(
    'div',
    'track stack tight',
    app.fields('stack tight', loopSettings(app, p.sequence), buttons),
    el('div', 'scroll steps', steps.length ? app.fields('', list) : nothing),
  );
}

function describe({ t, profile: p }: App, step: Step): [title: string, details: string] {
  if (step.kind === 'wait') return [t('wait'), step.ms + ' ms'];
  const at = p.targets.findIndex(({ id }) => id === step.targetId);
  const target = p.targets[at];
  const button = step.button ?? target?.button ?? p.button;
  const intervalMs = step.intervalMs ?? target?.intervalMs ?? p.intervalMs;
  return [t(button) + ' · ' + (at + 1), '×' + step.repeat + '  ·  ' + rounded(intervalMs) + ' ms'];
}

/** Changes a step, or adds one of this kind. */
function editStep(app: App, index: number, kind?: Step['kind']) {
  const { t, profile: p } = app;
  const { sequence, targets } = p;
  const [first] = targets;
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
      reveal(sequence.steps, index);
    });
  if (step.kind === 'wait') {
    const ms = numeric('wait', t('wait'), step.ms, 1, LIMITS.interval);
    const body = formField(t('wait') + ' · ms', ms);
    app.modal({
      title,
      body,
      submit: () => {
        step.ms = ms.valueAsNumber;
        save();
      },
    });
    return;
  }
  const { button } = step;
  const target = select(
    'step-target',
    t('target'),
    step.targetId,
    targets.map((target, i) => [
      target.id,
      i + 1 + ' · ' + nameOf(app.locale, target, app.methodOf(target)),
    ]),
    (id) => {
      step.targetId = id;
    },
  );
  const repeat = numeric('repeat-step', t('repeatStep'), step.repeat, 1, LIMITS.repeats);
  const rate = rateFields(app, step);
  const body = el(
    'div',
    'stack tight',
    formField(t('target'), target),
    rate.body,
    formField(t('repeatStep'), repeat),
  );
  app.modal({
    title,
    body,
    submit: () => {
      rate.save();
      step.repeat = repeat.valueAsNumber;
      const inherited = targets.find(({ id }) => id === step.targetId)?.intervalMs ?? p.intervalMs;
      if (step.button !== button) step.intervalMs = slowed(step, inherited);
      save();
    },
  });
}
