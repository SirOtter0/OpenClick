// What Rust keeps in its file and tells about a run, and what the panel makes of it.
import type { Snapshot } from '../../../src/core/engine';
import { uid } from '../../../src/core/model';
import type { Button, Limit, Locale, Sequence, Theme, Unit } from '../../../src/core/model';
import programs from '../../shared/programs.json';
import own from '../../shared/words.json';
import { say } from './words';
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
export interface Profile {
  id: string;
  name: string;
  mode: 'click' | 'sequence';
  intervalMs: number;
  unit: Unit;
  button: Button;
  limit: Limit;
  delayMs: number;
  targets: Target[];
  sequence: Sequence;
}
export interface Library {
  schema: 1;
  active: string;
  profiles: Profile[];
  theme: Theme;
  language: Locale | 'auto';
  keys: { stop: string; toggle: string | null };
  told: boolean;
}

/** What the person may do with the window, the strictest last. */
const advices = ['free', 'edge', 'part', 'point'] as const;
export type Advice = (typeof advices)[number];
export interface Fact {
  id: string;
  method: 'press' | 'point';
  /** There is another way to click it. */
  other: boolean;
  advice: Advice;
  /** It was found since OpenClick was opened. */
  bound: boolean;
}

export type Report = { stats: Snapshot } & (
  | { phase: 'running'; why?: never }
  | { phase: 'waiting'; why: 'sight' | 'edge' | 'gone' | 'silent' }
  | { phase: 'paused'; why: 'person' | 'resized' | 'slept' }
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

/** Programs join double clicks that come faster into one long chain. */
export function paced(button: Button, intervalMs: number): number {
  return button === 'double' ? Math.max(intervalMs, 700) : intervalMs;
}

/** The targets that a run clicks. */
export function used({ mode, targets, sequence }: Profile): Target[] {
  if (mode === 'click') return targets;
  const clicked = new Set(sequence.steps.map((step) => step.kind === 'click' && step.targetId));
  return targets.filter((target) => clicked.has(target.id));
}

export function programName(program: string): string {
  const known: Readonly<Record<string, string>> = programs;
  return known[program.toLowerCase()] ?? program.replace(/(?<=.)\.exe$/i, '');
}

export function nameOf(locale: Locale, { place }: Target, method: Fact['method']): string {
  const { control, point } = place;
  const kind = 'kind.' + control?.type;
  const what =
    method === 'press' && control
      ? say(locale, kind in own ? (kind as Word) : 'kind.control')
      : point.x + ', ' + point.y;
  return programName(place.program) + ' · ' + what;
}

export function strictest(facts: Fact[], ids: string[]): Advice | null {
  const found = facts.filter(({ id }) => ids.includes(id)).map(({ advice }) => advice);
  return advices.findLast((advice) => found.includes(advice)) ?? null;
}

/** What the parts of the extension read. A run that waits has its own words here. */
export function view(report: Report | null) {
  if (!report) return null;
  const stats = { ...report.stats, awaiting: false };
  return { stats, tool: 'none', recorded: 0, backgroundId: null };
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

/** The answer of Try. `none` says that no way is left. */
export interface Tried {
  outcome: 'sent' | 'skipped' | Extract<Report, { phase: 'waiting' }>['why'] | EndOfTry | 'none';
  another: boolean;
}
type EndOfTry = 'closed' | 'failed';

export interface Line {
  word: Word;
  tone: 'good' | 'info' | 'warn';
  /** Leave out the state before the colon. */
  bare?: true;
  /** What the button in the line says. */
  ask?: 'try.another' | 'try.nothing';
}

/** The one line below the target. */
export function lineOf(
  report: Report | null,
  tried: Tried | null,
  advice: Advice | null,
): Line | null {
  if (report?.phase === 'waiting') return { word: `wait.${report.why}`, tone: 'warn' };
  if (report?.phase === 'paused' && report.why !== 'person')
    return { word: `pause.${report.why}`, tone: 'warn' };
  if (report?.phase === 'ended' && report.why !== 'person') {
    const well = report.why === 'limit' || report.why === 'done';
    return { word: `end.${report.why}`, tone: well ? 'good' : 'warn' };
  }
  if (tried) return answer(tried);
  return advice && { word: `advice.${advice}`, tone: advice === 'free' ? 'good' : 'info' };
}

function answer({ outcome, another }: Tried): Line {
  switch (outcome) {
    case 'sent':
      return { word: 'try.sent', tone: 'good', ask: another ? 'try.another' : 'try.nothing' };
    case 'skipped':
    case 'none':
      return { word: `try.${outcome}`, tone: 'warn' };
    case 'closed':
    case 'failed':
      return { word: `end.${outcome}`, tone: 'warn', bare: true };
    default:
      return { word: `wait.${outcome}`, tone: 'warn', bare: true };
  }
}

/** "Waiting: the program does not answer." without the state. */
export function bare(text: string): string {
  const rest = text.slice(text.indexOf(': ') + 2);
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}
