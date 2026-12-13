import { describe, expect, it, vi } from 'vitest';
import { OffscreenLifecycle } from '../../src/lib/messaging/offscreen-lifecycle';
import {
  isBackgroundTranslate,
  isOffscreenTranslate,
  isTranslateResponse,
} from '../../src/lib/messaging/protocol';

const valid = {
  to: 'background',
  type: 'translate',
  source: 'en',
  target: 'es',
  text: 'house',
  mode: 'word',
};

describe('protocol guards', () => {
  it('accepts a well-formed message only for its destination', () => {
    expect(isBackgroundTranslate(valid)).toBe(true);
    expect(isOffscreenTranslate(valid)).toBe(false);
  });

  it.each([
    null,
    { ...valid, text: '' },
    { ...valid, text: 'x'.repeat(65) },
    { ...valid, source: 'xx' },
    { ...valid, target: 'en' },
    { ...valid, mode: 'novel' },
    { ...valid, mode: 'selection', text: 'x'.repeat(5001) },
  ])('rejects %j', (message) => {
    expect(isBackgroundTranslate(message)).toBe(false);
  });

  it('allows longer text for selections', () => {
    expect(isBackgroundTranslate({ ...valid, mode: 'selection', text: 'x'.repeat(5000) })).toBe(
      true,
    );
  });

  it('validates responses', () => {
    expect(isTranslateResponse({ ok: true, translation: 'casa' })).toBe(true);
    expect(isTranslateResponse({ ok: false, code: 'failed' })).toBe(true);
    expect(isTranslateResponse(undefined)).toBe(false);
    expect(isTranslateResponse({ ok: true })).toBe(false);
  });
});

function fakeHost() {
  let open = false;
  return {
    exists: vi.fn(() => Promise.resolve(open)),
    create: vi.fn(() => {
      open = true;
      return Promise.resolve();
    }),
    close: vi.fn(() => {
      open = false;
      return Promise.resolve();
    }),
  };
}

describe('OffscreenLifecycle', () => {
  it('creates one document for concurrent requests', async () => {
    const host = fakeHost();
    const lifecycle = new OffscreenLifecycle(host);
    await Promise.all([
      lifecycle.run(() => Promise.resolve(1)),
      lifecycle.run(() => Promise.resolve(2)),
    ]);
    expect(host.create).toHaveBeenCalledTimes(1);
  });

  it('does not close while a request is in flight', async () => {
    const host = fakeHost();
    const lifecycle = new OffscreenLifecycle(host);
    let finish = (): void => undefined;
    const running = lifecycle.run(() => new Promise<void>((resolve) => (finish = resolve)));
    await lifecycle.closeIfIdle();
    expect(host.close).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(host.create).toHaveBeenCalled());
    finish();
    await running;
    await lifecycle.closeIfIdle();
    expect(host.close).toHaveBeenCalledTimes(1);
  });

  it('recreates the document after closing', async () => {
    const host = fakeHost();
    const lifecycle = new OffscreenLifecycle(host);
    await lifecycle.run(() => Promise.resolve());
    const closing = lifecycle.closeIfIdle();
    await lifecycle.run(() => Promise.resolve());
    await closing;
    expect(await host.exists()).toBe(true);
  });
});
