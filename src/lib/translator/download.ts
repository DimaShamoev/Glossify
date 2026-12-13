import type { LanguagePair } from '../languages';
import { toApiPair, type TranslatorApi } from './api';

// Chrome can report 0% for a long while before the first real progress event.
export const STALL_TIMEOUT_MS = 120_000;

export type PairStatus =
  | { readonly kind: 'checking' | 'unavailable' | 'downloadable' | 'interrupted' | 'ready' }
  /** `progress` is 0–1, or null when another page started the download. */
  | { readonly kind: 'downloading'; readonly progress: number | null }
  | { readonly kind: 'error'; readonly message: string };

/**
 * Status of a pair from what Chrome reports and whether we started it before.
 * A started download that Chrome does not call available was interrupted:
 * calling create() again picks it up.
 */
export function statusFrom(availability: Availability | undefined, pending: boolean): PairStatus {
  if (availability === undefined) return { kind: 'checking' };
  if (availability === 'available') return { kind: 'ready' };
  if (availability === 'unavailable') return { kind: 'unavailable' };
  if (pending) return { kind: 'interrupted' };
  if (availability === 'downloading') return { kind: 'downloading', progress: null };
  return { kind: 'downloadable' };
}

/**
 * Downloads the models for a pair. Must be called directly from a click
 * handler: create() runs before the first await, while user activation lasts.
 * Gives up if no progress arrives for a while, because offline create() can
 * stay pending forever.
 */
export async function downloadPair(
  api: TranslatorApi,
  pair: LanguagePair,
  onProgress: (loaded: number) => void,
): Promise<void> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stall = (): void => undefined;
  const stalled = new Promise<never>((_, reject) => {
    stall = () => {
      controller.abort();
      reject(new DOMException('Download stalled', 'TimeoutError'));
    };
  });
  const restart = (): void => {
    clearTimeout(timer);
    timer = setTimeout(stall, STALL_TIMEOUT_MS);
  };

  restart();
  try {
    const created = api.create({
      ...toApiPair(pair),
      signal: controller.signal,
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', (event) => {
          restart();
          onProgress(event.loaded);
        });
      },
    });
    (await Promise.race([created, stalled])).destroy();
  } finally {
    clearTimeout(timer);
  }
}

export function describeError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
      return 'Chrome needs a click to start the download. Press Retry.';
    case 'NotSupportedError':
      return 'Chrome could not download this pair. Retry shortly; if it keeps failing, check disk space.';
    case 'NetworkError':
    case 'TimeoutError':
      return 'The download stopped. Check your connection and press Retry.';
    default:
      return 'The download failed. Press Retry.';
  }
}
