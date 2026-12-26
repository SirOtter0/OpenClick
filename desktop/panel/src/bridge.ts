// The only way out of the panel: the commands of Rust. Each of them checks what it gets.
import type { Button, Locale } from '../../../src/core/model';
import type { Fact, Library, Place, Report, Tried, Way } from './model';
import type { Word } from './words';

declare global {
  interface Window {
    readonly __TAURI_INTERNALS__: {
      invoke(command: string, values?: Record<string, unknown>): Promise<unknown>;
    };
  }
}

const ask = <T>(command: string, values?: Record<string, unknown>) =>
  window.__TAURI_INTERNALS__.invoke(command, values) as Promise<T>;

export interface Opening {
  library: Library | null;
  /** Why there is no library. */
  issue: 'damaged' | 'newer' | 'storage' | null;
  facts: Fact[];
  /** The language of Windows. */
  system: Locale;
  version: string;
  /** The shortcuts that another program has. */
  taken: Which[];
}
export type Which = 'stop' | 'toggle';
export type Intent = 'start' | 'pause' | 'resume' | 'stop' | 'reset';
/** How it goes. The panel asks for it all the time. */
export interface Pulse {
  /** Nothing before the first run. */
  run: Report | null;
  /** The last question is still open. */
  asking: boolean;
  /** The shortcut could not do it, so the panel has to press its own button. */
  wanted: boolean;
}
/** Whether the targets that are marked in this window are right. It is number `at` of `of`. */
export interface Question {
  kind: 'ask';
  program: string;
  targets: number;
  at: number;
  of: number;
}
export type Answer =
  | { kind: 'done'; status: Report | null }
  | { kind: 'tried'; outcome: Exclude<Tried['outcome'], 'none'> }
  /** No open window of this program has the target. */
  | { kind: 'lost'; program: string }
  | Question;
export type Said = 'yes' | 'next' | 'cancel';

export const rust = {
  load: () => ask<Opening>('load'),
  save: (library: Library) => ask<Fact[]>('save', { library }),
  recover: () => ask<Opening>('recover'),
  status: () => ask<Pulse>('status'),
  /** Hides the panel until the person has chosen or given up. */
  pick: (id: string, button: Button, way: Way) => ask<Place | null>('pick', { id, button, way }),
  /** One click, exactly as a run would make it. */
  attempt: (id: string) => ask<Answer>('attempt', { id }),
  answer: (said: Said) => ask<Answer>('answer', { said }),
  act: (intent: Intent) => ask<Answer>('act', { intent }),
  /** While the person presses new keys, the shortcuts do nothing. */
  listen: (on: boolean) => ask<null>('listen', { on }),
  /** New keys for a shortcut, or none. Gives the ones that count from now on. */
  shortcut: (which: Which, keys: string | null) =>
    ask<{ keys: Library['keys']; taken: Which[] }>('shortcut', { which, keys }),
};

const faults = [
  ...(['invalid', 'range', 'version', 'capacity', 'oversize', 'storage'] as const),
  ...(['busy', 'empty', 'missing', 'failed'] as const),
];
/** Rust sends the name of what went wrong. Anything else is a mistake of ours. */
export function faultOf(error: unknown): Word {
  if (error === 'taken') return 'keys.taken';
  return faults.find((name) => name === error) ?? 'failed';
}
