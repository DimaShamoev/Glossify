import { MAX_TEXT_LENGTH } from '../messaging/protocol';

export interface WordSpan {
  readonly word: string;
  readonly start: number;
  readonly end: number;
}

// Segment a window around the caret, not the whole node, which may be huge.
const WINDOW = 200;

/**
 * Words touching the caret offset. A caret sits between characters, so both
 * the character after and before it are candidates; the caller keeps the one
 * whose box actually contains the pointer.
 */
export function wordsAtOffset(text: string, offset: number, segmenter: Intl.Segmenter): WordSpan[] {
  const from = Math.max(0, offset - WINDOW);
  const segments = segmenter.segment(text.slice(from, offset + WINDOW));
  const spans: WordSpan[] = [];
  for (const index of [offset - from, offset - from - 1]) {
    const segment = index < 0 ? undefined : segments.containing(index);
    if (!segment?.isWordLike) continue;
    const { segment: word, index: at } = segment;
    // Must contain a letter: numbers need no translation.
    if (word.length > MAX_TEXT_LENGTH || !/\p{L}/u.test(word)) continue;
    const start = from + at;
    if (!spans.some((span) => span.start === start)) {
      spans.push({ word, start, end: start + word.length });
    }
  }
  return spans;
}
