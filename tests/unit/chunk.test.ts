import { describe, expect, it, vi } from 'vitest';
import type { TranslatorInstance } from '../../src/lib/translator/api';
import { splitText, translateLong } from '../../src/lib/translator/chunk';

const pair = { source: 'en', target: 'es' } as const;

function fake(inputQuota = 10_000) {
  const translate = vi.fn((text: string) => Promise.resolve(text.toUpperCase()));
  const translator: TranslatorInstance = {
    inputQuota,
    measureInputUsage: (text) => Promise.resolve(text.length),
    translate,
    destroy: () => undefined,
  };
  return { translator, translate };
}

describe('splitText', () => {
  it('packs whole sentences up to the limit without losing text', () => {
    const text = 'One two. Three four. Five six.';
    const pieces = splitText(text, 20, 'en');
    expect(pieces).toEqual(['One two. ', 'Three four. ', 'Five six.']);
    expect(pieces.join('')).toBe(text);
  });

  it('cuts an overlong sentence at spaces, or anywhere if it has none', () => {
    expect(splitText('aaaa bbbb cccc', 6, 'en')).toEqual(['aaaa ', 'bbbb ', 'cccc']);
    expect(splitText('abcdefgh', 3, 'en')).toEqual(['abc', 'def', 'gh']);
  });
});

describe('translateLong', () => {
  it('keeps line breaks', async () => {
    const { translator } = fake();
    expect(await translateLong(translator, 'one\n\ntwo', pair, () => false)).toBe('ONE\n\nTWO');
  });

  it('splits further until each piece fits the quota', async () => {
    const { translator, translate } = fake(8);
    const result = await translateLong(translator, 'alpha beta gamma delta', pair, () => false);
    expect(result).toBe('ALPHA BETA GAMMA DELTA');
    expect(translate.mock.calls.every(([text]) => text.length <= 8)).toBe(true);
  });

  it('stops between pieces once the request is stale', async () => {
    const { translator, translate } = fake();
    let stale = false;
    translate.mockImplementation((text) => {
      stale = true;
      return Promise.resolve(text);
    });
    expect(await translateLong(translator, 'one\ntwo\nthree', pair, () => stale)).toBeNull();
    expect(translate).toHaveBeenCalledTimes(1);
  });
});
