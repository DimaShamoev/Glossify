import { describe, expect, it } from 'vitest';
import { computePosition } from '../../src/lib/tooltip/position';

const viewport = { width: 800, height: 600 };
const size = { width: 100, height: 30 };
const word = (left: number, top: number) => ({ left, top, bottom: top + 20, width: 40 });

describe('computePosition', () => {
  it('centres above the word', () => {
    expect(computePosition(word(300, 200), size, viewport)).toEqual({
      left: 270,
      top: 164,
      placement: 'above',
    });
  });

  it('flips below when there is no room above', () => {
    expect(computePosition(word(300, 10), size, viewport)).toMatchObject({
      top: 36,
      placement: 'below',
    });
  });

  it('stays on screen at the edges', () => {
    expect(computePosition(word(0, 200), size, viewport).left).toBe(4);
    expect(computePosition(word(790, 200), size, viewport).left).toBe(696);
    expect(computePosition(word(300, 700), size, viewport).top).toBe(566);
  });
});
