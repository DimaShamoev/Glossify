import { BLACK, highlightColors, luminance, WHITE, type Rgb } from '../color';
import type { Highlight as HighlightSetting } from '../settings/schema';

const NAME = 'glossify-selection';

function parseColor(value: string): { rgb: Rgb; alpha: number } | null {
  const [r, g, b, alpha = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
  if (!value.startsWith('rgb') || r === undefined || g === undefined || b === undefined) {
    return null;
  }
  return { rgb: { r, g, b }, alpha };
}

/** The colour painted behind the range, guessing from the text colour if unset. */
function backgroundOf(range: Range): Rgb {
  const node = range.startContainer;
  const start = node instanceof Element ? node : node.parentElement;
  for (let element = start; element; element = element.parentElement) {
    const color = parseColor(getComputedStyle(element).backgroundColor);
    if (color && color.alpha > 0.5) return color.rgb;
  }
  const text = start ? parseColor(getComputedStyle(start).color) : null;
  return text && luminance(text.rgb) > 0.5 ? BLACK : WHITE;
}

/**
 * Marks the selected range with the CSS Custom Highlight API, which leaves the
 * page's DOM untouched. The native selection paints over custom highlights, so
 * it is made transparent while ours is shown.
 */
export class Highlighter {
  #sheet: CSSStyleSheet | undefined;

  constructor(
    private readonly doc: Document,
    private readonly setting: () => HighlightSetting,
  ) {}

  show(range: Range): void {
    const { color, opacity } = this.setting();
    const colors = highlightColors(color, opacity, backgroundOf(range));
    this.#sheet ??= new CSSStyleSheet();
    this.#sheet.replaceSync(
      `::highlight(${NAME}) { background-color: ${colors.background}; color: ${colors.text}; }
       ::selection { background-color: transparent !important; color: inherit !important; }`,
    );
    if (!this.doc.adoptedStyleSheets.includes(this.#sheet)) {
      this.doc.adoptedStyleSheets = [...this.doc.adoptedStyleSheets, this.#sheet];
    }
    CSS.highlights.set(NAME, new Highlight(range));
  }

  clear(): void {
    if (!this.#sheet) return;
    CSS.highlights.delete(NAME);
    this.doc.adoptedStyleSheets = this.doc.adoptedStyleSheets.filter((s) => s !== this.#sheet);
  }
}
