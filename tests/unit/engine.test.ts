import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TranslatorApi, TranslatorInstance } from '../../src/lib/translator/api';
import { TranslationEngine } from '../../src/lib/translator/engine';

const request = { source: 'en', target: 'es', text: 'house', mode: 'word' } as const;

function fakeApi(availability: Availability = 'available') {
  const destroy = vi.fn();
  const instance: TranslatorInstance = {
    inputQuota: 100,
    measureInputUsage: (text) => Promise.resolve(text.length),
    translate: (text) => Promise.resolve(`[${text}]`),
    destroy,
  };
  const api = {
    availability: vi.fn(() => Promise.resolve(availability)),
    create: vi.fn<TranslatorApi['create']>(() => Promise.resolve(instance)),
  };
  return { api, destroy };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('TranslationEngine', () => {
  it('reuses one translator per pair and destroys it on pair change', async () => {
    const { api, destroy } = fakeApi();
    const engine = new TranslationEngine(api);
    await engine.translate(request);
    await engine.translate({ ...request, text: 'dog' });
    expect(api.create).toHaveBeenCalledTimes(1);
    await engine.translate({ ...request, target: 'fr' });
    expect(api.create).toHaveBeenCalledTimes(2);
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('answers a superseded waiting request as stale', async () => {
    const engine = new TranslationEngine(fakeApi().api);
    const results = await Promise.all(
      ['one', 'two', 'three'].map((text) => engine.translate({ ...request, text })),
    );
    expect(results).toEqual([
      { ok: true, translation: '[one]' },
      { ok: false, code: 'stale' },
      { ok: true, translation: '[three]' },
    ]);
  });

  it.each([
    ['downloadable', 'not-downloaded'],
    ['downloading', 'not-downloaded'],
    ['unavailable', 'unavailable'],
  ] as const)('never calls create() when %s', async (availability, code) => {
    const { api } = fakeApi(availability);
    expect(await new TranslationEngine(api).translate(request)).toEqual({ ok: false, code });
    expect(api.create).not.toHaveBeenCalled();
  });

  it('reports an unsupported browser', async () => {
    expect(await new TranslationEngine(undefined).translate(request)).toEqual({
      ok: false,
      code: 'unsupported',
    });
  });

  it('gives up on a create() that never settles', async () => {
    vi.useFakeTimers();
    const { api } = fakeApi();
    api.create.mockImplementation(() => new Promise(() => undefined));
    const pending = new TranslationEngine(api).translate(request);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await pending).toEqual({ ok: false, code: 'failed' });
  });
});
