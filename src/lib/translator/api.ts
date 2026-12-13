import type { LanguagePair } from '../languages';

/** The part of a Translator instance we use. */
export interface TranslatorInstance {
  /** Largest input one translate() call accepts, in the units measureInputUsage() reports. */
  readonly inputQuota: number;
  /** Set by translators slower than Chrome's. */
  readonly timeoutMs?: number;
  measureInputUsage(text: string, options?: { signal?: AbortSignal }): Promise<number>;
  translate(text: string, options?: { signal?: AbortSignal }): Promise<string>;
  destroy(): void;
}

/** The part of the global `Translator` we use; replaceable in tests. */
export interface TranslatorApi {
  availability(pair: TranslatorCreateCoreOptions): Promise<Availability>;
  create(options: TranslatorCreateOptions): Promise<TranslatorInstance>;
  /** Set where create() is known to be slow. */
  createTimeoutMs?(pair: TranslatorCreateCoreOptions): number | undefined;
}

export function getTranslatorApi(): TranslatorApi | undefined {
  return 'Translator' in globalThis ? Translator : undefined;
}

export function toApiPair({ source, target }: LanguagePair): TranslatorCreateCoreOptions {
  return { sourceLanguage: source, targetLanguage: target };
}
