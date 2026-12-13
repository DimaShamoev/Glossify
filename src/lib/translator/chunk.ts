import type { LanguageCode } from '../languages';
import type { TranslatorInstance } from './api';
import { withTimeout } from './timeout';

export const CHUNK_LENGTH = 1_000;
const TIMEOUT_MS = 15_000;
const UNSPACED: readonly LanguageCode[] = ['ja', 'th', 'zh', 'zh-Hant'];

/** Packs whole sentences into pieces of at most `limit` characters. */
export function splitText(text: string, limit: number, language: LanguageCode): string[] {
  const sentences = new Intl.Segmenter(language, { granularity: 'sentence' }).segment(text);
  const pieces: string[] = [];
  let current = '';
  for (const { segment } of sentences) {
    for (let rest = segment; rest !== '';) {
      if (current.length + rest.length <= limit) {
        current += rest;
        break;
      }
      if (current !== '') {
        pieces.push(current);
        current = '';
        continue;
      }
      // One sentence longer than the limit: cut at a space where possible.
      const space = rest.lastIndexOf(' ', limit);
      const cut = space > 0 ? space + 1 : limit;
      pieces.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
  }
  if (current !== '') pieces.push(current);
  return pieces;
}

/** Translates one piece, halving it while it exceeds the translator's quota. */
async function translatePiece(
  translator: TranslatorInstance,
  piece: string,
  source: LanguageCode,
  isStale: () => boolean,
): Promise<string[] | null> {
  if (isStale()) return null;
  const usage = await withTimeout(
    (signal) => translator.measureInputUsage(piece, { signal }),
    translator.timeoutMs ?? TIMEOUT_MS,
  );
  if (usage > translator.inputQuota && piece.length > 1) {
    const results: string[] = [];
    for (const half of splitText(piece, Math.ceil(piece.length / 2), source)) {
      const translated = await translatePiece(translator, half, source, isStale);
      if (!translated) return null;
      results.push(...translated);
    }
    return results;
  }
  const result = await withTimeout(
    (signal) => translator.translate(piece, { signal }),
    translator.timeoutMs ?? TIMEOUT_MS,
  );
  return [result.trim()];
}

/**
 * Translates long text line by line, so line breaks survive. Returns null as
 * soon as the request is stale.
 */
export async function translateLong(
  translator: TranslatorInstance,
  text: string,
  { source, target }: { source: LanguageCode; target: LanguageCode },
  isStale: () => boolean,
): Promise<string | null> {
  const joiner = UNSPACED.includes(target) ? '' : ' ';
  const lines: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const results: string[] = [];
    for (const piece of line.trim() === '' ? [] : splitText(line, CHUNK_LENGTH, source)) {
      const translated = await translatePiece(translator, piece, source, isStale);
      if (!translated) return null;
      results.push(...translated);
    }
    lines.push(results.join(joiner));
  }
  return lines.join('\n');
}
