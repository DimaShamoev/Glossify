import { pairName, type LanguagePair } from '../lib/languages';
import type { PairStatus } from '../lib/translator/download';
import { Button, Progress } from './components';

interface Props {
  readonly pair: LanguagePair;
  readonly status: PairStatus;
  readonly onDownload: (pair: LanguagePair) => void;
}

const ACTIONS: Partial<Record<PairStatus['kind'], string>> = {
  downloadable: 'Download',
  interrupted: 'Resume',
  error: 'Retry',
};

/** The download button, progress, ready mark or error for one pair. */
export function PackControl({ pair, status, onDownload }: Props) {
  const name = pairName(pair);
  // A download another page started has no progress until we attach to it.
  const action =
    status.kind === 'downloading' && status.progress === null
      ? 'Show progress'
      : ACTIONS[status.kind];

  return (
    <>
      <span className="row-value">
        <span
          role="status"
          className={
            status.kind === 'ready' ? 'success' : status.kind === 'error' ? 'error' : 'muted'
          }
        >
          {statusText(status)}
        </span>
        {action && (
          <Button
            aria-label={`${action} ${name}`}
            onClick={() => {
              onDownload(pair);
            }}
          >
            {action}
          </Button>
        )}
      </span>
      {status.kind === 'downloading' && status.progress !== null && (
        <Progress value={status.progress} label={`${name} download progress`} />
      )}
      {status.kind === 'error' && (
        <p className="error" role="alert">
          {status.message}
        </p>
      )}
    </>
  );
}

function statusText(status: PairStatus): string {
  switch (status.kind) {
    case 'checking':
      return 'Checking…';
    case 'unavailable':
      return 'Not available';
    case 'ready':
      return 'Ready';
    case 'interrupted':
      return 'Paused';
    case 'error':
      return 'Failed';
    case 'downloadable':
      return '';
    case 'downloading':
      if (status.progress === null) return 'Downloading';
      return status.progress < 1 ? `${Math.round(status.progress * 100)}%` : 'Finishing…';
  }
}
