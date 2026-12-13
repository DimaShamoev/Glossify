import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HoverController, type TooltipView } from '../../src/lib/hover/controller';
import type { HoverTarget } from '../../src/lib/hover/detector';
import type { TranslateResponse } from '../../src/lib/messaging/protocol';

const rect = {} as DOMRect;
// Two words side by side: "one" spans x 0–10, "two" spans x 20–30.
const at = (word: string, left: number): HoverTarget => ({
  word,
  contains: (x) => x >= left && x <= left + 10,
  rect: () => rect,
});
const targets = [at('one', 0), at('two', 20)];

function setup() {
  const answers: ((response: TranslateResponse) => void)[] = [];
  const view = {
    showLoading: vi.fn(),
    showTranslation: vi.fn(),
    showError: vi.fn(),
    hide: vi.fn(),
  } satisfies TooltipView;
  const translate = vi.fn(() => new Promise<TranslateResponse>((resolve) => answers.push(resolve)));
  const controller = new HoverController({
    find: (x, y) => targets.find((t) => t.contains(x, y)) ?? null,
    translate,
    pair: () => ({ source: 'en', target: 'es' }),
    view,
  });
  const hover = async (x: number): Promise<void> => {
    controller.pointerMove(x, 0);
    await vi.advanceTimersByTimeAsync(150);
  };
  const answer = async (index: number, translation: string): Promise<void> => {
    answers[index]?.({ ok: true, translation });
    await vi.advanceTimersByTimeAsync(0);
  };
  return { controller, view, translate, hover, answer, answers };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('HoverController', () => {
  it('debounces moves', async () => {
    const { controller, translate } = setup();
    controller.pointerMove(5, 0);
    await vi.advanceTimersByTimeAsync(100);
    controller.pointerMove(6, 0);
    await vi.advanceTimersByTimeAsync(100);
    expect(translate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(50);
    expect(translate).toHaveBeenCalledTimes(1);
  });

  it('never shows a result for a word the pointer has left', async () => {
    const { view, hover, answer } = setup();
    await hover(5);
    await hover(25);
    await answer(0, 'uno');
    expect(view.showTranslation).not.toHaveBeenCalled();
    await answer(1, 'dos');
    expect(view.showTranslation).toHaveBeenCalledExactlyOnceWith(rect, 'dos');
  });

  it('shows a cached word without asking again', async () => {
    const { view, translate, hover, answer } = setup();
    await hover(5);
    await answer(0, 'uno');
    await hover(50);
    await hover(5);
    expect(translate).toHaveBeenCalledTimes(1);
    expect(view.showTranslation).toHaveBeenCalledTimes(2);
    expect(view.showLoading).not.toHaveBeenCalled();
  });

  it('shows loading only for slow answers, and errors', async () => {
    const { view, hover, answers } = setup();
    await hover(5);
    await vi.advanceTimersByTimeAsync(100);
    expect(view.showLoading).toHaveBeenCalledTimes(1);
    answers[0]?.({ ok: false, code: 'not-downloaded' });
    await vi.advanceTimersByTimeAsync(0);
    expect(view.showError).toHaveBeenCalledExactlyOnceWith(rect, 'not-downloaded');
  });

  it('stays closed after Escape until the pointer leaves the word', async () => {
    const { controller, translate, hover } = setup();
    await hover(5);
    controller.dismiss();
    await hover(6);
    expect(translate).toHaveBeenCalledTimes(1);
    await hover(50);
    await hover(5);
    expect(translate).toHaveBeenCalledTimes(2);
  });
});
