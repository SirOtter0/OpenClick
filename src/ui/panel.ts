import type { Button, Locale, Unit } from '../core/model';
import type { Snapshot } from '../core/engine';
import type { Key } from '../i18n/strings';

/** What the parts need that both panels show: the one of the extension and the one of the
 *  program for Windows. */
export interface Panel {
  readonly profile: { intervalMs: number; unit: Unit; button: Button };
  readonly status: {
    stats: Snapshot;
    tool: string;
    recorded: number;
    backgroundId: string | null;
  } | null;
  readonly statusKey: Key;
  readonly locale: Locale;
  readonly t: (key: Key) => string;
  edit(change: () => void, redraw?: boolean): boolean;
  number(input: HTMLInputElement, accept: (value: number) => void): HTMLInputElement;
  act(intent: { op: 'reset' }): void;
  draw(keep?: boolean): void;
  go(screen: 'targets' | 'stats'): void;
}
