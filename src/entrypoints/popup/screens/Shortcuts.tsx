import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import type { Settings } from '../../../lib/settings/schema';
import {
  holdKeyFromEvent,
  holdKeyLabel,
  holdKeyWarnings,
  keycaps,
} from '../../../lib/shortcuts/hold-key';
import { Button, Keycap } from '../../../ui/components';
import { Screen } from '../../../ui/Router';
import type { UpdateSettings } from '../../../ui/useSettings';

/** The current on/off binding; '' when none is assigned. */
function useToggleShortcut(): string {
  const [shortcut, setShortcut] = useState('');
  useEffect(() => {
    void browser.commands.getAll().then((commands) => {
      setShortcut(commands.find((c) => c.name === 'toggle-enabled')?.shortcut ?? '');
    });
  }, []);
  return shortcut;
}

export function Shortcuts(props: { readonly settings: Settings; readonly update: UpdateSettings }) {
  const { settings, update } = props;
  const { holdKey } = settings;
  const toggle = useToggleShortcut();
  const [recording, setRecording] = useState(false);
  const [rejected, setRejected] = useState(false);

  useEffect(() => {
    if (!recording) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      // Tab must keep moving focus, or keyboard users would be stuck.
      if (event.key === 'Tab') {
        setRecording(false);
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      const id = holdKeyFromEvent(event);
      if (event.key === 'Escape') setRecording(false);
      else if (id === null) setRejected(true);
      else {
        update({ holdKey: id });
        setRecording(false);
      }
    };
    // Releasing Alt would otherwise move focus to the browser menu.
    const onKeyUp = (event: KeyboardEvent): void => {
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
  }, [recording, update]);

  return (
    <Screen title="Shortcuts">
      <h2>Hold to translate</h2>
      <div className="card">
        <p aria-live="polite">
          {recording ? (
            'Press a key… (Esc cancels)'
          ) : holdKey === null ? (
            'No key needed: resting on a word translates it.'
          ) : (
            <>
              Hold <Keycap>{holdKeyLabel(holdKey)}</Keycap> while hovering a word.
            </>
          )}
        </p>
        {recording && rejected && (
          <p className="error" role="alert">
            That key cannot be used. Try another.
          </p>
        )}
        {!recording &&
          holdKey !== null &&
          holdKeyWarnings(holdKey, toggle).map((warning) => (
            <p className="warning" key={warning}>
              ⚠ {warning}
            </p>
          ))}
        <div className="row-value">
          <Button
            disabled={holdKey === null}
            onClick={() => {
              setRecording(false);
              update({ holdKey: null });
            }}
          >
            Reset
          </Button>
          <Button
            variant="primary"
            aria-pressed={recording}
            onClick={() => {
              setRejected(false);
              setRecording(true);
            }}
            onBlur={() => {
              setRecording(false);
            }}
          >
            {recording ? 'Recording…' : 'Record key'}
          </Button>
        </div>
      </div>

      <h2>Other shortcuts</h2>
      <div className="card flush">
        <div className="row">
          <span>Turn translation on or off</span>
          <span className="row-value" data-testid="toggle-shortcut">
            {toggle === ''
              ? 'Not set'
              : keycaps(toggle).map((key) => <Keycap key={key}>{key}</Keycap>)}
          </span>
        </div>
        <div className="row">
          <span>Close a translation</span>
          <Keycap>Esc</Keycap>
        </div>
      </div>
      <Button onClick={() => void browser.tabs.create({ url: 'chrome://extensions/shortcuts' })}>
        Change shortcut in Chrome
      </Button>
      <p className="muted">Chrome does not let extensions change this binding themselves.</p>
    </Screen>
  );
}
