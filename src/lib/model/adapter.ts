/** Presents the model as a TranslatorApi, so the engine treats it like Chrome's. */
import { isLanguageCode, type LanguageCode, type LanguagePair } from '../languages';
import type { TranslatorApi } from '../translator/api';
import { needsModel, NLLB_CODES } from './nllb';

export interface ModelRunner {
  isInstalled(): Promise<boolean>;
  load(): Promise<void>;
  /** Takes NLLB language codes. */
  translate(text: string, source: string, target: string): Promise<string>;
}

// The first load reads about 900 MB; a sentence can take many seconds.
export const MODEL_LOAD_TIMEOUT_MS = 120_000;
export const MODEL_TRANSLATE_TIMEOUT_MS = 90_000;
/** Characters per chunk: small, so a stale long selection stops quickly. */
const QUOTA = 300;

/** NLLB is trained on single sentences and drops text when given several. */
export function sentences(text: string, language: LanguageCode): string[] {
  return Array.from(
    new Intl.Segmenter(language, { granularity: 'sentence' }).segment(text),
    ({ segment }) => segment.trim(),
  ).filter((sentence) => sentence !== '');
}

function modelPair(options: TranslatorCreateCoreOptions): LanguagePair | null {
  const { sourceLanguage: source, targetLanguage: target } = options;
  if (!isLanguageCode(source) || !isLanguageCode(target)) return null;
  return needsModel({ source, target }) ? { source, target } : null;
}

/** Uses the model for the pairs that need it, and Chrome for the rest. */
export function withModel(chrome: TranslatorApi, model: ModelRunner): TranslatorApi {
  return {
    createTimeoutMs: (options) => (modelPair(options) ? MODEL_LOAD_TIMEOUT_MS : undefined),
    async availability(options) {
      if (!modelPair(options)) return chrome.availability(options);
      return (await model.isInstalled()) ? 'available' : 'downloadable';
    },
    async create(options) {
      const pair = modelPair(options);
      if (!pair) return chrome.create(options);
      await model.load();
      const source = NLLB_CODES[pair.source];
      const target = NLLB_CODES[pair.target];
      return {
        inputQuota: QUOTA,
        timeoutMs: MODEL_TRANSLATE_TIMEOUT_MS,
        measureInputUsage: (text) => Promise.resolve(text.length),
        async translate(text) {
          const results: string[] = [];
          for (const sentence of sentences(text, pair.source)) {
            results.push(await model.translate(sentence, source, target));
          }
          return results.join(' ');
        },
        destroy: () => undefined,
      };
    },
  };
}
