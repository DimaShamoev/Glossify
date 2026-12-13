import { isLanguageCode, type LanguagePair } from '../languages';

export type TranslateErrorCode =
  'not-downloaded' | 'unsupported' | 'unavailable' | 'too-long' | 'failed' | 'stale';

export type TranslateResponse =
  | { readonly ok: true; readonly translation: string }
  | { readonly ok: false; readonly code: TranslateErrorCode };

export type TranslateMode = 'word' | 'selection';

export interface TranslateRequest extends LanguagePair {
  readonly text: string;
  readonly mode: TranslateMode;
}

/** Longest word we will translate; anything longer is not a word. */
export const MAX_TEXT_LENGTH = 64;
export const MAX_SELECTION_LENGTH = 5_000;

const LIMITS: Record<TranslateMode, number> = {
  word: MAX_TEXT_LENGTH,
  selection: MAX_SELECTION_LENGTH,
};

/** Content script (or extension page) to service worker. */
export type BackgroundMessage = TranslateRequest & {
  readonly to: 'background';
  readonly type: 'translate';
};

/** Service worker to offscreen document. */
export type OffscreenMessage = TranslateRequest & {
  readonly to: 'offscreen';
  readonly type: 'translate';
};

/** Offscreen document to service worker: nothing left to do, close me. */
export interface IdleMessage {
  readonly to: 'background';
  readonly type: 'offscreen-idle';
}

export function failure(code: TranslateErrorCode): TranslateResponse {
  return { ok: false, code };
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function isTranslate(value: unknown, destination: 'background' | 'offscreen'): boolean {
  const message = record(value);
  return (
    message !== null &&
    message['to'] === destination &&
    message['type'] === 'translate' &&
    typeof message['text'] === 'string' &&
    message['text'].length > 0 &&
    (message['mode'] === 'word' || message['mode'] === 'selection') &&
    message['text'].length <= LIMITS[message['mode']] &&
    isLanguageCode(message['source']) &&
    isLanguageCode(message['target']) &&
    message['source'] !== message['target']
  );
}

export function isBackgroundTranslate(value: unknown): value is BackgroundMessage {
  return isTranslate(value, 'background');
}

export function isOffscreenTranslate(value: unknown): value is OffscreenMessage {
  return isTranslate(value, 'offscreen');
}

export function isIdleMessage(value: unknown): value is IdleMessage {
  const message = record(value);
  return message?.['to'] === 'background' && message['type'] === 'offscreen-idle';
}

export function isTranslateResponse(value: unknown): value is TranslateResponse {
  const response = record(value);
  if (!response) return false;
  return response['ok'] === true
    ? typeof response['translation'] === 'string'
    : response['ok'] === false && typeof response['code'] === 'string';
}

/**
 * Popup to content script. Asking the page for its hostname avoids needing the
 * `tabs` or `activeTab` permission to read tab URLs.
 */
export interface HostnameMessage {
  readonly to: 'content';
  readonly type: 'get-hostname';
}

export function isHostnameMessage(value: unknown): value is HostnameMessage {
  const message = record(value);
  return message?.['to'] === 'content' && message['type'] === 'get-hostname';
}
