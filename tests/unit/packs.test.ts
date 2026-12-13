import { describe, expect, it } from 'vitest';
import { closestPair, hasPair, sourcesOf, targetsOf } from '../../src/lib/downloads/choices';
import { EMPTY_RECORD, parseRecord, reconcile, withState } from '../../src/lib/downloads/record';
import { LANGUAGE_CODES, NATIVE_NAMES, type LanguagePair } from '../../src/lib/languages';

const enEs: LanguagePair = { source: 'en', target: 'es' };
const enFr: LanguagePair = { source: 'en', target: 'fr' };
const deIt: LanguagePair = { source: 'de', target: 'it' };

describe('languages', () => {
  it('lists the 39 Chrome languages and Georgian with native names', () => {
    expect(LANGUAGE_CODES).toHaveLength(40);
    expect(Object.values(NATIVE_NAMES).every((name) => name.length > 0)).toBe(true);
  });
});

describe('pack record', () => {
  it('drops junk and keeps a pair in one list only', () => {
    expect(parseRecord({ ready: ['en>es', 'xx>es', 'en>en', 4], pending: ['en>es'] })).toEqual({
      version: 1,
      ready: ['en>es'],
      pending: [],
    });
    expect(parseRecord(null)).toEqual(EMPTY_RECORD);
  });

  it('adopts pairs Chrome already reports as available', () => {
    expect(reconcile(EMPTY_RECORD, [[enEs, 'available']]).ready).toEqual(['en>es']);
  });

  it('ignores unknown pairs that are not downloaded', () => {
    expect(reconcile(EMPTY_RECORD, [[enEs, 'downloadable']])).toEqual(EMPTY_RECORD);
  });

  it('keeps an interrupted download as pending', () => {
    const started = withState(EMPTY_RECORD, enEs, 'pending');
    expect(reconcile(started, [[enEs, 'downloadable']]).pending).toEqual(['en>es']);
    expect(reconcile(started, [[enEs, 'available']])).toMatchObject({
      ready: ['en>es'],
      pending: [],
    });
  });

  it('forgets a pair Chrome has removed or no longer offers', () => {
    const ready = withState(EMPTY_RECORD, enEs, 'ready');
    expect(reconcile(ready, [[enEs, 'downloadable']])).toEqual(EMPTY_RECORD);
    expect(reconcile(ready, [[enEs, 'unavailable']])).toEqual(EMPTY_RECORD);
    expect(reconcile(ready, [[enEs, 'downloading']]).pending).toEqual(['en>es']);
  });
});

describe('selector choices', () => {
  const ready = [enEs, enFr, deIt];

  it('offers only downloaded sources and targets', () => {
    expect(sourcesOf(ready)).toEqual(['en', 'de']);
    expect(targetsOf(ready, 'en')).toEqual(['es', 'fr']);
    expect(hasPair(ready, { source: 'es', target: 'en' })).toBe(false);
  });

  it('picks the closest downloaded pair', () => {
    expect(closestPair(ready, enFr)).toEqual(enFr);
    expect(closestPair(ready, { source: 'de', target: 'es' })).toEqual(deIt);
    expect(closestPair(ready, { source: 'ja', target: 'es' })).toEqual(enEs);
    expect(closestPair([], enEs)).toBeNull();
  });
});
