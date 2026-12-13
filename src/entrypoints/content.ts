import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { HoverController } from '../lib/hover/controller';
import { findWordAt, isIgnored } from '../lib/hover/detector';
import {
  failure,
  isHostnameMessage,
  isTranslateResponse,
  type BackgroundMessage,
  type TranslateRequest,
  type TranslateResponse,
} from '../lib/messaging/protocol';
import { SelectionController } from '../lib/selection/controller';
import { Highlighter } from '../lib/selection/highlighter';
import { readSelection } from '../lib/selection/read';
import { isActiveOn, type Settings } from '../lib/settings/schema';
import { loadSettings, watchSettings } from '../lib/settings/store';
import { isModifierKey, matchesHoldKey } from '../lib/shortcuts/hold-key';
import { Tooltip } from '../lib/tooltip/tooltip';

async function translate(request: TranslateRequest): Promise<TranslateResponse> {
  const message: BackgroundMessage = { ...request, to: 'background', type: 'translate' };
  try {
    const response: unknown = await browser.runtime.sendMessage(message);
    return isTranslateResponse(response) ? response : failure('failed');
  } catch {
    // The extension was reloaded or updated under this page.
    return failure('failed');
  }
}

export default defineContentScript({
  matches: ['<all_urls>'],

  async main(ctx) {
    let settings: Settings = await loadSettings();
    let segmenter = new Intl.Segmenter(settings.source, { granularity: 'word' });
    let pointer: { x: number; y: number } | undefined;
    let listening: AbortController | undefined;
    let dragging = false;
    /** Whether a non-modifier hold key is down; modifiers come with each event. */
    let keyDown = false;

    const theme = (): Settings['theme'] => settings.theme;
    const hoverTooltip = new Tooltip(document, 'word', theme);
    const hover = new HoverController({
      find: (x, y) => findWordAt(document, x, y, segmenter),
      pair: () => settings,
      view: hoverTooltip,
      translate,
    });

    const selectionTooltip = new Tooltip(document, 'selection', theme);
    const selection = new SelectionController({
      read: () => readSelection(document),
      pair: () => ({ source: settings.source, target: settings.target }),
      view: selectionTooltip,
      highlight: new Highlighter(document, () => settings.highlight),
      translate,
    });

    function isHeld(event: MouseEvent): boolean {
      const { holdKey } = settings;
      if (holdKey === null) return true;
      if (!isModifierKey(holdKey)) return keyDown;
      return {
        Alt: event.altKey,
        Control: event.ctrlKey,
        Shift: event.shiftKey,
        Meta: event.metaKey,
      }[holdKey];
    }

    const hoverPaused = (): boolean => dragging || selection.active;

    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        hover.dismiss();
        selection.dismiss();
        return;
      }
      const { holdKey } = settings;
      if (holdKey === null || !matchesHoldKey(holdKey, event) || event.repeat) return;
      // Typing that letter into a field is not a request to translate.
      if (event.target instanceof Node && isIgnored(event.target)) return;
      keyDown = true;
      // Key pressed while the pointer is already resting on a word.
      if (pointer && !hoverPaused()) hover.pointerMove(pointer.x, pointer.y);
    }

    function onKeyUp(event: KeyboardEvent): void {
      const { holdKey } = settings;
      if (holdKey === null || !matchesHoldKey(holdKey, event)) return;
      // Releasing Alt alone would otherwise move focus to Chrome's menu.
      if (event.key === 'Alt') event.preventDefault();
      keyDown = false;
      hover.reset();
    }

    function listen(signal: AbortSignal): void {
      const capture = { signal, capture: true };
      const passive = { signal, capture: true, passive: true };

      document.addEventListener(
        'mousemove',
        (event) => {
          pointer = { x: event.clientX, y: event.clientY };
          // A release outside the window sends no mouseup.
          if (dragging && event.buttons === 0) dragging = false;
          if (!hoverPaused() && isHeld(event)) hover.pointerMove(pointer.x, pointer.y);
          else hover.reset();
        },
        passive,
      );
      document.addEventListener('keydown', onKeyDown, capture);
      document.addEventListener('keyup', onKeyUp, capture);

      if (settings.selectionEnabled) {
        document.addEventListener(
          'mousedown',
          (event) => {
            // Keep the selection while using the translation's scrollbar.
            // A right click, to copy for example, is not an outside click.
            if (event.button !== 0 || selectionTooltip.owns(event)) return;
            dragging = true;
            selection.dismiss();
            hover.reset();
          },
          capture,
        );
        // A new selection, even of text that was dismissed before.
        document.addEventListener(
          'selectstart',
          () => {
            selection.forget();
          },
          capture,
        );
        document.addEventListener(
          'mouseup',
          (event) => {
            dragging = false;
            if (!selectionTooltip.owns(event)) selection.changed();
          },
          capture,
        );
        document.addEventListener(
          'selectionchange',
          () => {
            if (dragging) return;
            selection.changed();
            if (selection.active) hover.reset();
          },
          { signal },
        );
        window.addEventListener(
          'resize',
          () => {
            selection.reposition();
          },
          passive,
        );
      }

      window.addEventListener(
        'scroll',
        () => {
          hover.reset();
          selection.reposition();
        },
        passive,
      );
      const release = (): void => {
        keyDown = false;
        dragging = false;
        hover.reset();
      };
      window.addEventListener('blur', release, { signal });
      document.documentElement.addEventListener('mouseleave', () => hover.reset(), { signal });
    }

    const active = (value: Settings): boolean => isActiveOn(value, location.hostname);
    /** The settings that need listeners and state rebuilt when they change. */
    const behaviour = (value: Settings): string =>
      [active(value), value.source, value.target, value.holdKey, value.selectionEnabled].join();

    function start(): void {
      segmenter = new Intl.Segmenter(settings.source, { granularity: 'word' });
      if (!active(settings)) return;
      listening = new AbortController();
      listen(listening.signal);
    }

    function stop(): void {
      listening?.abort();
      listening = undefined;
      keyDown = false;
      dragging = false;
      hover.reset();
      selection.clear();
    }

    const onMessage = (
      message: unknown,
      _sender: unknown,
      sendResponse: (hostname: string) => void,
    ): false => {
      if (isHostnameMessage(message)) sendResponse(location.hostname);
      return false;
    };
    browser.runtime.onMessage.addListener(onMessage);

    start();
    const unwatch = watchSettings((next) => {
      const rebuild = behaviour(next) !== behaviour(settings);
      settings = next;
      if (rebuild) {
        stop();
        start();
      } else {
        // Only looks changed: repaint in place.
        selection.restyle();
        hoverTooltip.refreshTheme();
        selectionTooltip.refreshTheme();
      }
    });
    ctx.onInvalidated(() => {
      unwatch();
      browser.runtime.onMessage.removeListener(onMessage);
      stop();
    });
  },
});
