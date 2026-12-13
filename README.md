# Glossify

Hover a word or select text, and see its translation above it. Translation runs on your device with
Chrome's built-in [Translator API](https://developer.chrome.com/docs/ai/translator-api): no backend,
no external service, no analytics.

**Requires** desktop Google Chrome 138 or newer. Chromium builds without Google's translation
component will not work.

**Georgian** is not in Chrome, so it uses a second model,
[NLLB-200](https://huggingface.co/facebook/nllb-200-distilled-600M), which also runs on your device.

- About 900 MB, downloaded once from huggingface.co. Remove it again on the Languages screen.
- Much slower than Chrome's languages (see Performance), and weaker on single words than sentences.
- Licensed **CC-BY-NC-4.0: non-commercial use only**. Do not sell or monetise Glossify with it.

## Install

```sh
npm install
npm run build
```

Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select
`.output/chrome-mv3`. Click the Glossify icon, choose **Download languages**, then reload any tabs
that were already open.

## Use

Everything is in the toolbar popup. <kbd>Esc</kbd> or the arrow goes back a screen.

- **Home**: on/off, disable on this site, the language pair (only downloaded pairs can be chosen)
  and the theme: System, Light or Dark, for both the popup and the on-page translations.
- **Languages**: the 39 languages Chrome supports plus Georgian, with search, downloads, progress and retry.
- **Shortcuts**: record a hold-to-translate key; see the on/off shortcut (<kbd>Alt</kbd>+
  <kbd>Shift</kbd>+<kbd>G</kbd> by default, changed at `chrome://extensions/shortcuts`).
- **Highlight**: colour and opacity of the selection highlight, or turn selection translation off.

Selecting text takes priority over hovering. <kbd>Esc</kbd>, a click elsewhere or a new selection
clears it. Selections up to 5,000 characters are translated; form fields and editable areas are
ignored. **Copy** puts the translation on the clipboard, without any extra permission.

## Permissions

| Permission                     | Why it is needed                                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `storage`                      | Saves your settings and which language pairs you downloaded.                                              |
| `offscreen`                    | The Translator API does not work in service workers, so a hidden extension document owns the translators. |
| `unlimitedStorage`             | Stops Chrome from evicting the 900 MB Georgian model.                                                     |
| Content script on `<all_urls>` | Hover and selection translation have to work on whatever page you are reading.                            |

Extension pages also allow WebAssembly (`wasm-unsafe-eval`) and are cross-origin isolated, which
the bundled model runtime needs. All code ships in the package; only model files are downloaded.

There is no `tabs`, `activeTab` or `host_permissions` entry: the popup asks the content script for
the page's hostname. The keyboard shortcut (`commands`) needs no permission.

## Privacy

- The only network use is downloading language models. No page text is ever sent. Once the Georgian
  model is installed, its code path makes no network requests.
- The hovered or selected text goes from the page to the extension's offscreen document and stays on
  the device.
- Page text is never stored or logged. Recent word translations are cached in memory, per tab.
- Translations are shown in closed shadow roots, so page scripts cannot read them. A page can still
  tell that a tooltip or highlight appeared.
- Text is inserted with `textContent` only.

## Architecture

```
content script ──► service worker ──► offscreen document
hover, selection     routing, lifecycle   Translator instances
popup ──► Translator.create()  (downloads, from a real click)
```

```
src/entrypoints/   background, content, offscreen, popup (with its screens)
src/ui/            design tokens, components, router, React hooks
src/lib/           logic without React: languages, messaging, translator, downloads,
                   settings, hover, selection, tooltip, shortcuts, color
tests/             unit (Vitest), e2e (Playwright)
spike/             feasibility proofs
```

- The offscreen document is created on first use and closed after 60 idle seconds.
- Long selections are translated line by line in chunks checked against `inputQuota`; a newer request
  stops an older one between chunks.
- The selection is marked with the CSS Custom Highlight API, so the page's DOM is not changed. The
  native selection colour is made transparent while the highlight shows, or it would cover it.
- Text on the highlight is set to black or white, whichever reads better on that page (at least
  4.5:1).

## Downloads

Findings from the two spikes (`spike/`, Chrome 158 on Windows 11):

- A pair downloaded from an extension page works in the offscreen document after a restart with no
  network.
- **Closing the popup does not stop a download**: Chrome finishes it. The popup's promise is lost and
  `availability()` still says `downloadable`, so Glossify records each download as pending and offers
  **Resume**, which attaches to it or completes at once.
- Chrome hides whether a pair is downloaded until `create()` succeeds. Glossify keeps its own record
  and reconciles it with `availability()` each time the popup opens.
- Offline, `create()` for a missing pair can stay pending forever. The offscreen document only creates
  translators for `available` pairs, and every call has a timeout.
- Chrome sometimes refuses a download with `NotSupportedError` and accepts it on **Retry**. This also
  happens with the minimal spike extension; the cause is not known.

### Georgian

The model runs in a worker owned by the offscreen document, behind the same interface as Chrome's
translator. The download continues when the popup closes, and translation then works with no
network. It is unloaded after 30 idle minutes, holding a lot of memory until then; the next translation reloads it.

## Performance

Measured by the end-to-end test on one Windows 11 machine (Chrome 158, en→es), from the end of the
150 ms debounce to the painted tooltip:

| Case                              | Measured   | Target   |
| --------------------------------- | ---------- | -------- |
| Cached word                       | 6–32 ms    | < 50 ms  |
| New word, model loaded            | 10–45 ms   | < 300 ms |
| First word after a restart (cold) | 158–493 ms | none     |

Georgian, same machine: a word takes about 1 s, a sentence or two 1–6 s, and the first request after
idle or a restart 4–8 s.

Selection translation waits 250 ms for the selection to settle and was not timed.

## Development

```sh
npm run dev        # watch mode
npm run check      # type-check, lint, unit tests
npm run test:e2e   # build, then drive real Chrome
npm run icons      # regenerate public/icon from assets/icon.svg
```

The end-to-end test needs installed Google Chrome and a network connection. It opens a visible window
with a temporary profile, so using the mouse over that window can make it fail. It also
overwrites your clipboard. "Offline" means the
browser is pointed at a dead proxy.

## Known limitations

- Single Georgian words can come out wrong: a lone "Georgia" was translated as "The following is a
  list of the countries of Georgia".
- Only the top frame: text inside iframes is not translated.
- Hover does not detect words inside a page's own shadow DOM, or split across elements.
- Hovered words are translated without sentence context, so ambiguous words may be wrong.
- Does not run on `chrome://` pages, the Chrome Web Store or the built-in PDF viewer. `file://` pages
  need **Allow access to file URLs**.
- Swapping languages needs the reverse pair downloaded as well.
- A translation selected with the keyboard alone appears, but cannot be scrolled with the keyboard.
- No offscreen "reason" covers the Translator API. `DOM_PARSER` is declared with an honest
  justification; a Chrome Web Store reviewer could question it.

Not yet verified: Chrome 138 itself, macOS and Linux, screen readers, pressing the on/off shortcut on
a physical keyboard, Alt as the hold key, and very long selections against a real model (chunking is
unit-tested).
