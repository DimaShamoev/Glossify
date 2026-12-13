import { LruCache } from '../cache/lru';
import { pairKey, type LanguagePair } from '../languages';
import type {
  TranslateErrorCode,
  TranslateRequest,
  TranslateResponse,
} from '../messaging/protocol';
import type { HoverTarget } from './detector';

export const DEBOUNCE_MS = 150;
/** Fast answers skip the loading state, so it does not flash. */
export const LOADING_DELAY_MS = 100;
const CACHE_SIZE = 500;

export interface TooltipView {
  showLoading(anchor: DOMRect): void;
  showTranslation(anchor: DOMRect, text: string): void;
  showError(anchor: DOMRect, code: TranslateErrorCode): void;
  hide(): void;
}

export interface HoverDependencies {
  find(x: number, y: number): HoverTarget | null;
  translate(request: TranslateRequest): Promise<TranslateResponse>;
  pair(): LanguagePair;
  view: TooltipView;
}

/**
 * Decides what the tooltip shows as the pointer moves. Every change of word
 * bumps `#generation`, so a late answer for a word the pointer has left is
 * never shown.
 */
export class HoverController {
  readonly #cache = new LruCache<string>(CACHE_SIZE);
  #x = 0;
  #y = 0;
  #generation = 0;
  #target: HoverTarget | undefined;
  #dismissed: HoverTarget | undefined;
  #debounce: ReturnType<typeof setTimeout> | undefined;
  #loading: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly deps: HoverDependencies) {}

  pointerMove(x: number, y: number): void {
    this.#x = x;
    this.#y = y;
    clearTimeout(this.#debounce);
    if (this.#target) {
      if (this.#target.contains(x, y)) return;
      this.reset();
    }
    if (this.#dismissed?.contains(x, y)) return;
    this.#dismissed = undefined;
    this.#debounce = setTimeout(() => void this.#settle(), DEBOUNCE_MS);
  }

  /** Hide and forget the current word (scroll, blur, settings change). */
  reset(): void {
    this.#generation += 1;
    this.#target = undefined;
    clearTimeout(this.#debounce);
    clearTimeout(this.#loading);
    this.deps.view.hide();
  }

  /** Escape: stay closed until the pointer leaves this word. */
  dismiss(): void {
    const target = this.#target;
    this.reset();
    this.#dismissed = target;
  }

  async #settle(): Promise<void> {
    const target = this.deps.find(this.#x, this.#y);
    if (!target) return;
    this.#target = target;
    const generation = ++this.#generation;
    const { view } = this.deps;
    const { source, target: to } = this.deps.pair();
    const key = `${pairKey({ source, target: to })}>${target.word}`;

    const cached = this.#cache.get(key);
    if (cached !== undefined) {
      view.showTranslation(target.rect(), cached);
      return;
    }

    this.#loading = setTimeout(() => {
      view.showLoading(target.rect());
    }, LOADING_DELAY_MS);
    const response = await this.deps.translate({
      source,
      target: to,
      text: target.word,
      mode: 'word',
    });
    if (response.ok) this.#cache.set(key, response.translation);
    if (generation !== this.#generation) return;
    clearTimeout(this.#loading);

    // The page may have moved under a resting pointer while we waited.
    if (!target.contains(this.#x, this.#y)) this.reset();
    else if (response.ok) view.showTranslation(target.rect(), response.translation);
    else if (response.code === 'stale') this.reset();
    else view.showError(target.rect(), response.code);
  }
}
