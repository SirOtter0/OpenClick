// What Rust keeps in its file and tells about a run, and what the panel makes of it.
import type { Snapshot } from '../../../src/core/engine';
import { uid } from '../../../src/core/model';
import type { Button, Limit, Locale, Theme, Unit } from '../../../src/core/model';
import type { Step as Beat } from '../../../src/core/model';
import { fromCps, interval, toCps } from '../../../src/core/validate';
import { rounded } from '../../../src/ui/dom';
import programs from '../../shared/programs.json';
import own from '../../shared/words.json';
import { say, sentence } from './words';
import type { Word } from './words';

export interface Place {
  program: string;
  window: { kind: string; inner: string; width: number; height: number; dpi: number };
  point: { x: number; y: number };
  control: {
    type: number;
    id: string;
    area: { x: number; y: number; width: number; height: number };
  } | null;
}
export type Way = 'auto' | 'press' | 'point';
export interface Target {
  id: string;
  place: Place;
  way: Way;
  button: Button | null;
  intervalMs: number | null;
}
/** Without a target a step clicks the first one, or where the pointer is. */
export type Click = Omit<Extract<Beat, { kind: 'click' }>, 'targetId'> & {
  targetId: string | null;
};
export type Wait = Extract<Beat, { kind: 'wait' }>;
export type Step = Click | Wait;
/** What gets the clicks. */
export type At = 'targets' | 'pointer';
export interface Profile {
  id: string;
  name: string;
  mode: 'click' | 'sequence';
  at: At;
  intervalMs: number;
  unit: Unit;
  button: Button;
  limit: Limit;
  delayMs: number;
  targets: Target[];
  sequence: { steps: Step[]; loops: number };
}
export interface Library {
  schema: 1;
  active: string;
  profiles: Profile[];
  theme: Theme;
  language: Locale | 'auto';
  keys: { stop: string; toggle: string | null };
  /** The notices that say where OpenClick is, which come once. */
  told: { clicking: boolean; waiting: boolean };
}

/** What the person may do with the window, the strictest last. */
const advices = ['free', 'part', 'point'] as const;
export type Advice = (typeof advices)[number];
export interface Fact {
  id: string;
  method: 'press' | 'point';
  /** There is another way to click it. */
  other: boolean;
  advice: Advice;
}

export type Report = { stats: Snapshot; at: At } & (
  | { phase: 'running'; why?: never }
  | { phase: 'waiting'; why: 'sight' | 'edge' | 'gone' | 'silent' | 'away' | 'administrator' }
  | { phase: 'paused'; why: 'person' | 'resized' | 'slept' | 'locked' }
  | { phase: 'ended'; why: 'person' | 'limit' | 'done' | 'closed' | 'failed' }
);

export function newTarget(id: string, place: Place): Target {
  return { id, place, way: 'auto', button: null, intervalMs: null };
}

export function newProfile(name: string): Profile {
  return {
    id: uid(),
    name,
    mode: 'click',
    at: 'targets',
    intervalMs: 100,
    unit: 'cps',
    button: 'left',
    limit: { kind: 'infinite' },
    delayMs: 0,
    targets: [],
    sequence: { steps: [], loops: 1 },
  };
}

/** What was found for a target stays with its number, so a copy needs numbers of its own. */
export function copyOf(profile: Profile, id: string, name: string): Profile {
  const copy = { ...structuredClone(profile), id, name };
  for (const target of copy.targets) {
    const old = target.id;
    target.id = uid();
    for (const step of copy.sequence.steps)
      if (step.kind === 'click' && step.targetId === old) step.targetId = target.id;
  }
  return copy;
}

/** Programs join double clicks that come much faster into one long chain. */
export function paced(button: Button, intervalMs: number): number {
  return button === 'double' ? Math.max(intervalMs, 1000) : intervalMs;
}

/** The file always has milliseconds. People read clicks a second, or seconds between clicks. */
export function rateOf(unit: Unit, intervalMs: number): number {
  return rounded(unit === 'cps' ? toCps(intervalMs) : intervalMs / 1000);
}
export function intervalOf(unit: Unit, rate: number): number {
  return unit === 'cps' ? fromCps(rate) : interval(Math.round(rate * 1e6) / 1e3);
}

/** The speeds that are easy to say, from the smallest number to the largest. */
export const scales: Readonly<Record<Unit, readonly number[]>> = {
  cps: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100],
  ms: [
    ...[0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8],
    ...[10, 15, 20, 30, 45, 60, 120, 300, 600],
  ],
};
/** Where the nearest of them is. */
export function markOf(scale: readonly number[], value: number): number {
  const away = scale.map((mark) => Math.abs(mark - value));
  return away.indexOf(Math.min(...away));
}
/** The next one up or down. */
export function along(scale: readonly number[], value: number, by: 1 | -1): number {
  const next = by > 0 ? scale.find((mark) => mark > value) : scale.findLast((mark) => mark < value);
  return next ?? scale.at(by > 0 ? -1 : 0) ?? value;
}
/** One more or one less of the first digit: 90, 100, 200. */
export function nudge(value: number, by: 1 | -1, least = 0): number {
  if (!value) return Math.max(0, by);
  const size = 10 ** Math.floor(Math.log10(value));
  const whole = rounded(value / size);
  // Below 100 come tens.
  const step = Math.max(by < 0 && whole === 1 ? size / 10 : size, least);
  const steps = rounded(value / step);
  return rounded((by > 0 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1) * step);
}

/** 2:08, or 1:02:08. */
export function clock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const [first, ...rest] = [Math.floor(total / 60) % 60, total % 60];
  const two = (n: number | undefined) => String(n).padStart(2, '0');
  return [...(hours ? [hours, two(first)] : [first]), ...rest.map(two)].join(':');
}

