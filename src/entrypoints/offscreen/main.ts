// Offscreen documents only get chrome.runtime, so no settings or storage here.
import { browser } from 'wxt/browser';
import { isOffscreenTranslate, type IdleMessage } from '../../lib/messaging/protocol';
import { withModel } from '../../lib/model/adapter';
import { isModelMessage, type ModelAction, type ModelStatus } from '../../lib/model/protocol';
import { getTranslatorApi } from '../../lib/translator/api';
import { TranslationEngine } from '../../lib/translator/engine';
import { ModelHost } from './model-host';

const IDLE_MS = 60_000;
/** The model takes a while to load again, so keep it longer. */
const MODEL_IDLE_MS = 30 * 60_000;

const model = new ModelHost();
const chromeApi = getTranslatorApi();
const engine = new TranslationEngine(chromeApi && withModel(chromeApi, model));
let idleTimer: ReturnType<typeof setTimeout> | undefined;

function restartIdleTimer(): void {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(
    () => {
      if (model.busy) {
        restartIdleTimer();
        return;
      }
      const message: IdleMessage = { to: 'background', type: 'offscreen-idle' };
      void browser.runtime.sendMessage(message);
    },
    model.loaded ? MODEL_IDLE_MS : IDLE_MS,
  );
}

async function handleModel(action: ModelAction): Promise<ModelStatus> {
  if (action === 'download') return model.download();
  if (action === 'unload') {
    model.unload();
    engine.destroy();
  }
  return model.status();
}

browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (isModelMessage(message, 'offscreen')) {
    void handleModel(message.action).then((status) => {
      restartIdleTimer();
      sendResponse(status);
    });
    return true;
  }
  if (!isOffscreenTranslate(message)) return false;
  restartIdleTimer();
  void engine.translate(message).then((response) => {
    restartIdleTimer();
    sendResponse(response);
  });
  return true;
});

restartIdleTimer();
