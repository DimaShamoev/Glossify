import { pairName, type LanguagePair } from '../languages';
import { MAX_SELECTION_LENGTH, type TranslateErrorCode } from '../messaging/protocol';
import type { Theme } from '../settings/schema';
import { copyText } from './clipboard';
import { computePosition } from './position';

const ERRORS: Record<TranslateErrorCode, string> = {
  'not-downloaded': 'Language not downloaded. Open Glossify to download it.',
  unsupported: 'Translation needs desktop Chrome 138 or newer.',
  unavailable: 'This language pair is not available.',
  'too-long': `Selection too long (up to ${MAX_SELECTION_LENGTH.toLocaleString('en')} characters).`,
  failed: 'Translation failed. Try again.',
  stale: '',
};

const STYLES = `
  :host {
    all: initial;
    position: fixed; inset: auto; margin: 0; padding: 0; border: 0;
    background: transparent; overflow: visible;
    pointer-events: none; z-index: 2147483647;
  }
  .tip {
    box-sizing: border-box; max-width: min(320px, calc(100vw - 8px));
    padding: 6px 10px; border-radius: 8px;
    font: 500 14px/1.4 system-ui, sans-serif; overflow-wrap: anywhere;
    color-scheme: light dark;
    background: light-dark(#fff, #22252b); color: light-dark(#16181d, #f1f3f6);
    border: 1px solid light-dark(#d0d4dc, #3d424c);
    box-shadow: 0 4px 14px rgb(0 0 0 / 18%);
    animation: in 120ms ease-out;
  }
  .tip[data-variant="selection"] {
    display: flex; flex-direction: column;
    pointer-events: auto; user-select: none;
    max-width: min(420px, calc(100vw - 8px)); max-height: min(240px, 45vh);
    padding: 10px 14px 12px; border-radius: 12px; border-top: 3px solid light-dark(#4049c4, #9aa3ff);
    font-weight: 400; font-size: 15px;
  }
  .tip[data-variant="selection"] .text { overflow: auto; white-space: pre-wrap; }
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .copy {
    padding: 1px 8px; border: 1px solid light-dark(#d0d4dc, #3d424c); border-radius: 6px;
    background: transparent; color: inherit; font: 600 11px/1.6 system-ui, sans-serif;
    cursor: pointer;
  }
  .copy:hover { background: rgb(127 127 127 / 18%); }
  .copy:focus-visible { outline: 2px solid light-dark(#4049c4, #9aa3ff); }
  [hidden] { display: none !important; }
  .meta { display: block; font-size: 11px; font-weight: 600; color: light-dark(#5b6270, #a7aebb); }
  .tip[data-variant="selection"] .text { margin-top: 4px; }
  .tip[data-state="loading"] .text { color: light-dark(#5b6270, #a7aebb); }
  .tip[data-state="error"] .text { color: light-dark(#a3161a, #ff9b9b); font-size: 13px; }
  .tip[data-theme="light"] { color-scheme: light; }
  .tip[data-theme="dark"] { color-scheme: dark; }
  .text::-webkit-scrollbar { width: 6px; }
  .text::-webkit-scrollbar-thumb {
    border-radius: 3px; background: light-dark(rgb(64 73 196 / 55%), rgb(154 163 255 / 55%));
  }
  @keyframes in { from { opacity: 0; transform: translateY(2px); } }
  @media (prefers-reduced-motion: reduce) { .tip { animation: none; } }
`;

type State = 'loading' | 'result' | 'error';
export type Variant = 'word' | 'selection';

interface Elements {
  readonly host: HTMLElement;
  readonly tip: HTMLElement;
  readonly bar: HTMLElement;
  readonly meta: HTMLElement;
  readonly copy: HTMLButtonElement;
  readonly text: HTMLElement;
}

/**
 * A tooltip in a closed shadow root, so page styles cannot affect it and page
 * scripts cannot read it. A manual popover puts it in the top layer, above modal
 * dialogs and fullscreen elements.
 */
