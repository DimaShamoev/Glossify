import { browser } from 'wxt/browser';
import { serialQueue } from '../serial';
import { parseRecord, type PackRecord } from './record';

const KEY = 'languagePacks';
const queue = serialQueue();

export async function loadRecord(): Promise<PackRecord> {
  const stored = await browser.storage.local.get(KEY);
  return parseRecord(stored[KEY]);
}

export function updateRecord(change: (record: PackRecord) => PackRecord): Promise<PackRecord> {
  return queue(async () => {
    const next = change(await loadRecord());
    await browser.storage.local.set({ [KEY]: next });
    return next;
  });
}
