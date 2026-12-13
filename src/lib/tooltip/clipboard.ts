/**
 * Puts text on the clipboard from a click. Needs no permission. The async
 * Clipboard API is missing on plain http pages, so fall back to a copy command.
 */
export async function copyText(doc: Document, text: string): Promise<boolean> {
  if (isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Blocked by the page's permissions policy: try the other way.
    }
  }
  const supply = (event: ClipboardEvent): void => {
    event.clipboardData?.setData('text/plain', text);
    event.preventDefault();
    // Keep the translation from the page's own copy handlers.
    event.stopImmediatePropagation();
  };
  window.addEventListener('copy', supply, { capture: true, once: true });
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  const copied = doc.execCommand('copy');
  window.removeEventListener('copy', supply, { capture: true });
  return copied;
}
