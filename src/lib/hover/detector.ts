import { wordsAtOffset } from './words';

export interface HoverTarget {
  readonly word: string;
  /** Whether the point is inside one of the word's boxes, as laid out now. */
  contains(x: number, y: number): boolean;
  rect(): DOMRect;
}

const IGNORED = [
  'input',
  'textarea',
  'select',
  'option',
  'pre',
  'code',
  'kbd',
  'samp',
  '[contenteditable]:not([contenteditable="false" i])',
  '[role="textbox"]',
].join(',');

export function isIgnored(node: Node): boolean {
  const element = node instanceof Element ? node : node.parentElement;
  return (
    element === null || element.closest(IGNORED) !== null || node.ownerDocument?.designMode === 'on'
  );
}

interface Caret {
  readonly node: Node;
  readonly offset: number;
}

function caretAt(doc: Document, x: number, y: number): Caret | null {
  if ('caretPositionFromPoint' in doc) {
    const position = doc.caretPositionFromPoint(x, y);
    return position ? { node: position.offsetNode, offset: position.offset } : null;
  }
  // Fallback for browsers without the standard method.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  const range = (doc as Document).caretRangeFromPoint(x, y);
  return range ? { node: range.startContainer, offset: range.startOffset } : null;
}

const hits = (rect: DOMRect, x: number, y: number): boolean =>
  x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;

export function findWordAt(
  doc: Document,
  x: number,
  y: number,
  segmenter: Intl.Segmenter,
): HoverTarget | null {
  const caret = caretAt(doc, x, y);
  if (!caret || !(caret.node instanceof Text) || isIgnored(caret.node)) return null;

  for (const { word, start, end } of wordsAtOffset(caret.node.data, caret.offset, segmenter)) {
    const range = doc.createRange();
    range.setStart(caret.node, start);
    range.setEnd(caret.node, end);
    const contains = (px: number, py: number): boolean =>
      range.toString() === word && [...range.getClientRects()].some((r) => hits(r, px, py));
    // The caret snaps to the nearest text, even far from the pointer.
    if (!contains(x, y)) continue;
    return {
      word,
      contains,
      rect: () => range.getBoundingClientRect(),
    };
  }
  return null;
}
