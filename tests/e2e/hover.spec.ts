import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { launch, OFFLINE_ARGS, panelButton, tooltipText, tooltipTheme } from './chrome';

// Available inside extension pages, where page.evaluate() runs these calls.
declare const chrome: { storage: { local: { set(items: object): Promise<void> } } };

const WORDS = ['house', 'dog', 'water', 'book', 'window', 'river', 'bread', 'school', 'flower'];
const SENTENCE = 'The house is big. The dog drinks water.';
const PAGE = `<!doctype html><meta charset="utf-8"><title>Fixture</title>
<style>body{font:28px/3 sans-serif;margin:80px 40px}span{margin-right:24px}</style>
<p>${WORDS.map((word) => `<span id="${word}">${word}</span>`).join(' ')}</p>
<p><span id="sentence">${SENTENCE}</span></p>
<p style="background:#111;color:#eee;padding:0 12px"><span id="dark">A green tree.</span></p>
<p><code id="code">house</code></p><textarea id="input">house</textarea>`;

const DEBOUNCE_MS = 150;

let profile: string;
let url: string;
let running: BrowserContext | undefined;
const server = createServer((_request, response) => {
  response.setHeader('content-type', 'text/html');
  response.end(PAGE);
});

test.beforeAll(async () => {
  profile = await mkdtemp(join(tmpdir(), 'glossify-e2e-'));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

test.afterAll(async () => {
  await running?.close();
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
});

async function hover(page: Page, selector: string): Promise<void> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} is not visible`);
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
}

/** Selects an element's text by dragging across it. */
async function drag(page: Page, selector: string): Promise<void> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} is not visible`);
  await page.mouse.move(box.x + 1, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
}

const leave = (page: Page): Promise<void> => page.mouse.move(5, 5);
const tooltip = (page: Page) => page.locator('glossify-tooltip');
const panel = (page: Page) => page.locator('glossify-selection');
const highlighted = (page: Page): Promise<boolean> =>
  page.evaluate(() => CSS.highlights.has('glossify-selection'));
const styles = (page: Page): Promise<string> =>
  page.evaluate(() =>
    document.adoptedStyleSheets
      .flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText))
      .join('\n'),
  );

/** Clicks the copy button, which sits in the top right corner of the panel. */
async function copyAndPaste(page: Page): Promise<string> {
  const box = await panel(page).boundingBox();
  if (!box) throw new Error('no panel');
  await page.mouse.click(box.x + box.width - 32, box.y + 22);
  await expect.poll(() => panelButton(page)).toBe('Copied');
  await page.locator('#input').fill('');
  await page.locator('#input').press('Control+V');
  const pasted = await page.locator('#input').inputValue();
  await page.locator('#input').fill('house');
  await page.locator('#input').blur();
  return pasted;
}

/** Milliseconds from the pointer reaching a word to its painted translation. */
async function timeHover(page: Page, selector: string): Promise<number> {
  await leave(page);
  await expect(tooltip(page)).toHaveCount(0);
  const elapsed = page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let moved = 0;
        addEventListener('mousemove', (event) => (moved = event.timeStamp), { once: true });
        const observer = new MutationObserver(() => {
          if (!document.querySelector('glossify-tooltip[data-state="result"]')) return;
          observer.disconnect();
          requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - moved)));
        });
        observer.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributeFilter: ['data-state'],
        });
      }),
  );
  await hover(page, selector);
  return Math.round((await elapsed) - DEBOUNCE_MS);
}

async function fixture(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto(url);
  return page;
}

/** The popup, opened as a tab so it can be driven. */
async function openPopup(context: BrowserContext, extensionUrl: string): Promise<Page> {
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 360, height: 600 });
  await popup.goto(`${extensionUrl}/popup.html`);
  return popup;
}

const top = (popup: Page) => popup.locator('.screen[data-position="top"]');

async function open(popup: Page, row: 'Languages' | 'Shortcuts' | 'Highlight'): Promise<void> {
  await top(popup)
    .getByRole('button', { name: new RegExp(`^${row}`) })
    .click();
  await expect(popup.locator('.screen[data-position="top"]')).toHaveAttribute(
    'data-route',
    row.toLowerCase(),
  );
}

async function home(popup: Page): Promise<void> {
  await popup.keyboard.press('Escape');
  await expect(popup.locator('.screen')).toHaveCount(1);
}

/**
 * Chrome sometimes refuses a download for a while (NotSupportedError), with or
 * without this extension. Press Retry as a user would, and say so.
 */
