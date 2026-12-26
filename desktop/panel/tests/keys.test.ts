import { expect, test } from 'vitest';
import { namesOf, pressed } from '../src/keys';

type Held = 'ctrl' | 'alt' | 'shift' | 'meta' | 'AltGraph';
const press = (code: string, ...held: Held[]) =>
  pressed({
    code,
    ctrlKey: held.includes('ctrl'),
    altKey: held.includes('alt'),
    shiftKey: held.includes('shift'),
    metaKey: held.includes('meta'),
    getModifierState: (key) => held.includes(key as Held),
  });

test('a press becomes a shortcut as the file has it', () => {
  expect(press('F9', 'ctrl', 'shift')).toEqual({ keys: 'Control+Shift+F9' });
  expect(press('KeyQ', 'alt')).toEqual({ keys: 'Alt+KeyQ' });
  expect(press('Digit1', 'meta')).toEqual({ keys: 'Super+Digit1' });
  expect(press('KeyC', 'ctrl', 'shift')).toEqual({ keys: 'Control+Shift+KeyC' });
  expect(press('F7', 'ctrl', 'alt')).toEqual({ keys: 'Control+Alt+F7' });
  expect(press('F24', 'shift', 'alt', 'ctrl', 'meta')).toEqual({
    keys: 'Super+Control+Alt+Shift+F24',
  });
});

test('without Ctrl, Alt or Win it would take a key away from every program', () => {
  for (const code of ['KeyA', 'Digit5', 'F8'])
    for (const held of [[], ['shift']] as Held[][])
      expect(press(code, ...held)).toEqual({ wrong: 'keys.press' });
  expect(press('Comma', 'ctrl')).toEqual({ wrong: 'keys.press' });
  expect(press('F25', 'ctrl')).toEqual({ wrong: 'keys.press' });
});

test('AltGr writes a character', () => {
  expect(press('KeyE', 'ctrl', 'alt', 'AltGraph')).toEqual({ wrong: 'keys.press' });
  expect(press('KeyE', 'AltGraph')).toEqual({ wrong: 'keys.press' });
});

test('what nearly every program uses stays free', () => {
  for (const code of ['KeyC', 'KeyV', 'KeyZ', 'Digit1'])
    expect(press(code, 'ctrl')).toEqual({ wrong: 'keys.common' });
  // For Windows this is AltGr, which writes @, # or € on many keyboards.
  for (const code of ['Digit2', 'KeyE'])
    expect(press(code, 'ctrl', 'alt')).toEqual({ wrong: 'keys.common' });
  expect(press('KeyE', 'ctrl', 'alt', 'shift')).toEqual({ keys: 'Control+Alt+Shift+KeyE' });
  expect(press('F4', 'alt')).toEqual({ wrong: 'keys.common' });
  expect(press('F4', 'ctrl')).toEqual({ keys: 'Control+F4' });
});

test('the keys that move around in the panel go on doing that', () => {
  for (const code of ['Tab', 'Enter', 'NumpadEnter', 'Escape', 'Space'])
    expect(press(code)).toBeNull();
  expect(press('Tab', 'shift')).toBeNull();
  // The person is still on the way to the last key.
  for (const code of ['ControlLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'MetaLeft'])
    expect(press(code, 'ctrl')).toBeNull();
});

test('people read the names that their keyboard has', () => {
  expect(namesOf('es', 'Control+Shift+F8')).toBe('Ctrl + Mayús + F8');
  expect(namesOf('ca', 'Control+Shift+F8')).toBe('Ctrl + Maj + F8');
  expect(namesOf('en', 'Alt+KeyQ')).toBe('Alt + Q');
  expect(namesOf('en', 'Super+Digit1')).toBe('Win + 1');
});
