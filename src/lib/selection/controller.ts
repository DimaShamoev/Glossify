import type { LanguagePair } from '../languages';
import {
  MAX_SELECTION_LENGTH,
  type TranslateErrorCode,
  type TranslateRequest,
  type TranslateResponse,
} from '../messaging/protocol';
import { sameSelection, type SelectedText } from './read';

export const SELECTION_DELAY_MS = 250;

export interface SelectionView {
  showLoading(anchor: DOMRect, pair: LanguagePair): void;
  showTranslation(anchor: DOMRect, text: string, pair: LanguagePair): void;
  showError(anchor: DOMRect, code: TranslateErrorCode, pair: LanguagePair): void;
  move(anchor: DOMRect): void;
  hide(): void;
}

export interface SelectionDependencies {
  read(): SelectedText | null;
  translate(request: TranslateRequest): Promise<TranslateResponse>;
  pair(): LanguagePair;
  view: SelectionView;
  highlight: { show(range: Range): void; clear(): void };
}

/** Translates settled selections and drops answers for ones that are gone. */
export class SelectionController {
  #current: SelectedText | undefined;
  /** Closed with Escape or an outside click: stays closed until it changes. */
  #dismissed: SelectedText | undefined;
  #generation = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly deps: SelectionDependencies) {}

  /** Whether a selection translation is on screen; hover pauses while it is. */
  get active(): boolean {
    return this.#current !== undefined;
  }

  /** Call when the selection may have changed and the pointer is not dragging. */
  changed(): void {
    clearTimeout(this.#timer);
    const next = this.deps.read();
    if (!next) {
      this.#dismissed = undefined;
      this.clear();
      return;
    }
    if (this.#current && sameSelection(this.#current, next)) return;
    if (this.#dismissed && sameSelection(this.#dismissed, next)) return;
    this.#dismissed = undefined;
    this.clear();
    this.#timer = setTimeout(() => void this.#translate(next), SELECTION_DELAY_MS);
  }

  /** The user started selecting again: the same text may be shown again. */
  forget(): void {
    this.#dismissed = undefined;
  }

  dismiss(): void {
    this.#dismissed = this.#current ?? this.#dismissed;
    this.clear();
  }

  clear(): void {
    clearTimeout(this.#timer);
    this.#generation += 1;
    this.#current = undefined;
    this.deps.view.hide();
    this.deps.highlight.clear();
  }

  /** Follow the text after scrolling or resizing. */
  reposition(): void {
    if (this.#current) this.deps.view.move(this.#current.range.getBoundingClientRect());
  }

  /** Repaint after the highlight colour changed. */
  restyle(): void {
    if (this.#current) this.deps.highlight.show(this.#current.range);
  }

  async #translate(selected: SelectedText): Promise<void> {
    const generation = ++this.#generation;
    this.#current = selected;
    const { view, highlight } = this.deps;
    const pair = this.deps.pair();
    const anchor = (): DOMRect => selected.range.getBoundingClientRect();
    highlight.show(selected.range);

    if (selected.text.length > MAX_SELECTION_LENGTH) {
      view.showError(anchor(), 'too-long', pair);
      return;
    }
    view.showLoading(anchor(), pair);
    const response = await this.deps.translate({
      source: pair.source,
      target: pair.target,
      text: selected.text,
      mode: 'selection',
    });
    if (generation !== this.#generation) return;
    if (response.ok) view.showTranslation(anchor(), response.translation, pair);
    else if (response.code === 'stale') this.clear();
    else view.showError(anchor(), response.code, pair);
  }
}
