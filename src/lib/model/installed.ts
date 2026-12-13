// Every extension page shares one Cache Storage, so the popup can see this
// without waking the offscreen document.
import { MODEL } from './nllb';

const MARKER_CACHE = 'glossify-model';
/** Where Transformers.js keeps downloaded files. */
const FILES_CACHE = 'transformers-cache';
// Only a key: Cache Storage refuses chrome-extension: URLs, and nothing is fetched.
const marker = `https://glossify.invalid/installed/${MODEL.revision}`;

export async function isModelInstalled(): Promise<boolean> {
  const found = await (await caches.open(MARKER_CACHE)).match(marker);
  return found !== undefined && (await caches.has(FILES_CACHE));
}

/** Call once the model has loaded from the downloaded files. */
export async function markModelInstalled(): Promise<void> {
  await (await caches.open(MARKER_CACHE)).put(marker, new Response('ok'));
}

export async function removeModel(): Promise<void> {
  await caches.delete(MARKER_CACHE);
  await caches.delete(FILES_CACHE);
}
