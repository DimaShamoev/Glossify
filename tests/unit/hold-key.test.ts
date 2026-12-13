import { describe, expect, it } from 'vitest';
import {
  holdKeyFromEvent,
  holdKeyLabel,
  holdKeyWarnings,
  keycaps,
  matchesHoldKey,
} from '../../src/lib/shortcuts/hold-key';

describe('hold key', () => {
  it('stores modifiers by key, so either side works', () => {
    expect(holdKeyFromEvent({ key: 'Alt', code: 'AltRight' })).toBe('Alt');
    expect(matchesHoldKey('Alt', { key: 'Alt', code: 'AltLeft' })).toBe(true);
  });

  it('stores other keys by physical position', () => {
    expect(holdKeyFromEvent({ key: 'й', code: 'KeyQ' })).toBe('KeyQ');
    expect(matchesHoldKey('KeyQ', { key: 'q', code: 'KeyQ' })).toBe(true);
    expect(holdKeyLabel('KeyQ')).toBe('Q');
  });

  it.each([
    { key: 'Escape', code: 'Escape' },
    { key: 'Tab', code: 'Tab' },
    { key: 'Enter', code: 'Enter' },
    { key: 'AltGraph', code: 'AltRight' },
  ])('rejects $key', (event) => {
    expect(holdKeyFromEvent(event)).toBeNull();
  });

  it('warns about conflicts, including with the on/off shortcut', () => {
    expect(holdKeyWarnings('Alt', 'Alt+Shift+G')).toHaveLength(2);
    expect(holdKeyWarnings('Control', 'Alt+Shift+G')).toHaveLength(1);
    expect(holdKeyWarnings('KeyG', 'Alt+Shift+G')[1]).toContain('Alt+Shift+G');
  });

  it('splits shortcuts into keycaps', () => {
    expect(keycaps('Alt+Shift+G')).toEqual(['Alt', 'Shift', 'G']);
    expect(keycaps('⇧⌘G')).toEqual(['⇧', '⌘', 'G']);
    expect(keycaps('')).toEqual([]);
  });
});
