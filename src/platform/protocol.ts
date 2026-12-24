import { codes, fixedPoint, LIMITS, problem, requireThat, Fault } from '../core/model';
import type { ErrorCode, Library, Locale, Macro, Profile, TargetSpec } from '../core/model';
import {
  checkId,
  checkLibrary,
  checkMacro,
  checkProfile,
  checkSpec,
  exact,
  object,
  oneOf,
  range,
} from '../core/validate';
import type { Stamp } from '../core/library';
import { states } from '../core/engine';
import type { Snapshot } from '../core/engine';

// A page with a busy main thread receives a message late. Bound every wait for
// a reply, and let a command that begins something expire well before that.
export const WAIT = { reply: 3000, begin: 2000 } as const;

const tools = ['none', 'pick', 'record', 'review', 'saving'] as const;
export type Tool = (typeof tools)[number];
export interface Status {
  backgroundId: string | null;
  stats: Snapshot;
  tool: Tool;
  recorded: number;
  issue: ErrorCode | null;
  documentId: string;
}

export type Control =
  'start' | 'pause' | 'resume' | 'stop' | 'reset' | 'record' | 'finish' | 'status' | 'clear';
export type Selection = {
  op: 'pick';
  kind: 'point' | 'element';
  replace: string | null;
  macroId: string | null;
};
export type Intent =
  { op: Control | 'background' } | Selection | { op: 'stopBackground'; runId: string };
export type Transfer = { type: 'preferences' } | { type: 'import'; revision: number; text: string };
export function checkTransfer(value: unknown): asserts value is Transfer {
  object(value);
  if (value.type === 'preferences') {
    exact(value, 'type');
    return;
  }
  exact(value, 'type revision text');
  requireThat(value.type === 'import' && typeof value.text === 'string');
  requireThat(value.text.length <= LIMITS.fileBytes, 'oversize');
  range(value.revision, 0, Number.MAX_SAFE_INTEGER - 1, true);
}

export type Ui =
  | { type: 'open' | 'load' | 'recover' | 'halt' }
  | { type: 'save'; data: Library; id: string; after: string | null }
  | { type: 'control'; tabId: number; documentId: string; revision: number; intent: Intent };
export type Action =
  | { op: 'background'; profile: Profile; locale: Locale; runId: string }
  | { op: 'stopBackground'; runId: string }
  | { op: 'status' | 'pause' | 'resume' | 'stop' | 'reset' | 'clear' | 'finish' }
  | { op: 'start'; profile: Profile; locale: Locale }
  | { op: 'record'; stamp: Stamp; locale: Locale }
  | {
      op: 'pick';
      stamp: Stamp;
      locale: Locale;
      kind: 'point' | 'element';
      replace: string | null;
      markers: boolean;
    };
export type Report =
  | { type: 'ended'; runId: string }
  | { type: 'badge'; value: 'on' | 'off' | 'pause' | 'rec' | 'pick' | 'error' }
  | { type: 'picked'; stamp: Stamp; spec: TargetSpec; replace: string | null }
  | { type: 'recorded'; stamp: Stamp; macro: Macro };
export interface Command {
  channel: 'page';
  id: string;
  documentId: string | null;
  expires: number;
  action: Action;
}
export interface View {
  remote?: true;
  tabId: number;
  status: Status | null;
  issue: ErrorCode | null;
}
export type Reply<T> = { ok: true; value: T } | { ok: false; error: ErrorCode };

