import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, isActiveOn, parseSettings } from '../../src/lib/settings/schema';

describe('parseSettings', () => {
  it('returns defaults for empty or corrupt storage', () => {
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('junk')).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid fields and replaces invalid ones', () => {
    const parsed = parseSettings({
      source: 'fr',
      target: 'klingon',
      holdKey: 7,
      highlight: { color: 'red', opacity: 9 },
      enabled: false,
      disabledSites: ['a.com', 'a.com', 5],
    });
    expect(parsed).toEqual({
      ...DEFAULT_SETTINGS,
      source: 'fr',
      enabled: false,
      disabledSites: ['a.com'],
      highlight: { color: '#ffd54a', opacity: 1 },
    });
  });

  it.each([
    ['alt', 'Alt'],
    ['ctrl', 'Control'],
    ['shift', 'Shift'],
    ['none', null],
  ])('migrates the version 1 modifier %s', (modifier, holdKey) => {
    const migrated = parseSettings({ version: 1, modifier, source: 'fr', target: 'de' });
    expect(migrated).toMatchObject({ version: 2, holdKey, source: 'fr', target: 'de' });
  });

  it('does not resurrect the old modifier after a reset', () => {
    expect(parseSettings({ modifier: 'alt', holdKey: null }).holdKey).toBeNull();
  });

  it('follows the system theme unless a valid one was chosen', () => {
    expect(parseSettings({}).theme).toBe('system');
    expect(parseSettings({ theme: 'dark' }).theme).toBe('dark');
    expect(parseSettings({ theme: 'sepia' }).theme).toBe('system');
  });

  it('never leaves source and target equal', () => {
    expect(parseSettings({ source: 'es', target: 'es' }).target).toBe('en');
    expect(parseSettings({ source: 'en', target: 'en' }).target).toBe('es');
  });

  it('respects the global switch and the per-site list', () => {
    const settings = parseSettings({ disabledSites: ['a.com'] });
    expect(isActiveOn(settings, 'a.com')).toBe(false);
    expect(isActiveOn(settings, 'b.com')).toBe(true);
    expect(isActiveOn({ ...settings, enabled: false }, 'b.com')).toBe(false);
  });
});
