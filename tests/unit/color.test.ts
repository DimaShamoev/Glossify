import { describe, expect, it } from 'vitest';
import {
  BLACK,
  blend,
  contrast,
  hexToHsl,
  hexToRgb,
  highlightColors,
  hslToHex,
  WHITE,
} from '../../src/lib/color';

describe('colour', () => {
  it('round-trips through HSL', () => {
    for (const hex of ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000']) {
      expect(hslToHex(hexToHsl(hex))).toBe(hex);
    }
  });

  it('keeps highlighted text readable for any colour, opacity and page', () => {
    const colors = ['#000000', '#ffffff', '#ffd54a', '#4049c4', '#808080', '#ff0000'];
    for (const hex of colors) {
      for (const opacity of [0.1, 0.5, 1]) {
        for (const page of [WHITE, BLACK]) {
          const { text } = highlightColors(hex, opacity, page);
          const seen = blend(hexToRgb(hex), page, opacity);
          expect(contrast(seen, text === '#000000' ? BLACK : WHITE)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});
