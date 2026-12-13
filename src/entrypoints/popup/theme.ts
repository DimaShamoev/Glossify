import { THEMES, type Theme } from '../../lib/settings/schema';

// A copy in localStorage can be read before the first paint; storage cannot.
const KEY = 'theme';

function apply(theme: Theme): void {
  document.documentElement.dataset['theme'] = theme;
}

export function rememberTheme(theme: Theme): void {
  localStorage.setItem(KEY, theme);
  apply(theme);
}

export function restoreTheme(): void {
  apply(THEMES.find((theme) => theme === localStorage.getItem(KEY)) ?? 'system');
}