async function downloaded(popup: Page, done: Locator, pair: string): Promise<void> {
  const retry = popup.getByRole('button', { name: `Retry ${pair}` });
  for (let attempt = 1; ; attempt++) {
    await expect(done.or(retry).first()).toBeVisible({ timeout: 3 * 60_000 });
    if (await done.isVisible()) return;
    expect(attempt, `${pair} kept failing`).toBeLessThan(5);
    console.log(`${pair}: Chrome refused the download, pressing Retry`);
    await popup.waitForTimeout(5_000);
    await retry.click();
  }
}

const packStatus = (popup: Page, pair: string) =>
  top(popup).locator(`[data-pair="${pair}"]`).getByRole('status');

test('download, hover, select and configure from the popup, then work offline', async () => {
  const { context, extensionUrl } = await launch(profile, [
    '--host-resolver-rules=MAP glossify.test 127.0.0.1',
  ]);
  running = context;
  let popup = await openPopup(context, extensionUrl);

  await test.step('starts empty and downloads a pair', async () => {
    await expect(popup.getByText('No languages downloaded yet.')).toBeVisible();
    await popup.screenshot({ path: 'test-results/home-empty.png' });
    await popup.getByRole('button', { name: 'Download languages' }).click();
    await popup.getByRole('button', { name: 'Download English → Spanish' }).click();
    const ready = packStatus(popup, 'en>es').getByText('Ready', { exact: true });
    await downloaded(popup, ready, 'English → Spanish');
    await popup.screenshot({ path: 'test-results/languages.png' });
    await home(popup);
    await expect(popup.getByLabel('Translate to')).toHaveValue('es');
    await expect(popup.getByLabel('Translate to').locator('option')).toHaveText(['Spanish']);
    await expect(popup.getByRole('button', { name: 'Swap languages' })).toBeDisabled();
  });

  await test.step('resumes a download after the popup closes', async () => {
    await open(popup, 'Languages');
    await popup.getByRole('button', { name: 'Download English → French' }).click();
    await popup.close();
    // Chrome aborts a navigation started while the old renderer is going away.
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    popup = await openPopup(context, extensionUrl);
    await popup.getByRole('button', { name: 'Resume English → French' }).click();
    const both = popup.getByRole('button', { name: /^Languages 2 downloaded/ });
    await downloaded(popup, both, 'English → French');
    await expect(popup.getByLabel('Translate to').locator('option')).toHaveCount(2);
    await popup.screenshot({ path: 'test-results/home.png' });
  });

  await test.step('takes the height of its content, up to 600px', async () => {
    const height = () => popup.evaluate(() => document.body.getBoundingClientRect().height);
    const home_ = await height();
    expect(home_).toBeLessThan(600);
    await open(popup, 'Languages');
    await expect.poll(height).toBe(600);
    await home(popup);
    await expect.poll(height).toBe(home_);
  });

  await test.step('keeps scroll position and focus when going back', async () => {
    const sites = Array.from({ length: 30 }, (_, i) => `site-${i}.example`);
    await popup.evaluate(
      (disabledSites) => chrome.storage.local.set({ settings: { disabledSites } }),
      sites,
    );
    await popup.getByText('Disabled sites (30)').click();
    const body = top(popup).locator('.screen-body');
    await body.evaluate((element) => (element.scrollTop = 120));
    // Activate from the keyboard: a mouse click would scroll the row into view.
    const row = popup.getByRole('button', { name: /^Shortcuts/ });
    await row.evaluate((element) => {
      element.focus({ preventScroll: true });
    });
    await popup.keyboard.press('Enter');
    await expect(popup.getByRole('heading', { name: 'Shortcuts', exact: true })).toBeVisible();
    await home(popup);
    expect(await body.evaluate((element) => element.scrollTop)).toBe(120);
    await expect(row).toBeFocused();
    await popup.evaluate(() => chrome.storage.local.set({ settings: {} }));
  });

  await test.step('searches, and navigates with reduced motion in the dark theme', async () => {
    await popup.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
    await open(popup, 'Languages');
    const search = popup.getByRole('searchbox', { name: 'Search languages' });
    await search.fill('deutsch');
    const available = popup.getByRole('list', { name: 'Available' });
    await expect(available.getByRole('listitem')).toHaveCount(1);
    await popup.screenshot({ path: 'test-results/languages-dark.png' });
    await search.fill('zzz');
    await expect(popup.getByText('No language matches')).toBeVisible();
    // The first Escape clears the search, the second goes back.
    await search.press('Escape');
    await expect(search).toHaveValue('');
    await home(popup);
    await popup.screenshot({ path: 'test-results/home-dark.png' });
    await popup.emulateMedia({ reducedMotion: null, colorScheme: null });
  });

  const page = await fixture(context);

  await test.step('shows a translation above the hovered word', async () => {
    await hover(page, '#house');
    await expect.poll(() => tooltipText(page)).toMatch(/casa/i);
    const word = await page.locator('#house').boundingBox();
    const tip = await tooltip(page).boundingBox();
    expect((tip?.y ?? 0) + (tip?.height ?? 0)).toBeLessThanOrEqual(word?.y ?? 0);
    await page.screenshot({ path: 'test-results/tooltip.png' });
    await page.keyboard.press('Escape');
    await expect(tooltip(page)).toHaveCount(0);
    for (const selector of ['#code', '#input']) {
      await leave(page);
      await hover(page, selector);
      await page.waitForTimeout(600);
      await expect(tooltip(page)).toHaveCount(0);
    }
  });

  await test.step('latency', async () => {
    const fresh: number[] = [];
    for (const word of WORDS.slice(2)) fresh.push(await timeHover(page, `#${word}`));
    const cached: number[] = [];
    for (const word of WORDS.slice(2)) cached.push(await timeHover(page, `#${word}`));
    console.log(`new word, model loaded (ms after debounce): ${fresh.join(', ')}`);
    console.log(`cached word (ms after debounce): ${cached.join(', ')}`);
    expect(Math.max(...fresh)).toBeLessThan(300);
    expect(Math.max(...cached)).toBeLessThan(50);
    await leave(page);
  });

  await test.step('translates and highlights a selection without touching the DOM', async () => {
    const before = await page.locator('body').innerHTML();
    await drag(page, '#sentence');
    await expect.poll(() => tooltipText(page, 'glossify-selection')).toMatch(/casa.*perro/is);
    expect(await highlighted(page)).toBe(true);
    // Only our two tooltip hosts may differ, and they live outside <body>.
    expect(await page.locator('body').innerHTML()).toBe(before);
    const selection = await page.locator('#sentence').boundingBox();
    const box = await panel(page).boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(selection?.y ?? 0);
    await page.screenshot({ path: 'test-results/selection.png' });
    expect(await copyAndPaste(page)).toMatch(/casa.*perro/is);
    // Focusing the field to paste ends the selection; make it again.
    await page.mouse.click(5, 5);
    await drag(page, '#sentence');
    await expect(panel(page)).toHaveCount(1);

    // Selection has priority over hover.
    await hover(page, '#book');
    await page.waitForTimeout(600);
    await expect(tooltip(page)).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    expect(await highlighted(page)).toBe(false);

    // After a click elsewhere the same text translates again, and a right click
    // (to copy it, say) leaves the translation open.
    await page.mouse.click(5, 5);
    await drag(page, '#sentence');
    await expect(panel(page)).toHaveCount(1);
    await page.locator('#sentence').click({ button: 'right' });
    await page.waitForTimeout(400);
    await expect(panel(page)).toHaveCount(1);
    await page.keyboard.press('Escape');
    // Also closes the context menu.
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await leave(page);
    await hover(page, '#book');
    await expect(tooltip(page)).toHaveCount(1);
  });

  await test.step('clears on outside click and ignores form fields', async () => {
    await page.mouse.click(5, 5);
    await drag(page, '#dark');
    await expect.poll(() => tooltipText(page, 'glossify-selection')).toMatch(/árbol/i);
    await page.screenshot({ path: 'test-results/selection-dark.png' });
    await page.mouse.click(5, 5);
    await expect(panel(page)).toHaveCount(0);

    await page.locator('#input').selectText();
    await page.waitForTimeout(700);
    await expect(panel(page)).toHaveCount(0);
    await page.mouse.click(5, 5);
  });

  await test.step('copies on a plain http page too', async () => {
    const insecure = await context.newPage();
    await insecure.goto(url.replace('127.0.0.1', 'glossify.test'));
    expect(await insecure.evaluate(() => isSecureContext)).toBe(false);
    await drag(insecure, '#sentence');
    await expect.poll(() => tooltipText(insecure, 'glossify-selection')).toMatch(/perro/i);
    expect(await copyAndPaste(insecure)).toMatch(/casa.*perro/is);
    await insecure.close();
    await page.bringToFront();
  });

  await test.step('applies highlight changes to the open tab', async () => {
    await drag(page, '#sentence');
    await expect(panel(page)).toHaveCount(1);
    expect(await styles(page)).toContain('rgba(255, 213, 74, 0.6)');
    await popup.bringToFront();
    await open(popup, 'Highlight');
    await popup.waitForTimeout(400);
    await popup.screenshot({ path: 'test-results/highlight.png' });
    await popup.getByRole('radio', { name: 'Blue' }).check();
    await expect.poll(() => styles(page)).toContain('rgba(142, 203, 255, 0.6)');
    await popup.getByRole('switch', { name: 'Translate selected text' }).uncheck();
    await expect(panel(page)).toHaveCount(0);
    expect(await highlighted(page)).toBe(false);
    await popup.getByRole('switch', { name: 'Translate selected text' }).check();
    await home(popup);
  });

  await test.step('switches theme in the popup and on the page', async () => {
    // The page asks for light, so only the setting can turn things dark.
    await page.emulateMedia({ colorScheme: 'light' });
    await popup.emulateMedia({ colorScheme: 'light' });
    await page.bringToFront();
    await page.mouse.click(5, 5);
    await drag(page, '#sentence');
    await expect(panel(page)).toHaveCount(1);
    await popup.bringToFront();
    const themeButton = (name: string) => popup.locator('.segmented label', { hasText: name });
    const background = () => popup.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await themeButton('Dark').click();
    await expect.poll(background).toBe('rgb(21, 23, 28)');
    // The open translation follows without being reopened.
    await expect.poll(() => tooltipTheme(page, 'glossify-selection')).toBe('dark');
    await page.bringToFront();
    await page.screenshot({ path: 'test-results/theme-dark-page.png' });
    await popup.bringToFront();
    await popup.screenshot({ path: 'test-results/theme-dark.png' });
    await popup.reload();
    await expect.poll(background).toBe('rgb(21, 23, 28)');
    await themeButton('Light').click();
    await expect.poll(background).toBe('rgb(246, 247, 249)');
    await themeButton('System').click();
    await popup.emulateMedia({ colorScheme: null });
    await page.emulateMedia({ colorScheme: null });
    await page.bringToFront();
    await page.mouse.click(5, 5);
    await popup.bringToFront();
  });

  await test.step('records a hold key', async () => {
    await open(popup, 'Shortcuts');
    await expect(popup.getByTestId('toggle-shortcut')).toHaveText('AltShiftG');
    await popup.getByRole('button', { name: 'Record key' }).click();
    await popup.keyboard.press('q');
    await expect(popup.getByText('it types into text fields')).toBeVisible();
    await popup.screenshot({ path: 'test-results/shortcuts.png' });
    // Escape while recording only cancels the recording.
    await popup.getByRole('button', { name: 'Record key' }).click();
    await popup.keyboard.press('Escape');
    await expect(popup.getByRole('heading', { name: 'Shortcuts', exact: true })).toBeVisible();

    await page.bringToFront();
    await page.mouse.click(5, 5);
    await hover(page, '#house');
    await page.waitForTimeout(600);
    await expect(tooltip(page)).toHaveCount(0);
    await page.keyboard.down('q');
    await expect.poll(() => tooltipText(page)).toMatch(/casa/i);
    await page.keyboard.up('q');
    await expect(tooltip(page)).toHaveCount(0);

    await popup.bringToFront();
    await popup.getByRole('button', { name: 'Reset' }).click();
    await home(popup);
  });

  await test.step('disables the current site', async () => {
    // The popup reads the active tab, so make the fixture the active one.
    await page.bringToFront();
    await popup.reload();
    const site = popup.getByRole('switch', { name: 'Enabled on 127.0.0.1' });
    await expect(site).toBeChecked();
    await site.click();
    await expect(site).not.toBeChecked();
    await leave(page);
    await hover(page, '#house');
    await page.waitForTimeout(600);
    await expect(tooltip(page)).toHaveCount(0);
    await site.click();
    await expect(site).toBeChecked();
    await leave(page);
    await hover(page, '#house');
    await expect.poll(() => tooltipText(page)).toMatch(/casa/i);
  });

  await context.close();

  await test.step('works after a restart with no network', async () => {
    const offline = await launch(profile, OFFLINE_ARGS);
    running = offline.context;
    const probe = await offline.context.newPage();
    await expect(probe.goto('https://example.com')).rejects.toThrow();
    await probe.close();
    const tab = await fixture(offline.context);
    console.log(`first word after restart, offline (ms): ${await timeHover(tab, '#house')}`);
    await expect.poll(() => tooltipText(tab)).toMatch(/casa/i);
    await leave(tab);
    await drag(tab, '#sentence');
    await expect.poll(() => tooltipText(tab, 'glossify-selection')).toMatch(/perro/i);
  });
});