/** What a run does with the only target, or what the profile says for all of them. */
export function done({ button, intervalMs, targets, at }: Profile) {
  const own = at === 'targets' && targets.length === 1 ? targets[0] : undefined;
  return { button: own?.button ?? button, intervalMs: own?.intervalMs ?? intervalMs };
}

/** The targets that a run clicks. */
export function used({ mode, at, targets, sequence }: Profile): Target[] {
  if (at === 'pointer') return [];
  if (mode === 'click') return targets;
  const first = targets[0]?.id;
  const clicked = new Set(
    sequence.steps.map((step) => step.kind === 'click' && (step.targetId ?? first)),
  );
  return targets.filter((target) => clicked.has(target.id));
}
/** The shortest time between two of its clicks. */
export function quickest(profile: Profile): number {
  const { at, mode, targets, sequence, intervalMs } = profile;
  const known = at === 'pointer' ? [] : targets;
  const all = [
    ...(mode === 'click' ? known : []),
    ...(mode === 'click' ? [] : sequence.steps.filter((step) => step.kind === 'click')),
  ].map((item) => {
    if (!('targetId' in item) || item.intervalMs !== null) return item.intervalMs ?? intervalMs;
    const target = known.find(({ id }) => id === item.targetId) ?? known[0];
    return target?.intervalMs ?? intervalMs;
  });
  return all.length ? Math.min(...all) : intervalMs;
}
/** There is something to click. */
export function ready(profile: Profile): boolean {
  if (profile.at === 'targets') return used(profile).length > 0;
  return profile.mode === 'click' || profile.sequence.steps.some(({ kind }) => kind === 'click');
}
/** A step that was made without a target goes to the first one. */
export function complete({ targets, sequence }: Profile): void {
  const [first] = targets;
  if (first)
    for (const step of sequence.steps) if (step.kind === 'click') step.targetId ??= first.id;
}

export function programName(program: string): string {
  const known: Readonly<Record<string, string>> = programs;
  return known[program.toLowerCase()] ?? program.replace(/(?<=.)\.exe$/i, '');
}

/** "a button in Google Chrome" */
export function nameOf(locale: Locale, { place }: Target, method: Fact['method']): string {
  const kind = 'a.' + place.control?.type;
  const word = method === 'point' ? 'a.point' : kind in own ? (kind as Word) : 'a.control';
  const program = programName(place.program);
  return say(locale, 'target.name', { what: say(locale, word), program });
}

export function strictest(facts: Fact[], ids: string[]): Advice | null {
  const found = facts.filter(({ id }) => ids.includes(id)).map(({ advice }) => advice);
  return advices.findLast((advice) => found.includes(advice)) ?? null;
}

export function stateOf(report: Report | null) {
  switch (report?.phase) {
    case 'running':
      return 'RUNNING';
    case 'waiting':
      return 'WAITING';
    case 'paused':
      return 'PAUSED';
    default:
      return !report || report.why === 'person' ? 'IDLE' : 'ENDED';
  }
}

/** The color of the whole window: quiet, clicking, or until the person does something. */
export type Face = 'rest' | 'run' | 'wait';
export function faceOf(report: Report | null): Face {
  if (!report || report.phase === 'ended') return 'rest';
  // The pointer is only on its way to the game.
  return report.phase === 'running' || report.why === 'away' ? 'run' : 'wait';
}

/** The answer of Try. `none` says that no way is left. */
export interface Tried {
  outcome: 'sent' | 'skipped' | Extract<Report, { phase: 'waiting' }>['why'] | EndOfTry | 'none';
  another: boolean;
}
type EndOfTry = 'closed' | 'failed';

export interface Line {
  word: Word;
  /** Something did not go as the person wanted. */
  strong?: true;
  /** Leave out the state before the colon. */
  bare?: true;
  /** The whole text tells how the run goes. */
  run?: true;
  /** The person says whether the click counted. This is what the no is called. */
  ask?: 'try.another' | 'try.nothing';
  /** A shortcut, which comes before the words. */
  keys?: string;
}

/** The one line above the buttons. */
export function lineOf(
  report: Report | null,
  tried: Tried | null,
  advice: Advice | null,
): Line | null {
  if (report?.phase === 'waiting') {
    const line = { word: `wait.${report.why}`, bare: true, run: true } as const;
    return report.why === 'away' ? line : { ...line, strong: true };
  }
  if (report?.phase === 'paused' && report.why !== 'person')
    return { word: `pause.${report.why}`, strong: true, bare: true, run: true };
  if (report?.phase === 'ended' && report.why !== 'person') {
    const line = { word: `end.${report.why}`, run: true } as const;
    return report.why === 'limit' || report.why === 'done' ? line : { ...line, strong: true };
  }
  // Once it runs, nobody asks about the one click before it any more.
  if (tried && (!report || report.phase === 'ended')) return answer(tried);
  return advice && { word: `advice.${advice}` };
}

function answer({ outcome, another }: Tried): Line {
  switch (outcome) {
    case 'sent':
      return { word: 'try.sent', ask: another ? 'try.another' : 'try.nothing' };
    case 'skipped':
    case 'none':
      return { word: `try.${outcome}`, strong: true };
    case 'closed':
    case 'failed':
      return { word: `end.${outcome}`, strong: true, bare: true };
    default:
      return { word: `wait.${outcome}`, strong: true, bare: true };
  }
}

/** "Waiting: the program does not answer." without the state. */
export function bare(text: string): string {
  return sentence(text.slice(text.indexOf(': ') + 2));
}
