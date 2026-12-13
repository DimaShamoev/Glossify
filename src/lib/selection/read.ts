export interface SelectedText {
  readonly text: string;
  readonly range: Range;
}

const EDITABLE = [
  'input',
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable="false" i])',
  '[role="textbox"]',
].join(',');

function inEditable(node: Node): boolean {
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest(EDITABLE) != null;
}

/** The current selection, or null if there is none we are willing to read. */
export function readSelection(doc: Document): SelectedText | null {
  const selection = doc.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  if (doc.designMode === 'on') return null;
  // A focused form field has its own selection; never look at it.
  if (doc.activeElement && inEditable(doc.activeElement)) return null;

  const range = selection.getRangeAt(0);
  if (inEditable(range.startContainer) || inEditable(range.endContainer)) return null;
  const container = range.commonAncestorContainer;
  if (
    container instanceof Element &&
    [...container.querySelectorAll(EDITABLE)].some((element) => range.intersectsNode(element))
  ) {
    return null;
  }

  const text = selection.toString().trim();
  return /\p{L}/u.test(text) ? { text, range: range.cloneRange() } : null;
}

export function sameSelection(a: SelectedText, b: SelectedText): boolean {
  return (
    a.text === b.text &&
    a.range.startContainer === b.range.startContainer &&
    a.range.startOffset === b.range.startOffset &&
    a.range.endContainer === b.range.endContainer &&
    a.range.endOffset === b.range.endOffset
  );
}
