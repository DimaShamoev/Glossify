import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { OffscreenLifecycle } from '../lib/messaging/offscreen-lifecycle';
import {
  failure,
  isBackgroundTranslate,
  isIdleMessage,
  isTranslateResponse,
  type OffscreenMessage,
  type TranslateResponse,
} from '../lib/messaging/protocol';
import { isModelMessage, isModelStatus, type ModelMessage } from '../lib/model/protocol';
import type { Settings } from '../lib/settings/schema';
import { loadSettings, updateSettings, watchSettings } from '../lib/settings/store';

const OFFSCREEN_PATH = '/offscreen.html';
const TOGGLE_COMMAND = 'toggle-enabled';

/** Shows on the toolbar icon that translation is off. */
function showState({ enabled }: Settings): void {
  void browser.action.setBadgeText({ text: enabled ? '' : 'OFF' });
}

export default defineBackground(() => {
  browser.commands.onCommand.addListener((command) => {
    if (command !== TOGGLE_COMMAND) return;
    void updateSettings((current) => ({ enabled: !current.enabled }));
  });
  watchSettings(showState);
  void loadSettings().then(showState);

  const offscreen = new OffscreenLifecycle({
    async exists() {
      const contexts = await browser.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'],
      });
      return contexts.length > 0;
    },
    create: () =>
      browser.offscreen.createDocument({
        url: OFFSCREEN_PATH,
        // No offscreen reason covers the Translator API; this is the closest.
        reasons: ['DOM_PARSER', 'WORKERS'],
        justification:
          'Hosts the on-device Translator API and model worker; service workers cannot.',
      }),
    close: () => browser.offscreen.closeDocument(),
  });

  async function forward(message: OffscreenMessage): Promise<TranslateResponse> {
    try {
      const response: unknown = await offscreen.run(() => browser.runtime.sendMessage(message));
      return isTranslateResponse(response) ? response : failure('failed');
    } catch {
      return failure('failed');
    }
  }

  async function forwardModel({ action }: ModelMessage): Promise<unknown> {
    const message: ModelMessage = { to: 'offscreen', type: 'model', action };
    const response: unknown = await offscreen.run(() => browser.runtime.sendMessage(message));
    return isModelStatus(response) ? response : null;
  }

  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (isIdleMessage(message)) {
      void offscreen.closeIfIdle();
      return false;
    }
    if (isModelMessage(message, 'background')) {
      void forwardModel(message).then(sendResponse, () => {
        sendResponse(null);
      });
      return true;
    }
    if (!isBackgroundTranslate(message)) return false;
    void forward({ ...message, to: 'offscreen' }).then(sendResponse);
    return true; // keep the channel open for the async response
  });
});
