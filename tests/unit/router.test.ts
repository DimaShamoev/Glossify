import { describe, expect, it } from 'vitest';
import { INITIAL_STACK, stackReducer } from '../../src/lib/router/stack';

const push = (state = INITIAL_STACK) =>
  stackReducer(state, { type: 'push', route: { name: 'languages' } });

describe('stackReducer', () => {
  it('pushes and pops, keeping the leaving screen until it has slid out', () => {
    const pushed = push();
    expect(pushed.stack.map((entry) => entry.route.name)).toEqual(['home', 'languages']);
    const popped = stackReducer(pushed, { type: 'pop' });
    expect(popped.stack).toHaveLength(1);
    expect(popped.leaving?.route.name).toBe('languages');
    expect(stackReducer(popped, { type: 'left' }).leaving).toBeNull();
  });

  it('never pops the home screen or pushes the same screen twice', () => {
    expect(stackReducer(INITIAL_STACK, { type: 'pop' })).toBe(INITIAL_STACK);
    const pushed = push();
    expect(push(pushed)).toBe(pushed);
  });

  it('gives a reopened screen a new identity', () => {
    const again = push(stackReducer(push(), { type: 'pop' }));
    expect(again.stack.at(-1)?.id).toBe(2);
  });
});
