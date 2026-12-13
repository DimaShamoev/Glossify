import { pairKey } from '../languages';
import { failure, type TranslateRequest, type TranslateResponse } from '../messaging/protocol';
import { toApiPair, type TranslatorApi, type TranslatorInstance } from './api';
import { translateLong } from './chunk';
import { withTimeout } from './timeout';

const CREATE_TIMEOUT_MS = 10_000;
const TRANSLATE_TIMEOUT_MS = 5_000;

interface Job {
  readonly request: TranslateRequest;
  readonly resolve: (response: TranslateResponse) => void;
}

/**
 * Runs translations one at a time with one translator per language pair.
 * There is only one mouse pointer, so only the newest waiting request matters:
 * an older one that has not started yet, or a long one between two chunks, is
 * answered as stale.
 */
export class TranslationEngine {
  #current: { key: string; translator: TranslatorInstance } | undefined;
  #waiting: Job | undefined;
  #running = false;

  constructor(private readonly api: TranslatorApi | undefined) {}

  translate(request: TranslateRequest): Promise<TranslateResponse> {
    return new Promise((resolve) => {
      this.#waiting?.resolve(failure('stale'));
      this.#waiting = { request, resolve };
      void this.#drain();
    });
  }

  destroy(): void {
    this.#current?.translator.destroy();
    this.#current = undefined;
  }

  async #drain(): Promise<void> {
    if (this.#running) return;
    this.#running = true;
    while (this.#waiting) {
      const { request, resolve } = this.#waiting;
      this.#waiting = undefined;
      resolve(await this.#execute(request));
    }
    this.#running = false;
  }

  async #execute(request: TranslateRequest): Promise<TranslateResponse> {
    const { api } = this;
    if (!api) return failure('unsupported');
    try {
      const key = pairKey(request);
      if (this.#current?.key !== key) {
        this.destroy();
        const pair = toApiPair(request);
        const availability = await withTimeout(() => api.availability(pair), CREATE_TIMEOUT_MS);
        if (availability === 'unavailable') return failure('unavailable');
        // Never start a download from here: only the popup may, and
        // create() for a missing pair can hang when offline.
        if (availability !== 'available') return failure('not-downloaded');
        const translator = await withTimeout(
          (signal) => api.create({ ...pair, signal }),
          api.createTimeoutMs?.(pair) ?? CREATE_TIMEOUT_MS,
        );
        this.#current = { key, translator };
      }
      const { translator } = this.#current;
      if (request.mode === 'selection') {
        const long = await translateLong(translator, request.text, request, () => !!this.#waiting);
        return long === null ? failure('stale') : { ok: true, translation: long };
      }
      const translation = await withTimeout(
        (signal) => translator.translate(request.text, { signal }),
        translator.timeoutMs ?? TRANSLATE_TIMEOUT_MS,
      );
      return { ok: true, translation };
    } catch (error) {
      this.destroy();
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'QuotaExceededError') return failure('too-long');
      return failure(name === 'NotAllowedError' ? 'not-downloaded' : 'failed');
    }
  }
}