export async function respond<T>(fn: () => T | Promise<T>): Promise<Reply<T>> {
  try {
    return { ok: true, value: await fn() };
  } catch (error) {
    return { ok: false, error: problem(error) };
  }
}
export function unwrap(raw: unknown): unknown {
  object(raw);
  if (raw.ok === false) {
    exact(raw, 'ok error');
    oneOf(raw.error, codes);
    throw new Fault(raw.error);
  }
  exact(raw, 'ok value');
  requireThat(raw.ok === true);
  return raw.value;
}
function maybeId(id: unknown) {
  if (id !== null) checkId(id);
}
function maybeIssue(issue: unknown) {
  if (issue !== null) oneOf(issue, codes);
}
function stamp(value: unknown) {
  exact(value, 'revision profileId macroId');
  range(value.revision, 0, Number.MAX_SAFE_INTEGER, true);
  checkId(value.profileId);
  maybeId(value.macroId);
}
function pick(raw: Record<string, unknown>) {
  oneOf(raw.kind, ['point', 'element']);
  maybeId(raw.replace);
}
export function checkUi(value: unknown): asserts value is Ui {
  object(value);
  switch (value.type) {
    case 'open':
    case 'recover':
    case 'load':
    case 'halt':
      exact(value, 'type');
      break;
    case 'save':
      exact(value, 'type data id after');
      checkId(value.id);
      maybeId(value.after);
      requireThat(value.id !== value.after);
      checkLibrary(value.data);
      break;
    case 'control': {
      exact(value, 'type tabId documentId revision intent');
      range(value.revision, 0, Number.MAX_SAFE_INTEGER, true);
      range(value.tabId, 0, Number.MAX_SAFE_INTEGER, true);
      checkId(value.documentId);
      const intent = value.intent;
      object(intent);
      if (intent.op === 'pick') {
        exact(intent, 'op kind replace macroId');
        pick(intent);
        maybeId(intent.macroId);
      } else if (intent.op === 'stopBackground') {
        exact(intent, 'op runId');
        checkId(intent.runId);
      } else {
        exact(intent, 'op');
        oneOf(intent.op, [
          'start',
          'background',
          'pause',
          'resume',
          'stop',
          'reset',
          'clear',
          'record',
          'finish',
          'status',
        ]);
      }
      break;
    }
    default:
      throw new Fault('invalid');
  }
}
export function checkCommand(raw: unknown): asserts raw is Command {
  exact(raw, 'channel id documentId expires action');
  requireThat(raw.channel === 'page');
  range(raw.expires, 0, Number.MAX_SAFE_INTEGER);
  checkId(raw.id);
  maybeId(raw.documentId);
  const a = raw.action;
  object(a);
  requireThat(raw.documentId !== null || a.op === 'status' || a.op === 'stop' || a.op === 'clear');
  switch (a.op) {
    case 'background':
      exact(a, 'op profile locale runId');
      checkId(a.runId);
      checkProfile(a.profile);
      requireThat(fixedPoint(a.profile));
      break;
    case 'stopBackground':
      exact(a, 'op runId');
      checkId(a.runId);
      return;
    case 'start':
      exact(a, 'op profile locale');
      checkProfile(a.profile);
      break;
    case 'pick':
      exact(a, 'op stamp locale kind replace markers');
      pick(a);
      stamp(a.stamp);
      requireThat(typeof a.markers === 'boolean');
      break;
    case 'record':
      exact(a, 'op stamp locale');
      stamp(a.stamp);
      break;
    default:
      exact(a, 'op');
      oneOf(a.op, ['status', 'pause', 'resume', 'stop', 'reset', 'clear', 'finish']);
      return;
  }
  oneOf(a.locale, ['en', 'es', 'ca']);
}
export function checkReport(value: unknown): asserts value is Report {
  object(value);
  switch (value.type) {
    case 'ended':
      exact(value, 'type runId');
      checkId(value.runId);
      break;
    case 'badge':
      exact(value, 'type value');
      oneOf(value.value, ['on', 'off', 'pause', 'rec', 'pick', 'error']);
      break;
    case 'picked':
      exact(value, 'type stamp spec replace');
      stamp(value.stamp);
      checkSpec(value.spec);
      maybeId(value.replace);
      break;
    case 'recorded':
      exact(value, 'type stamp macro');
      stamp(value.stamp);
      checkMacro(value.macro);
      break;
    default:
      throw new Fault('invalid');
  }
}
export function checkStatus(value: unknown): asserts value is Status {
  exact(value, 'tool stats recorded issue documentId backgroundId');
  maybeId(value.backgroundId);
  oneOf(value.tool, tools);
  range(value.recorded, 0, LIMITS.steps, true);
  maybeIssue(value.issue);
  checkId(value.documentId);
  const s = value.stats;
  const counters = 'actions events runActions actionIndex actionCount repetition loops';
  const times =
    'requestedCps elapsedMs runElapsedMs remainingDelayMs meanLagMs maxLagMs effectiveCps';
  exact(s, `state mode error awaiting progress ${counters} ${times}`);
  oneOf(s.state, states);
  oneOf(s.mode, ['click', 'sequence', 'macro']);
  if (value.backgroundId !== null)
    requireThat(
      s.mode === 'click' &&
        value.tool === 'none' &&
        (s.state === 'RUNNING' || s.state === 'PAUSED'),
    );
  maybeIssue(s.error);
  requireThat(typeof s.awaiting === 'boolean');
  if (s.progress !== null) range(s.progress, 0, 1);
  for (const name of counters.split(' ')) range(s[name], 0, Number.MAX_SAFE_INTEGER, true);
  for (const name of times.split(' ')) range(s[name], 0, Number.MAX_SAFE_INTEGER);
}
export function checkView(value: unknown): asserts value is View {
  object(value);
  exact(value, value.remote === true ? 'tabId status issue remote' : 'tabId status issue');
  range(value.tabId, 0, Number.MAX_SAFE_INTEGER, true);
  if (value.status !== null) checkStatus(value.status);
  if (value.remote)
    requireThat(
      value.status
        ? value.status.backgroundId && value.issue === null
        : value.issue === 'unresponsive',
    );
  maybeIssue(value.issue);
}
