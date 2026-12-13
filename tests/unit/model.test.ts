import { describe, expect, it, vi } from 'vitest';
import { LANGUAGE_CODES } from '../../src/lib/languages';
import { sentences, withModel, type ModelRunner } from '../../src/lib/model/adapter';
import { needsModel, NLLB_CODES } from '../../src/lib/model/nllb';
import type { TranslatorApi } from '../../src/lib/translator/api';
import { TranslationEngine } from '../../src/lib/translator/engine';

function setup(installed: boolean) {
  const chrome = {
    availability: vi.fn(() => Promise.resolve<Availability>('unavailable')),
    create: vi.fn(() => Promise.reject(new Error('not for Chrome'))),
  } satisfies TranslatorApi;
  const model = {
    isInstalled: () => Promise.resolve(installed),
    load: vi.fn(() => Promise.resolve()),
    translate: vi.fn((text: string, source: string, target: string) =>
      Promise.resolve(`[${source}>${target}] ${text}`),
    ),
  } satisfies ModelRunner;
  return { chrome, model, engine: new TranslationEngine(withModel(chrome, model)) };
}

const request = { source: 'en', target: 'ka', mode: 'word', text: 'house' } as const;

describe('the model for languages Chrome lacks', () => {
  it('has a code for every language', () => {
    expect(LANGUAGE_CODES.filter((code) => !NLLB_CODES[code])).toEqual([]);
  });

  it('is needed only for pairs involving Georgian', () => {
    expect(needsModel({ source: 'en', target: 'ka' })).toBe(true);
    expect(needsModel({ source: 'ka', target: 'ru' })).toBe(true);
    expect(needsModel({ source: 'en', target: 'ru' })).toBe(false);
  });

  it('translates Georgian pairs through the engine without asking Chrome', async () => {
    const { engine, chrome } = setup(true);
    await expect(engine.translate(request)).resolves.toEqual({
      ok: true,
      translation: '[eng_Latn>kat_Geor] house',
    });
    expect(chrome.create).not.toHaveBeenCalled();
  });

  it('never downloads the model from a hover', async () => {
    const { engine, model } = setup(false);
    await expect(engine.translate(request)).resolves.toEqual({ ok: false, code: 'not-downloaded' });
    expect(model.load).not.toHaveBeenCalled();
  });

  it('gives the model one sentence at a time', async () => {
    const { engine, model } = setup(true);
    await engine.translate({ ...request, mode: 'selection', text: 'One. Two.' });
    expect(model.translate).toHaveBeenCalledTimes(2);
    expect(sentences('One.  Two. ', 'en')).toEqual(['One.', 'Two.']);
  });

  it('leaves other pairs to Chrome', async () => {
    const { engine, chrome } = setup(true);
    await engine.translate({ ...request, target: 'es' });
    expect(chrome.availability).toHaveBeenCalled();
  });
});
