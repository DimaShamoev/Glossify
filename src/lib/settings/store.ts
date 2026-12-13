import { browser } from 'wxt/browser';
import { serialQueue } from '../serial';
import { parseSettings, type Settings } from './schema';

const KEY = 'settings';
const queue = serialQueue();

export async function loadSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get(KEY);
  return parseSettings(stored[KEY]);
}

export function updateSettings(
  patch: Partial<Settings> | ((current: Settings) => Partial<Settings>),
): Promise<Settings> {
  return queue(async () => {
    const current = await loadSettings();
    const changes = typeof patch === 'function' ? patch(current) : patch;
    const next = parseSettings({ ...current, ...changes });
    await browser.storage.local.set({ [KEY]: next });
    return next;
  });
}

/** Calls `listener` on every change. Returns an unsubscribe function. */
export function watchSettings(listener: (settings: Settings) => void): () => void {
  const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string): void => {
    const change = changes[KEY];
    if (area === 'local' && change) listener(parseSettings(change.newValue));
  };
  browser.storage.onChanged.addListener(onChanged);
  return () => {
    browser.storage.onChanged.removeListener(onChanged);
  };
}
