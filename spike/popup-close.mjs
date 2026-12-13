// What happens to a download when the real toolbar popup closes mid-way?
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const extensionPath = fileURLToPath(new URL('./popup-extension', import.meta.url));
const profile = await mkdtemp(join(tmpdir(), 'glossify-popup-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chrome',
  headless: false,
  viewport: null,
  ignoreDefaultArgs: true,
  args: [
    `--user-data-dir=${profile}`,
    '--remote-debugging-pipe',
    '--enable-unsafe-extension-debugging',
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ],
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
  const cdp = await context.browser().newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: extensionPath });
  const url = `chrome-extension://${id}/popup.html`;
  const helper = await context.newPage();
  await helper.goto(url);
  const web = await context.newPage();
  await web.goto('about:blank');

  // The action popup is not a Playwright page, so talk to its target directly.
  let messageId = 0;
  const waiting = new Map();
  cdp.on('Target.receivedMessageFromTarget', ({ message }) => {
    const data = JSON.parse(message);
    waiting.get(data.id)?.(data);
  });
  const popupTargets = async () => {
    const { targetInfos } = await cdp.send('Target.getTargets');
    const tabs = context.pages().length;
    const all = targetInfos.filter((t) => t.url === url);
    return { all, tabs };
  };

  async function openPopup() {
    const before = new Set((await popupTargets()).all.map((t) => t.targetId));
    for (let attempt = 1; ; attempt++) {
      await web.bringToFront();
      try {
        await helper.evaluate(async () => {
          const window = await chrome.windows.getCurrent();
          await chrome.windows.update(window.id, { state: "minimized" });
          await chrome.windows.update(window.id, { state: "normal", focused: true });
          await new Promise((resolve) => setTimeout(resolve, 300));
          await chrome.action.openPopup();
        });
        break;
      } catch (error) {
        if (attempt === 5) throw error;
        await sleep(2000);
      }
    }
    await sleep(700);
    const target = (await popupTargets()).all.find((t) => !before.has(t.targetId));
    if (!target) throw new Error('popup did not open');
    const { sessionId } = await cdp.send('Target.attachToTarget', {
      targetId: target.targetId,
      flatten: false,
    });
    const send = (method, params) =>
      new Promise((resolve) => {
        const call = ++messageId;
        waiting.set(call, resolve);
        cdp
          .send('Target.sendMessageToTarget', {
            sessionId,
            message: JSON.stringify({ id: call, method, params }),
          })
          .catch(() => resolve({ result: {} })); // the popup is gone
      });
    const run = async (expression) =>
      (await send('Runtime.evaluate', { expression, userGesture: true, returnByValue: true })).result
        ?.result?.value;
    const open = async () => (await popupTargets()).all.some((t) => t.targetId === target.targetId);
    return { send, run, open, targetId: target.targetId };
  }

  const state = (popup) => popup.run('JSON.stringify(window.state)').then(JSON.parse);
  const availability = (popup, lang) =>
    popup.send('Runtime.evaluate', {
      expression: `Translator.availability({sourceLanguage:'en',targetLanguage:'${lang}'})`,
      awaitPromise: true,
      returnByValue: true,
    }).then((r) => r.result.result.value);
  const close = (popup) => cdp.send('Target.closeTarget', { targetId: popup.targetId });

  async function until(popup, test, limit = 240_000) {
    const start = Date.now();
    for (;;) {
      const current = await state(popup);
      if (test(current) || current.error || Date.now() - start > limit) {
        return { ...current, seconds: (Date.now() - start) / 1000 };
      }
      await sleep(250);
    }
  }

  for (const hold of [false, true]) {
    const popup = await openPopup();
    await popup.run(`window.holdEscape = ${hold}`);
    for (const type of ['rawKeyDown', 'keyUp']) {
      void popup.send('Input.dispatchKeyEvent', {
        type,
        key: 'Escape',
        code: 'Escape',
        windowsVirtualKeyCode: 27,
        nativeVirtualKeyCode: 27,
      });
      await sleep(200);
    }
    await sleep(500);
    console.log(`Escape, preventDefault=${hold}: popup still open =`, await popup.open());
    if (await popup.open()) await close(popup);
    await sleep(500);
  }

  // Reopen at once, while the download is still running, and resume.
  for (const lang of ["fr", "de"]) {
    let popup = await openPopup();
    await popup.run(`void window.start('${lang}')`);
    const atClose = await until(popup, (s) => s.progress > 0 || s.done);
    await close(popup);
    popup = await openPopup();
    console.log(`[${lang}] closed at`, atClose.progress, "reopened; availability:", await availability(popup, lang));
    await popup.run(`void window.start('${lang}')`);
    console.log(`[${lang}] resumed:`, await until(popup, (s) => s.done));
    await close(popup);
    await sleep(500);
  }
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
}
