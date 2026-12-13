// Proves: a pair downloaded on the options page works in the offscreen
// document, after a browser restart, with all network access blocked.
// Needs installed Google Chrome: Playwright's Chromium has no translation models.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const extensionPath = fileURLToPath(new URL('./extension', import.meta.url));
const profile = await mkdtemp(join(tmpdir(), 'glossify-spike-'));
// A dead proxy cuts the whole browser off the network, including downloads.
const OFFLINE = ['--proxy-server=127.0.0.1:9', '--proxy-bypass-list=<-loopback>'];

async function launch(extraArgs = []) {
  // Playwright's default flags disable component updates, which the
  // translation library is delivered through, so pass a minimal set instead.
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: false,
    ignoreDefaultArgs: true,
    args: [
      `--user-data-dir=${profile}`,
      '--remote-debugging-pipe',
      '--enable-unsafe-extension-debugging',
      '--no-first-run',
      '--no-default-browser-check',
      ...extraArgs,
      'about:blank',
    ],
  });
  const cdp = await context.browser().newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: extensionPath });
  const page = await context.newPage();
  await page.goto(`chrome-extension://${id}/options.html`);
  return { context, page };
}

const ask = (page, sourceLanguage, targetLanguage) =>
  page.evaluate((message) => chrome.runtime.sendMessage(message), {
    to: 'sw',
    sourceLanguage,
    targetLanguage,
    text: 'house',
  });

let passed = false;
const started = Date.now();
const step = (name) => console.log(`-- ${Math.round((Date.now() - started) / 1000)}s ${name}`);
try {
  let { context, page } = await launch();
  console.log('Chrome', context.browser().version(), 'profile', profile);
  console.log('[online]  offscreen before download:', await ask(page, 'en', 'es'));

  step("clicking download");
  await page.click('#download');
  await page.waitForFunction(
    () => /^(done|failed)/.test(document.getElementById('status').textContent),
    undefined,
    { timeout: 420_000 },
  );
  const download = await page.textContent('#status');
  console.log('[online]  options page download:', download);
  console.log('[online]  offscreen after download:', await ask(page, 'en', 'es'));
  step("closing online browser");
  await context.close();
  step("relaunching offline");

  ({ context, page } = await launch(OFFLINE));
  step("offline browser ready");
  const network = await context.newPage();
  const blocked = await network.goto('https://example.com').then(
    () => false,
    () => true,
  );
  await network.close();
  step(`network blocked: ${blocked}`);
  const offline = await ask(page, 'en', 'es');
  console.log('[offline] offscreen, downloaded pair:', offline);
  const control = await ask(page, 'en', 'ja');
  console.log('[offline] offscreen, never-downloaded pair:', control);
  await context.close();

  passed = blocked && offline.ok && !control.ok;
} finally {
  await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
}
console.log(passed ? 'SPIKE PASSED' : 'SPIKE FAILED');
process.exitCode = passed ? 0 : 1;
