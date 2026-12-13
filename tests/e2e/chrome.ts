import { fileURLToPath } from 'node:url';
import { chromium, type BrowserContext, type Page } from '@playwright/test';

const extensionPath = fileURLToPath(new URL('../../.output/chrome-mv3', import.meta.url));

/** A dead proxy cuts the whole browser off the network. */
export const OFFLINE_ARGS = ['--proxy-server=127.0.0.1:9'];

/**
 * Installed Google Chrome is required: Playwright's Chromium has no
 * translation models, and Playwright's default flags block their download.
 */
export async function launch(
  profile: string,
  extraArgs: readonly string[] = [],
): Promise<{ context: BrowserContext; extensionUrl: string }> {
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
      ...extraArgs,
      'about:blank',
    ],
  });
  const browser = context.browser();
  if (!browser) throw new Error('No browser');
  const cdp = await browser.newBrowserCDPSession();
  // Not in Playwright's protocol types.
  const send = cdp.send.bind(cdp) as unknown as (
    method: string,
    params: object,
  ) => Promise<{ id: string }>;
  const { id } = await send('Extensions.loadUnpacked', { path: extensionPath });
  return { context, extensionUrl: `chrome-extension://${id}` };
}

interface DomNode {
  localName: string;
  nodeValue: string;
  attributes?: string[];
  children?: DomNode[];
  shadowRoots?: DomNode[];
}

function find(root: DomNode, matches: (node: DomNode) => boolean): DomNode | undefined {
  const queue = [root];
  for (let node = queue.pop(); node; node = queue.pop()) {
    if (matches(node)) return node;
    queue.push(...(node.children ?? []), ...(node.shadowRoots ?? []));
  }
  return undefined;
}

/** The theme a tooltip was painted with. */
export async function tooltipTheme(
  page: Page,
  host: 'glossify-tooltip' | 'glossify-selection',
): Promise<string | undefined> {
  const session = await page.context().newCDPSession(page);
  const { root } = await session.send('DOM.getDocument', { depth: -1, pierce: true });
  await session.detach();
  const element = find(root, (node) => node.localName === host);
  const tip =
    element && find(element, (node) => node.attributes?.join(' ').includes('class tip') ?? false);
  const attributes = tip?.attributes ?? [];
  return attributes[attributes.indexOf('data-theme') + 1];
}

/** Text of the button in the open selection panel. */
export async function panelButton(page: Page): Promise<string | null> {
  const session = await page.context().newCDPSession(page);
  const { root } = await session.send('DOM.getDocument', { depth: -1, pierce: true });
  await session.detach();
  const button = find(root, (node) => node.localName === 'button');
  return button?.children?.[0]?.nodeValue ?? null;
}

/**
 * Reads a tooltip's translation through its closed shadow root, or null if the
 * tooltip is closed.
 */
export async function tooltipText(
  page: Page,
  host: 'glossify-tooltip' | 'glossify-selection' = 'glossify-tooltip',
): Promise<string | null> {
  const session = await page.context().newCDPSession(page);
  const { root } = await session.send('DOM.getDocument', { depth: -1, pierce: true });
  await session.detach();
  const element = find(root, (node) => node.localName === host);
  const text =
    element && find(element, (node) => node.attributes?.join(' ').includes('class text') ?? false);
  return text ? (text.children?.[0]?.nodeValue ?? '') : null;
}
