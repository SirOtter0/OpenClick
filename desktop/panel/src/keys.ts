// The shortcuts as the person presses them, as the file has them and as people read them.
import type { Locale } from '../../../src/core/model';
import { say } from './words';
import type { Word } from './words';

type Press = Pick<
  KeyboardEvent,
  'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey' | 'getModifierState'
>;

/** With these the person moves around in the panel, or is still on the way to the last key. */
const passing =
  /^(Tab|Enter|NumpadEnter|Escape|Space|CapsLock|(Control|Shift|Alt|Meta)(Left|Right))$/;
const last = /^(Key[A-Z]|Digit\d|F([1-9]|1\d|2[0-4]))$/;
/** Copy, paste, save and so on, what AltGr writes, and the one that closes a program. */
const common = /^(Control\+(Alt\+)?(Key[A-Z]|Digit\d)|Alt\+F4)$/;

export function pressed(
  event: Press,
): { keys: string } | { wrong: 'keys.press' | 'keys.common' } | null {
  const { code } = event;
  if (passing.test(code)) return null;
  const held = [
    event.metaKey && 'Super',
    event.ctrlKey && 'Control',
    event.altKey && 'Alt',
    event.shiftKey && 'Shift',
  ].filter((name) => name !== false);
  // AltGr counts as Ctrl and Alt in Windows, but it writes characters.
  const writes = event.getModifierState('AltGraph') || held.every((name) => name === 'Shift');
  if (writes || !last.test(code)) return { wrong: 'keys.press' };
  const keys = [...held, code].join('+');
  return common.test(keys) ? { wrong: 'keys.common' } : { keys };
}

export function namesOf(locale: Locale, keys: string): string {
  const names: Readonly<Record<string, Word>> = {
    Control: 'key.Control',
    Alt: 'key.Alt',
    Shift: 'key.Shift',
    Super: 'key.Super',
  };
  const one = (key: string) =>
    names[key] ? say(locale, names[key]) : key.replace(/^(Key|Digit)/, '');
  return keys.split('+').map(one).join(' + ');
}
