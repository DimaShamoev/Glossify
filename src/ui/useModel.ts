import { useCallback, useEffect, useMemo, useState } from 'react';
import { browser } from 'wxt/browser';
import { isModelInstalled, removeModel } from '../lib/model/installed';
import { isModelStatus, type ModelAction, type ModelStatus } from '../lib/model/protocol';

const POLL_MS = 500;

async function send(action: ModelAction): Promise<ModelStatus> {
  const reply: unknown = await browser.runtime
    .sendMessage({ to: 'background', type: 'model', action })
    .catch(() => null);
  return isModelStatus(reply)
    ? reply
    : { state: 'error', message: 'Could not start the download. Press Retry.' };
}

/**
 * The model download runs in the offscreen document, so it carries on when the
 * popup closes; this follows it.
 */
export function useModel() {
  const [status, setStatus] = useState<ModelStatus | null>(null);

  /** `started` says a download was begun earlier and may still be running. */
  const refresh = useCallback(async (started: boolean) => {
    if (await isModelInstalled()) {
      setStatus({ state: 'installed' });
      return;
    }
    setStatus(started ? await send('status') : { state: 'absent' });
  }, []);

  useEffect(() => {
    if (status?.state !== 'downloading') return;
    const timer = setTimeout(() => {
      void send('status').then(setStatus);
    }, POLL_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [status]);

  const download = useCallback(() => {
    setStatus({ state: 'downloading', progress: 0 });
    void send('download').then(setStatus);
  }, []);

  const remove = useCallback(async () => {
    await send('unload');
    await removeModel();
    setStatus({ state: 'absent' });
  }, []);

  const installed = status?.state === 'installed';
  return useMemo(
    () => ({ status, installed, refresh, download, remove }),
    [status, installed, refresh, download, remove],
  );
}
