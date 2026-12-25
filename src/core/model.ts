export const LIMITS = {
  interval: 86_400_000, // One day. Always below the signed 32-bit timer boundary.
  duration: 7 * 86_400_000,
  actions: 1_000_000_000,
  repeats: 1_000_000,
  targets: 256,
  steps: 2_000,
  macros: 40,
  profiles: 50,
  fileBytes: 512 * 1024,
  storeBytes: 4 * 1024 * 1024,
  coordinate: 100_000_000,
  depth: 256,
} as const;

export const buttons = ['left', 'right', 'middle', 'double'] as const;
export type Button = (typeof buttons)[number];
export type Mode = 'click' | 'sequence' | 'macro';
export type Locale = 'en' | 'es' | 'ca';
export type Theme = 'auto' | 'light' | 'dark';
export type Unit = 'ms' | 'cps';
export type Limit = { kind: 'infinite' } | { kind: 'count' | 'duration'; value: number };

export interface Point {
  kind: 'point';
  x: number;
  y: number;
}

export interface ElementSpec {
  kind: 'element';
  // A local binding and structural address, never page text or form fields.
  ref: string;
  path: number[];
  tag: string;
  u: number;
  v: number;
}

export type TargetSpec = { kind: 'cursor' } | Point | ElementSpec;
export interface Target {
  id: string;
  spec: TargetSpec;
  button: Button | null;
  intervalMs: number | null;
}

export type Step =
  | {
      kind: 'click';
      targetId: string;
      button: Button | null;
      intervalMs: number | null;
      repeat: number;
    }
  | { kind: 'wait'; ms: number };

export interface Sequence {
  steps: Step[];
  loops: number; // 0 is unlimited.
}

export interface Macro extends Sequence {
  id: string;
  name: string;
  targets: Target[];
}

export interface Profile {
  id: string;
  name: string;
  mode: Mode;
  intervalMs: number;
  unit: Unit;
  button: Button;
  limit: Limit;
  delayMs: number;
  pick: 'point' | 'element';
  markers: boolean;
  targets: Target[];
  sequence: Sequence;
  macros: Macro[];
  macroId: string | null;
}

export interface Library {
  schema: 1;
  revision: number;
  active: string;
  profiles: Profile[];
  theme: Theme;
  language: Locale | 'auto';
}

export function fixedPoint(profile: Profile): Point | undefined {
  const spec = profile.targets[0]?.spec;
  return profile.mode === 'click' && profile.targets.length === 1 && spec?.kind === 'point'
    ? spec
    : undefined;
}

export function uid(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
}

export function newTarget(spec: TargetSpec): Target {
  return { id: uid(), spec, button: null, intervalMs: null };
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
    pick: 'point',
    markers: true,
    targets: [newTarget({ kind: 'cursor' })],
    sequence: { steps: [], loops: 1 },
    macros: [],
    macroId: null,
  };
}

export function newLibrary(): Library {
  const profile = newProfile('Default');
  return {
    schema: 1,
    revision: 0,
    active: profile.id,
    profiles: [profile],
    theme: 'auto',
    language: 'auto',
  };
}

export const codes = [
  'invalid',
  'range',
  'version',
  'oversize',
  'storage',
  'conflict',
  'busy',
  'empty',
  'missing',
  'hidden',
  'blocked',
  'frame',
  'confirm',
  'restricted',
  'inactive',
  'disconnected',
  'failed',
  'capacity',
  'sensitive',
  'cancelled',
  'navigation',
  'indicator',
  'unresponsive',
  'loading',
] as const;
export type ErrorCode = (typeof codes)[number];

export class Fault extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
  }
}

export function problem(error: unknown): ErrorCode {
  return error instanceof Fault ? error.code : 'failed';
}

export function requireThat(condition: unknown, code: ErrorCode = 'invalid'): asserts condition {
  if (!condition) throw new Fault(code);
}

export function getActive(lib: Library): Profile {
  const profile = lib.profiles.find((p) => p.id === lib.active);
  requireThat(profile);
  return profile;
}

export function getMacro(profile: Profile): Macro | undefined {
  return profile.macros.find((m) => m.id === profile.macroId);
}
