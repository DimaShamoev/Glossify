/**
 * A hold-to-translate key is stored as `KeyboardEvent.key` for modifiers (so
 * either side works) and as `KeyboardEvent.code` otherwise (so it does not
 * depend on the keyboard layout).
 */
const MODIFIERS = ['Alt', 'Control', 'Shift', 'Meta'] as const;
export type ModifierKey = (typeof MODIFIERS)[number];

export interface KeyLike {
  readonly key: string;
  readonly code: string;
}

/** Keys needed for keyboard navigation, or that do not report being released. */
const REJECTED = new Set([
  'Escape',
  'Tab',
  'Enter',
  'NumpadEnter',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'ContextMenu',
]);

export function isModifierKey(id: string): id is ModifierKey {
  return (MODIFIERS as readonly string[]).includes(id);
}

/** The id to store for a key press, or null if the key cannot be used. */
export function holdKeyFromEvent({ key, code }: KeyLike): string | null {
  if (isModifierKey(key)) return key;
  // AltGr types characters on many layouts.
  if (key === 'AltGraph' || code === '' || REJECTED.has(code)) return null;
  return code;
}

export function matchesHoldKey(id: string, event: KeyLike): boolean {
  return isModifierKey(id) ? event.key === id : event.code === id;
}

export function holdKeyLabel(id: string): string {
  if (id === 'Control') return 'Ctrl';
  if (id === 'Meta') return 'Win / ⌘';
  return id.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}

export function holdKeyWarnings(id: string, toggleShortcut: string): string[] {
  const warnings: string[] = [];
  if (id === 'Alt') warnings.push('Alt can move focus to the browser menu on Windows.');
  else if (id === 'Control') warnings.push('Ctrl is used by many browser shortcuts.');
  else if (id === 'Shift') warnings.push('Shift also extends text selections.');
  else if (id === 'Meta') warnings.push('This key opens system menus and may not reach pages.');
  else if (id === 'Space') warnings.push('Space scrolls the page.');
  else if (/^Arrow|^Page|^Home$|^End$/.test(id)) warnings.push('This key also scrolls the page.');
  else warnings.push('Sites may use this key as a shortcut, and it types into text fields.');

  if (keycaps(toggleShortcut).includes(holdKeyLabel(id))) {
    warnings.push(`Also part of the on/off shortcut ${toggleShortcut}.`);
  }
  return warnings;
}

/** Splits a shortcut from chrome.commands ("Alt+Shift+G", or "⇧⌘G" on macOS). */
export function keycaps(shortcut: string): string[] {
  if (shortcut === '') return [];
  if (shortcut.includes('+')) return shortcut.split('+');
  const [, symbols = '', key = ''] = /^([⌃⌥⇧⌘]*)(.*)$/u.exec(shortcut) ?? [];
  return Array.from(symbols).concat(key ? [key] : []);
}
