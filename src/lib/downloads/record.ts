import { pairKey, parsePairKey, type LanguagePair, type PairKey } from '../languages';

/**
 * Our own memory of language packs. Chrome hides whether a pair is downloaded
 * until create() has succeeded for it, so this tells us what to check.
 */
export interface PackRecord {
  readonly version: 1;
  readonly ready: readonly PairKey[];
  /** Started but not finished, for example because the popup closed. */
  readonly pending: readonly PairKey[];
}

export const EMPTY_RECORD: PackRecord = { version: 1, ready: [], pending: [] };

function keys(value: unknown): PairKey[] {
  if (!Array.isArray(value)) return [];
  const valid = value.flatMap((item) => {
    const pair = parsePairKey(item);
    return pair ? [pairKey(pair)] : [];
  });
  return [...new Set(valid)];
}

export function parseRecord(raw: unknown): PackRecord {
  if (typeof raw !== 'object' || raw === null) return EMPTY_RECORD;
  const data = raw as Partial<Record<keyof PackRecord, unknown>>;
  const ready = keys(data.ready);
  return { version: 1, ready, pending: keys(data.pending).filter((key) => !ready.includes(key)) };
}

export function withState(
  record: PackRecord,
  pair: LanguagePair,
  state: 'ready' | 'pending' | 'none',
): PackRecord {
  const key = pairKey(pair);
  const without = (list: readonly PairKey[]): PairKey[] => list.filter((item) => item !== key);
  return {
    version: 1,
    ready: state === 'ready' ? [...without(record.ready), key] : without(record.ready),
    pending: state === 'pending' ? [...without(record.pending), key] : without(record.pending),
  };
}

/** Corrects the record using what Chrome reports for the checked pairs. */
export function reconcile(
  record: PackRecord,
  checked: readonly (readonly [LanguagePair, Availability])[],
): PackRecord {
  return checked.reduce((next, [pair, availability]) => {
    const key = pairKey(pair);
    const known = next.ready.includes(key) || next.pending.includes(key);
    if (availability === 'available') {
      return next.ready.includes(key) ? next : withState(next, pair, 'ready');
    }
    if (!known) return next;
    // Unavailable: forget it. Otherwise it was started or removed: offer it again.
    if (availability === 'unavailable') return withState(next, pair, 'none');
    return next.ready.includes(key) && availability === 'downloadable'
      ? withState(next, pair, 'none')
      : withState(next, pair, 'pending');
  }, record);
}
