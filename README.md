<div align="center">

<img src="public/icon/128.png" width="80" alt="Glossify logo">

# Glossify

**Read any page in your language. A Manifest V3 extension that translates the word you hover and the text you select, right on your device.**

![Visitors](https://visitor-badge.laobi.icu/badge?page_id=dimashamoev.Glossify)
![Version](https://img.shields.io/badge/version-0.2.0-2e6f50)
![Manifest](https://img.shields.io/badge/manifest-V3-2e6f50)
![Chrome](https://img.shields.io/badge/chrome-138%2B-2e6f50)
![TypeScript](https://img.shields.io/badge/typescript-6-2e6f50)
![Node](https://img.shields.io/badge/node-%E2%89%A522-2e6f50)

[Overview](#overview) · [Features](#features) · [Installation](#installation) ·
[Languages](#languages) · [Development](#development) · [Limitations](#known-limitations)

</div>

<br>

## Overview

Glossify shows a translation above the word you hover or the text you select, so you can keep reading
without switching tabs. It runs on Chrome's built-in
[Translator API](https://developer.chrome.com/docs/ai/translator-api): no backend, no external
service, no analytics. No page text ever leaves your computer.

## Features

- **Hover to translate**: point at a word and its translation appears above it.
- **Select to translate**: up to 5,000 characters at once, with a **Copy** button.
- **On-device**: the only network use is downloading language models.
- **40 languages**: the 39 that Chrome supports, plus Georgian.
- **Hold-to-translate**: record a key so translations appear only while you hold it.
- **Make it yours**: System, Light or Dark theme, and your own highlight colour and opacity.
- **Controls**: on/off switch, disable on a single site, and <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>G</kbd>
  to toggle from the keyboard.

## Installation

Requires desktop **Google Chrome 138+** and **Node.js 22+**. Chromium builds without Google's
translation component will not work.

```sh
git clone https://github.com/DimaShamoev/Glossify.git
cd Glossify
npm install
npm run build
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `.output/chrome-mv3` folder.
3. Click the Glossify icon and choose **Download languages**.
4. Reload any tabs that were already open.

To change the keyboard shortcut, go to `chrome://extensions/shortcuts`.

## Languages

<table>
  <tr>
    <th>Languages</th>
    <th>Model</th>
    <th>Download</th>
    <th>Speed for a new word</th>
  </tr>
  <tr>
    <td>39 languages</td>
    <td>Chrome's built-in Translator API</td>
    <td>Per language pair, managed by Chrome</td>
    <td>10–45 ms</td>
  </tr>
  <tr>
    <td>Georgian</td>
    <td><a href="https://huggingface.co/facebook/nllb-200-distilled-600M">NLLB-200</a></td>
    <td>About 900 MB, once, from huggingface.co</td>
    <td>About 1 s</td>
  </tr>
</table>

Speeds were measured on one Windows 11 machine with Chrome 158, with the model already loaded.

> [!IMPORTANT]
> The Georgian model is licensed **CC-BY-NC-4.0: non-commercial use only**. Do not sell or monetise
> Glossify with it. You can remove the model on the Languages screen.

## Development

<table>
  <tr>
    <th>Command</th>
    <th>Description</th>
  </tr>
  <tr>
    <td><code>npm run dev</code></td>
    <td>Watch mode</td>
  </tr>
  <tr>
    <td><code>npm run build</code></td>
    <td>Build into <code>.output/chrome-mv3</code></td>
  </tr>
  <tr>
    <td><code>npm run check</code></td>
    <td>Type check, lint and unit tests</td>
  </tr>
  <tr>
    <td><code>npm run test:e2e</code></td>
    <td>Build, then drive real Chrome</td>
  </tr>
  <tr>
    <td><code>npm run icons</code></td>
    <td>Regenerate <code>public/icon</code> from <code>assets/icon.svg</code></td>
  </tr>
</table>

The end-to-end test needs installed Google Chrome and a network connection. It opens a visible window,
so keep the mouse away from it. It also overwrites your clipboard.

```
src/entrypoints/   background, content script, offscreen document, popup
src/ui/            design tokens, components, router, React hooks
src/lib/           logic without React: translator, messaging, downloads, settings, hover, selection
scripts/           icon generation
tests/             unit (Vitest) and end-to-end (Playwright)
spike/             feasibility proofs
```

The content script sends text to the service worker, which passes it to an offscreen document that
holds the translators. The offscreen document closes after 60 idle seconds, or after 30 idle minutes
when the Georgian model is loaded.

## Permissions

| Permission                     | Why it is needed                                                  |
| ------------------------------ | ----------------------------------------------------------------- |
| `storage`                      | Saves your settings and which language pairs you downloaded       |
| `offscreen`                    | The Translator API does not work in service workers               |
| `unlimitedStorage`             | Stops Chrome from evicting the 900 MB Georgian model              |
| Content script on `<all_urls>` | Hover and selection translation have to work on any page you read |

## Known limitations

- Single Georgian words can come out wrong, and Georgian is much slower than other languages.
- Hovered words are translated without sentence context, so ambiguous words may be wrong.
- Text inside iframes or a page's own shadow DOM may not be translated.
- Swapping languages needs the reverse pair downloaded as well.
- Does not run on `chrome://` pages, the Chrome Web Store or the built-in PDF viewer. `file://` pages
  need **Allow access to file URLs**.
- If a language download fails, **Retry** usually works.
- Not yet verified on Chrome 138 itself, macOS, Linux or with screen readers.
