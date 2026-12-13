export type ModelAction = 'download' | 'status' | 'unload';

/** Popup to service worker, then on to the offscreen document. */
export interface ModelMessage {
  readonly to: 'background' | 'offscreen';
  readonly type: 'model';
  readonly action: ModelAction;
}

export type ModelStatus =
  | { readonly state: 'absent' | 'installed' }
  | { readonly state: 'downloading'; readonly progress: number }
  | { readonly state: 'error'; readonly message: string };

export function isModelMessage(value: unknown, to: ModelMessage['to']): value is ModelMessage {
  if (typeof value !== 'object' || value === null) return false;
  const message = value as Partial<Record<keyof ModelMessage, unknown>>;
  return (
    message.to === to &&
    message.type === 'model' &&
    (message.action === 'download' || message.action === 'status' || message.action === 'unload')
  );
}

export function isModelStatus(value: unknown): value is ModelStatus {
  if (typeof value !== 'object' || value === null) return false;
  const { state } = value as { state?: unknown };
  return (
    state === 'absent' || state === 'installed' || state === 'downloading' || state === 'error'
  );
}

/** Offscreen document to its worker. */
export type WorkerJob =
  | { readonly type: 'load' }
  | {
      readonly type: 'translate';
      readonly text: string;
      readonly source: string;
      readonly target: string;
    };

export type WorkerRequest = WorkerJob & { readonly id: number };

export type WorkerReply =
  | { readonly id: number; readonly type: 'progress'; readonly loaded: number }
  | { readonly id: number; readonly type: 'done'; readonly translation: string }
  | { readonly id: number; readonly type: 'failed'; readonly message: string };
