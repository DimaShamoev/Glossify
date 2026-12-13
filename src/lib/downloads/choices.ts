import type { LanguageCode, LanguagePair } from '../languages';

export function sourcesOf(ready: readonly LanguagePair[]): LanguageCode[] {
  return [...new Set(ready.map((pair) => pair.source))];
}

export function targetsOf(ready: readonly LanguagePair[], source: LanguageCode): LanguageCode[] {
  return ready.filter((pair) => pair.source === source).map((pair) => pair.target);
}

export function hasPair(ready: readonly LanguagePair[], { source, target }: LanguagePair): boolean {
  return ready.some((pair) => pair.source === source && pair.target === target);
}

/**
 * The downloaded pair closest to what was asked for: the same pair, else the
 * same source, else any. Null when nothing is downloaded.
 */
export function closestPair(
  ready: readonly LanguagePair[],
  wanted: LanguagePair,
): LanguagePair | null {
  if (hasPair(ready, wanted)) return wanted;
  return ready.find((pair) => pair.source === wanted.source) ?? ready[0] ?? null;
}
