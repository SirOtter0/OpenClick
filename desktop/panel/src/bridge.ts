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
  taken: ('stop' | 'toggle')[];
}
export type Intent = 'start' | 'pause' | 'resume' | 'stop' | 'reset';
export type Answer =
  | { kind: 'done'; status: Report | null }
  | { kind: 'tried'; outcome: Exclude<Tried['outcome'], 'none'> };

export const rust = {
  load: () => ask<Opening>('load'),
  save: (library: Library) => ask<Fact[]>('save', { library }),
  recover: () => ask<Opening>('recover'),
  status: () => ask<Report | null>('status'),
  /** Hides the panel until the person has chosen or given up. */
  pick: (id: string, button: Button, way: Way) => ask<Place | null>('pick', { id, button, way }),
  /** One click, exactly as a run would make it. */
  attempt: (id: string) => ask<Answer>('attempt', { id }),
  act: (intent: Intent) => ask<Answer>('act', { intent }),
};

const faults = [
  ...(['invalid', 'range', 'version', 'capacity', 'oversize', 'storage'] as const),
  ...(['busy', 'empty', 'missing', 'failed'] as const),
];
/** Rust sends the name of what went wrong. Anything else is a mistake of ours. */
export function faultOf(error: unknown): Word {
  if (error === 'unbound') return 'missing';
  return faults.find((name) => name === error) ?? 'failed';
}