export class Tooltip {
  #elements: Elements | undefined;

  constructor(
    private readonly doc: Document,
    private readonly variant: Variant,
    private readonly theme: () => Theme,
  ) {}

  showLoading(anchor: DOMRect, pair?: LanguagePair): void {
    this.#show(anchor, 'loading', 'Translating…', pair);
  }

  showTranslation(anchor: DOMRect, text: string, pair?: LanguagePair): void {
    this.#show(anchor, 'result', text, pair);
  }

  showError(anchor: DOMRect, code: TranslateErrorCode, pair?: LanguagePair): void {
    this.#show(anchor, 'error', ERRORS[code], pair);
  }

  /** Whether an event happened inside this tooltip. */
  owns(event: Event): boolean {
    return this.#elements !== undefined && event.composedPath().includes(this.#elements.host);
  }

  move(anchor: DOMRect): void {
    const elements = this.#elements;
    if (!elements?.host.isConnected) return;
    const { host, tip } = elements;
    host.style.left = '0px';
    host.style.top = '0px';
    const { width, height } = tip.getBoundingClientRect();
    const viewport = this.doc.documentElement;
    const { left, top } = computePosition(
      anchor,
      { width, height },
      { width: viewport.clientWidth, height: viewport.clientHeight },
    );
    host.style.left = `${left}px`;
    host.style.top = `${top}px`;
  }

  /** Repaint an open tooltip after the theme setting changed. */
  refreshTheme(): void {
    if (this.#elements) this.#elements.tip.dataset['theme'] = this.theme();
  }

  hide(): void {
    this.#elements?.host.remove();
  }

  #show(anchor: DOMRect, state: State, content: string, pair?: LanguagePair): void {
    const { host, tip, bar, meta, copy, text } = this.#create();
    tip.dataset['state'] = state;
    tip.dataset['theme'] = this.theme();
    meta.textContent = pair ? pairName(pair) : '';
    bar.hidden = this.variant === 'word';
    copy.hidden = state !== 'result';
    copy.textContent = 'Copy';
    text.textContent = content;
    // Lets tests time the states without exposing any text to the page.
    host.dataset['state'] = state;
    if (!host.isConnected) this.doc.documentElement.append(host);
    if (!host.matches(':popover-open')) host.showPopover();
    this.move(anchor);
  }

  #create(): Elements {
    if (this.#elements) return this.#elements;
    const host = this.doc.createElement(
      this.variant === 'word' ? 'glossify-tooltip' : 'glossify-selection',
    );
    host.popover = 'manual';
    const root = host.attachShadow({ mode: 'closed' });
    const style = this.doc.createElement('style');
    style.textContent = STYLES;
    const tip = this.doc.createElement('div');
    tip.className = 'tip';
    tip.dataset['variant'] = this.variant;
    tip.setAttribute('role', this.variant === 'word' ? 'tooltip' : 'region');
    tip.setAttribute('aria-label', 'Translation');
    tip.setAttribute('aria-live', 'polite');
    const meta = this.doc.createElement('span');
    meta.className = 'meta';
    const text = this.doc.createElement('span');
    text.className = 'text';
    const bar = this.doc.createElement('div');
    bar.className = 'bar';
    const copy = this.doc.createElement('button');
    copy.type = 'button';
    copy.className = 'copy';
    copy.setAttribute('aria-label', 'Copy translation');
    // Pressing the button must not disturb the page's selection.
    copy.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    copy.addEventListener('click', () => {
      void copyText(this.doc, text.textContent).then((copied) => {
        copy.textContent = copied ? 'Copied' : 'Copy failed';
      });
    });
    bar.append(meta, copy);
    tip.append(bar, text);
    root.append(style, tip);
    this.#elements = { host, tip, bar, meta, copy, text };
    return this.#elements;
  }
}
