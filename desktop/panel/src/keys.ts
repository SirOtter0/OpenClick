// The shortcuts as the person presses them, as the file has them and as people read them.
import type { Locale } from '../../../src/core/model';
import { say } from './words';
import type { Word } from './words';

type Press = Pick<
  KeyboardEvent,
  'keyCode' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey' | 'getModifierState'
>;

/** With these the person moves around in the panel, or is still on the way to the last key:
 * Tab, Enter, Shift, Ctrl, Alt, Caps Lock, Escape, Space and the two of Windows. */
const passing = new Set([9, 13, 16, 17, 18, 20, 27, 32, 91, 92]);
/** Windows asks for the number of the key, and not for its place: the A of a French keyboard is
 * where others have the Q, and a keyboard on the screen may give no place at all. */
function nameOf(number: number): string | null {
  const one = String.fromCharCode(number);
  if (/[A-Z]/.test(one)) return 'Key' + one;
  if (/\d/.test(one)) return 'Digit' + one;
  return number >= 112 && number <= 135 ? 'F' + (number - 111) : null;
}
/** Copy, paste, save and so on, what AltGr writes, and the one that closes a program. */
const common = /^(Control\+(Alt\+)?(Key[A-Z]|Digit\d)|Alt\+F4)$/;

export function pressed(
  event: Press,
): { keys: string } | { wrong: 'keys.press' | 'keys.common' } | null {
  if (passing.has(event.keyCode)) return null;
  const name = nameOf(event.keyCode);
  const held = [
    event.metaKey && 'Super',
    event.ctrlKey && 'Control',
    event.altKey && 'Alt',
    event.shiftKey && 'Shift',
  ].filter((name) => name !== false);
  // AltGr counts as Ctrl and Alt in Windows, but it writes characters.
  const writes = event.getModifierState('AltGraph') || held.every((name) => name === 'Shift');
  if (writes || !name) return { wrong: 'keys.press' };
  const keys = [...held, name].join('+');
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
