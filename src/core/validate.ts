import { buttons, LIMITS, requireThat } from './model';
import type { Library, Macro, Profile, Step, Target, TargetSpec } from './model';

export function range(
  value: unknown,
  min: number,
  max: number,
  integer = false,
): asserts value is number {
  requireThat(
    typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= min &&
      value <= max &&
      (!integer || Number.isSafeInteger(value)),
    'range',
  );
}

export function interval(ms: unknown): number {
  range(ms, 1000 / __FASTEST__, LIMITS.interval);
  return ms;
}

export function fromCps(cps: unknown): number {
  range(cps, 1000 / LIMITS.interval, __FASTEST__);
  return interval(Math.min(LIMITS.interval, 1000 / cps));
}

export function toCps(ms: unknown): number {
  return 1000 / interval(ms);
}

export function object(value: unknown): asserts value is Record<string, unknown> {
  requireThat(value !== null && typeof value === 'object' && !Array.isArray(value));
  const proto: unknown = Object.getPrototypeOf(value);
  // Cross-realm ordinary objects (e.g. in Firefox) have a root prototype.
  requireThat(
    proto === null || (typeof proto === 'object' && Object.getPrototypeOf(proto) === null),
  );
  requireThat(
    Object.keys(value).every((key) => !['__proto__', 'constructor', 'prototype'].includes(key)),
  );
}

export function exact(value: unknown, keys: string): asserts value is Record<string, unknown> {
  object(value);
  const fields = keys.split(' ');
  requireThat(
    Object.keys(value).length === fields.length && fields.every((k) => Object.hasOwn(value, k)),
  );
}

export function oneOf<T extends string>(value: unknown, choices: readonly T[]): asserts value is T {
  requireThat(typeof value === 'string' && choices.some((c) => c === value));
}

export function checkId(id: unknown): asserts id is string {
  requireThat(typeof id === 'string' && /^[0-9a-f]{24}$/.test(id));
}

export function checkName(name: unknown): asserts name is string {
  requireThat(
    typeof name === 'string' &&
      name.trim() === name &&
      name.length > 0 &&
      name.length <= 60 &&
      !/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(name),
  );
}

function list(value: unknown, max: number): asserts value is unknown[] {
  requireThat(Array.isArray(value));
  requireThat(value.length <= max, 'capacity');
  for (let i = 0; i < value.length; i++) requireThat(Object.hasOwn(value, i));
}

function rates(item: Record<string, unknown>) {
  if (item.button !== null) oneOf(item.button, buttons);
  if (item.intervalMs !== null) interval(item.intervalMs);
}

export function checkSpec(spec: unknown): asserts spec is TargetSpec {
  object(spec);
  if (spec.kind === 'cursor') exact(spec, 'kind');
  else if (spec.kind === 'point') {
    exact(spec, 'kind x y');
    range(spec.x, -LIMITS.coordinate, LIMITS.coordinate, true);
    range(spec.y, -LIMITS.coordinate, LIMITS.coordinate, true);
  } else {
    requireThat(spec.kind === 'element');
    exact(spec, 'kind ref path tag u v');
    checkId(spec.ref);
    list(spec.path, LIMITS.depth);
    requireThat(spec.path.length > 0);
    for (const n of spec.path) range(n, 0, 1_000_000, true);
    requireThat(typeof spec.tag === 'string' && /^[a-z][\w:.-]{0,99}$/i.test(spec.tag));
    range(spec.u, 0, 1);
    range(spec.v, 0, 1);
  }
}

function targets(value: unknown): asserts value is Target[] {
  list(value, LIMITS.targets);
  const ids = new Set<string>();
  for (const item of value) {
    exact(item, 'id spec button intervalMs');
    checkId(item.id);
    requireThat(!ids.has(item.id));
    ids.add(item.id);
    checkSpec(item.spec);
    rates(item);
  }
}

function steps(items: unknown, available: Target[]): asserts items is Step[] {
  list(items, LIMITS.steps);
  const ids = new Set(available.map((t) => t.id));
  for (const step of items) {
    object(step);
    if (step.kind === 'wait') {
      exact(step, 'kind ms');
      range(step.ms, 1, LIMITS.interval, true);
    } else {
      exact(step, 'kind targetId button intervalMs repeat');
      requireThat(
        step.kind === 'click' && typeof step.targetId === 'string' && ids.has(step.targetId),
      );
      range(step.repeat, 1, LIMITS.repeats, true);
      rates(step);
    }
  }
}

export function checkMacro(item: unknown): asserts item is Macro {
  exact(item, 'id name targets steps loops');
  checkId(item.id);
  checkName(item.name);
  targets(item.targets);
  steps(item.steps, item.targets);
  range(item.loops, 0, LIMITS.repeats, true);
}

export function checkProfile(p: unknown): asserts p is Profile {
  exact(
    p,
    'id name mode intervalMs unit button limit delayMs pick markers targets sequence macros macroId',
  );
  checkId(p.id);
  checkName(p.name);
  oneOf(p.mode, ['click', 'sequence', 'macro']);
  interval(p.intervalMs);
  oneOf(p.unit, ['ms', 'cps']);
  oneOf(p.button, buttons);
  object(p.limit);
  if (p.limit.kind === 'infinite') exact(p.limit, 'kind');
  else {
    exact(p.limit, 'kind value');
    oneOf(p.limit.kind, ['count', 'duration']);
    range(p.limit.value, 1, p.limit.kind === 'count' ? LIMITS.actions : LIMITS.duration, true);
  }
  range(p.delayMs, 0, LIMITS.interval, true);
  oneOf(p.pick, ['element', 'point']);
  requireThat(typeof p.markers === 'boolean');
  targets(p.targets);
  exact(p.sequence, 'steps loops');
  steps(p.sequence.steps, p.targets);
  range(p.sequence.loops, 0, LIMITS.repeats, true);
  list(p.macros, LIMITS.macros);
  const ids = new Set<string>();
  for (const macro of p.macros) {
    checkMacro(macro);
    requireThat(!ids.has(macro.id));
    ids.add(macro.id);
  }
  requireThat(
    ids.size === 0 ? p.macroId === null : typeof p.macroId === 'string' && ids.has(p.macroId),
  );
}

export function checkLibrary(data: unknown): asserts data is Library {
  exact(data, 'schema revision active profiles theme language');
  requireThat(data.schema === 1, 'version');
  range(data.revision, 0, Number.MAX_SAFE_INTEGER - 1, true);
  oneOf(data.theme, ['auto', 'light', 'dark']);
  oneOf(data.language, ['en', 'es', 'ca', 'auto']);
  list(data.profiles, LIMITS.profiles);
  const ids = new Set<string>();
  for (const profile of data.profiles) {
    checkProfile(profile);
    requireThat(!ids.has(profile.id));
    ids.add(profile.id);
  }
  requireThat(typeof data.active === 'string' && ids.has(data.active));
}
