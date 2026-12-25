// The extension and the Windows program must keep the same beats. This test plays the
// engine of the extension with a made-up clock and compares what it did with
// shared/cases.json, which the engine in Rust then has to repeat.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { Scheduler } from '../../../src/core/clock';
import { ClickEngine } from '../../../src/core/engine';
import type { Snapshot } from '../../../src/core/engine';
import type { Button, Limit, Profile, Step } from '../../../src/core/model';
import { FakeClock } from '../../../tests/fake-clock';

const FILE = join(import.meta.dirname, '../../shared/cases.json');
const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const START = 5000;

type Act = 'pause' | 'resume' | 'reset' | 'snapshot';
type Event =
  | ['click', due: number, now: number, done: number, target: number, button: Button]
  | ['wait' | 'end', due: number, now: number]
  | ['pause' | 'resume' | 'reset', now: number]
  | ['snapshot', now: number, stats: Snapshot];
interface Setup {
  mode?: 'click' | 'sequence';
  intervalMs?: number;
  button?: Button;
  limit?: Limit;
  delayMs?: number;
  targets?: { id: string; button: Button | null; intervalMs: number | null }[];
  sequence?: { steps: Step[]; loops: number };
}
interface Scene {
  name: string;
  setup: Setup;
  late?: number[]; // By how much each timer is late, in turn.
  cost?: number[]; // How long each click takes, in turn.
  acts?: [at: number, act: Act][];
  until: number;
}

const target = (id: string, button: Button | null = null, intervalMs: number | null = null) => ({
  id,
  button,
  intervalMs,
});
const click = (targetId: string, repeat = 1, intervalMs: number | null = null): Step => ({
  kind: 'click',
  targetId,
  button: null,
  intervalMs,
  repeat,
});

const scenes: Scene[] = [
  { name: 'ten a second', setup: { intervalMs: 100 }, cost: [1.5], until: 1550 },
  { name: 'seven a second', setup: { intervalMs: 1000 / 7 }, cost: [0.25], until: 2000 },
  {
    name: 'a hundred a second with late timers',
    setup: { intervalMs: 10 },
    late: [0, 3, 1, 14, 2, 0.4, 7],
    cost: [0.7],
    until: 600,
  },
  {
    name: 'one stall drops clicks instead of catching up',
    setup: { intervalMs: 50 },
    late: [0, 0, 0, 250, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    until: 900,
  },
  {
    name: 'a click that takes longer than its interval',
    setup: { intervalMs: 20 },
    cost: [35],
    until: 500,
  },
  {
    name: 'five clicks',
    setup: { intervalMs: 100, button: 'double', limit: { kind: 'count', value: 5 } },
    acts: [[250, 'snapshot']],
    until: 1000,
  },
  {
    name: 'one second',
    setup: { intervalMs: 300, limit: { kind: 'duration', value: 1000 } },
    acts: [[700, 'snapshot']],
    until: 1500,
  },
  {
    name: 'a delay of half a second',
    setup: { intervalMs: 100, delayMs: 500 },
    acts: [[200, 'snapshot']],
    until: 850,
  },
  {
    name: 'two targets with their own speed and button',
    setup: { intervalMs: 100, targets: [target(A), target(B, 'right', 40)] },
    until: 800,
  },
  {
    name: 'a sequence with a wait, twice',
    setup: {
      mode: 'sequence',
      targets: [target(A, 'middle'), target(B)],
      sequence: { steps: [click(A, 3, 60), { kind: 'wait', ms: 250 }, click(B)], loops: 2 },
    },
    cost: [2.5],
    acts: [[300, 'snapshot']],
    until: 2000,
  },
  {
    name: 'a sequence that begins with a wait and never ends',
    setup: {
      mode: 'sequence',
      sequence: { steps: [{ kind: 'wait', ms: 120 }, click(A, 2)], loops: 0 },
    },
    until: 900,
  },
  {
    name: 'a pause',
    setup: { intervalMs: 100, limit: { kind: 'duration', value: 700 } },
    acts: [
      [230, 'pause'],
      [900, 'snapshot'],
      [1400, 'resume'],
    ],
    until: 2500,
  },
  {
    name: 'a reset of the counter',
    setup: { intervalMs: 100, limit: { kind: 'count', value: 8 } },
    acts: [
      [350, 'reset'],
      [420, 'snapshot'],
    ],
    until: 1200,
  },
];

function complete(setup: Setup) {
  return {
    mode: setup.mode ?? 'click',
    intervalMs: setup.intervalMs ?? 100,
    button: setup.button ?? 'left',
    limit: setup.limit ?? { kind: 'infinite' },
    delayMs: setup.delayMs ?? 0,
    targets: setup.targets ?? [target(A)],
    sequence: setup.sequence ?? { steps: [], loops: 1 },
  } as const;
}

function play(scene: Scene): Event[] {
  const events: Event[] = [];
  const clock = new FakeClock();
  clock.time = START;
  const inTurn = (values: number[] = [0]) => {
    let turn = 0;
    return () => values[turn++ % values.length] ?? 0;
  };
  const late = inTurn(scene.late);
  const cost = inTurn(scene.cost);
  const after = clock.after;
  clock.after = (ms, run) => after(ms + late(), run);

  const setup = complete(scene.setup);
  const profile: Profile = {
    id: A,
    name: 'Case',
    unit: 'ms',
    pick: 'point',
    markers: false,
    macros: [],
    macroId: null,
    ...setup,
    targets: setup.targets.map((t) => ({ ...t, spec: { kind: 'cursor' } })),
  };
  let sent: [target: number, button: Button] | null = null;
  const engine = new ClickEngine(clock, (action) => {
    sent = [profile.targets.findIndex((t) => t.id === action.target.id), action.button];
    clock.time += cost();
    return action.button === 'double' ? 2 : 1;
  });
  const at = Scheduler.prototype.at;
  vi.spyOn(Scheduler.prototype, 'at').mockImplementation(function (this: Scheduler, due, run) {
    at.call(this, due, () => {
      const now = clock.time;
      sent = null;
      run();
      if (sent) events.push(['click', due, now, clock.time, ...(sent as [number, Button])]);
      else events.push([engine.active ? 'wait' : 'end', due, now]);
    });
  });

  const acts = [...(scene.acts ?? []), [scene.until, 'snapshot'] as [number, Act]];
  engine.start(profile);
  for (const [when, act] of acts) {
    clock.advance(START + when - clock.time);
    if (act === 'snapshot') events.push([act, clock.time, engine.snapshot()]);
    else {
      engine[act]();
      events.push([act, clock.time]);
    }
  }
  vi.restoreAllMocks();
  return events;
}

/** One line for each event, so that a change shows where the beats differ. */
function write(cases: unknown[]): string {
  const lines = (cases as { name: string; profile: unknown; events: Event[] }[]).map(
    ({ name, profile, events }) =>
      `  {\n    "name": ${JSON.stringify(name)},\n    "profile": ${JSON.stringify(profile)},\n` +
      `    "start": ${START},\n    "events": [\n` +
      events.map((event) => `      ${JSON.stringify(event)}`).join(',\n') +
      '\n    ]\n  }',
  );
  return `[\n${lines.join(',\n')}\n]\n`;
}

test('the engine of the extension plays the shared cases', () => {
  const cases = scenes.map((scene) => ({
    name: scene.name,
    profile: complete(scene.setup),
    events: play(scene),
  }));
  if (process.env.UPDATE_CASES) writeFileSync(FILE, write(cases));
  expect(write(cases)).toBe(readFileSync(FILE, 'utf8'));
});
