// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TranslateResponse } from '../../src/lib/messaging/protocol';
import { SelectionController, type SelectionView } from '../../src/lib/selection/controller';
import { readSelection, type SelectedText } from '../../src/lib/selection/read';

function select(selector: string): void {
  const node = document.querySelector(selector);
  if (!node) throw new Error(selector);
  const range = document.createRange();
  range.selectNodeContents(node);
  document.getSelection()?.removeAllRanges();
  document.getSelection()?.addRange(range);
}

describe('readSelection', () => {
  beforeEach(() => {
    document.body.innerHTML = `<p id="plain">hello world</p><p id="number">42</p>
      <div contenteditable="true"><p id="editable">secret</p></div>
      <div id="mixed"><span>before</span><div role="textbox">typed</div></div>
      <input type="password" id="password" value="hunter2">`;
  });

  it('reads ordinary text', () => {
    select('#plain');
    expect(readSelection(document)?.text).toBe('hello world');
  });

  it.each(['#editable', '#mixed', '#number'])('ignores %s', (selector) => {
    select(selector);
    expect(readSelection(document)).toBeNull();
  });

  it('ignores everything while a password field has focus', () => {
    select('#plain');
    document.querySelector<HTMLInputElement>('#password')?.focus();
    expect(readSelection(document)).toBeNull();
  });
});

describe('SelectionController', () => {
  const selected = (text: string): SelectedText => {
    const range = { getBoundingClientRect: () => ({}) } as Range;
    Object.assign(range, { startContainer: text, startOffset: 0 });
    return { text, range };
  };

  function setup() {
    let current: SelectedText | null = null;
    const answers: ((response: TranslateResponse) => void)[] = [];
    const view = {
      showLoading: vi.fn(),
      showTranslation: vi.fn(),
      showError: vi.fn(),
      move: vi.fn(),
      hide: vi.fn(),
    } satisfies SelectionView;
    const highlight = { show: vi.fn(), clear: vi.fn() };
    const translate = vi.fn(
      () => new Promise<TranslateResponse>((resolve) => answers.push(resolve)),
    );
    const controller = new SelectionController({
      read: () => current,
      translate,
      pair: () => ({ source: 'en', target: 'es' }),
      view,
      highlight,
    });
    const choose = async (text: string | null): Promise<void> => {
      current = text === null ? null : selected(text);
      controller.changed();
      await vi.advanceTimersByTimeAsync(250);
    };
    return { controller, view, highlight, translate, choose, answers };
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('highlights and translates, then clears when the selection goes', async () => {
    const { controller, view, highlight, choose, answers } = setup();
    await choose('one two');
    expect(controller.active).toBe(true);
    expect(highlight.show).toHaveBeenCalledTimes(1);
    answers[0]?.({ ok: true, translation: 'uno dos' });
    await vi.advanceTimersByTimeAsync(0);
    expect(view.showTranslation).toHaveBeenCalledTimes(1);
    await choose(null);
    expect(controller.active).toBe(false);
    expect(highlight.clear).toHaveBeenCalled();
  });

  it('drops the answer for a selection that was replaced', async () => {
    const { view, choose, answers } = setup();
    await choose('first');
    await choose('second');
    answers[0]?.({ ok: true, translation: 'primero' });
    await vi.advanceTimersByTimeAsync(0);
    expect(view.showTranslation).not.toHaveBeenCalled();
  });

  it('stays closed after dismiss until the selection changes', async () => {
    const { controller, translate, choose } = setup();
    await choose('word');
    controller.dismiss();
    await choose('word');
    expect(translate).toHaveBeenCalledTimes(1);
    await choose(null);
    await choose('word');
    expect(translate).toHaveBeenCalledTimes(2);
  });

  it('shows dismissed text again once the user starts a new selection', async () => {
    const { controller, translate, choose } = setup();
    await choose('word');
    controller.dismiss();
    controller.forget();
    await choose('word');
    expect(translate).toHaveBeenCalledTimes(2);
  });

  it('refuses a selection that is too long without sending it', async () => {
    const { view, translate, choose } = setup();
    await choose('a'.repeat(5001));
    expect(translate).not.toHaveBeenCalled();
    expect(view.showError).toHaveBeenCalledWith(expect.anything(), 'too-long', expect.anything());
  });
});
