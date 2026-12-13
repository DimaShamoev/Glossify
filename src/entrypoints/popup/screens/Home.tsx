import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { closestPair, hasPair, sourcesOf, targetsOf } from '../../../lib/downloads/choices';
import { languageName, pairKey, pairName, type LanguageCode } from '../../../lib/languages';
import type { HostnameMessage } from '../../../lib/messaging/protocol';
import { THEMES, type Settings, type Theme } from '../../../lib/settings/schema';
import { needsModel } from '../../../lib/model/nllb';
import { holdKeyLabel } from '../../../lib/shortcuts/hold-key';
import { Button, Keycap, LinkRow, Select, SwitchRow, Unsupported } from '../../../ui/components';
import { PackControl } from '../../../ui/PackControl';
import { Screen, useNavigation } from '../../../ui/Router';
import type { LanguagePacks } from '../../../ui/useLanguagePacks';
import type { UpdateSettings } from '../../../ui/useSettings';

interface Props {
  readonly settings: Settings;
  readonly update: UpdateSettings;
  readonly packs: LanguagePacks;
  readonly supported: boolean;
}

/** Hostname of the active tab, or null where content scripts cannot run. */
function useHostname(): string | null {
  const [hostname, setHostname] = useState<string | null>(null);
  useEffect(() => {
    const ask = async (): Promise<void> => {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      if (tab?.id === undefined) return;
      const message: HostnameMessage = { to: 'content', type: 'get-hostname' };
      const reply: unknown = await browser.tabs.sendMessage(tab.id, message);
      if (typeof reply === 'string' && reply !== '') setHostname(reply);
    };
    // Rejects on chrome:// pages and others without our content script.
    ask().catch(() => undefined);
  }, []);
  return hostname;
}

const THEME_LABELS: Record<Theme, string> = { system: 'System', light: 'Light', dark: 'Dark' };

const option = (code: LanguageCode) => ({ value: code, label: languageName(code) });

function PairCard({ settings, update, packs }: Omit<Props, 'supported'>) {
  const { push } = useNavigation();
  const { ready } = packs;
  const reverse = { source: settings.target, target: settings.source };
  const canSwap = hasPair(ready, reverse);

  if (ready.length === 0) {
    return packs.checked ? (
      <div className="card empty">
        <p>No languages downloaded yet.</p>
        <Button
          variant="primary"
          onClick={() => {
            push({ name: 'languages' });
          }}
        >
          Download languages
        </Button>
      </div>
    ) : (
      <div className="card empty" role="status">
        Checking languages…
      </div>
    );
  }
  // App moves the settings onto a downloaded pair; wait for that render.
  if (!hasPair(ready, settings)) return null;

  return (
    <div className="card">
      <div className="pair">
        <Select
          label="Hovered language"
          value={settings.source}
          options={sourcesOf(ready).map(option)}
          onChange={(source) => {
            const next = closestPair(ready, { source, target: settings.target });
            if (next) update(next);
          }}
        />
        <Button
          aria-label="Swap languages"
          title={canSwap ? 'Swap languages' : `Download ${pairName(reverse)} to swap`}
          disabled={!canSwap}
          onClick={() => {
            update(reverse);
          }}
        >
          ⇄
        </Button>
        <Select
          label="Translate to"
          value={settings.target}
          options={targetsOf(ready, settings.source).map(option)}
          onChange={(target) => {
            update({ target });
          }}
        />
      </div>
      {!canSwap && (
        <p className="muted">
          Swapping needs {pairName(reverse)}.{' '}
          <Button
            variant="quiet"
            onClick={() => {
              push({ name: 'languages', from: reverse.source });
            }}
          >
            Get it
          </Button>
        </p>
      )}
    </div>
  );
}

export function Home({ settings, update, packs, supported }: Props) {
  const { push } = useNavigation();
  const hostname = useHostname();
  const siteEnabled = hostname !== null && !settings.disabledSites.includes(hostname);
  const enableSite = (site: string, enabled: boolean): void => {
    const others = settings.disabledSites.filter((item) => item !== site);
    update({ disabledSites: enabled ? others : [...others, site] });
  };

  return (
    <Screen title="Glossify" icon="/icon/48.png">
      {!supported && <Unsupported />}
      <div className="card flush">
        <SwitchRow
          label="Translation on"
          hint="Hovered words and selected text"
          checked={settings.enabled}
          onChange={(enabled) => {
            update({ enabled });
          }}
        />
        <SwitchRow
          label={hostname ? `Enabled on ${hostname}` : 'Not available on this page'}
          checked={siteEnabled}
          disabled={hostname === null}
          onChange={(enabled) => {
            if (hostname) enableSite(hostname, enabled);
          }}
        />
      </div>

      {supported && <PairCard settings={settings} update={update} packs={packs} />}

      {packs.unfinished.map((pair) => (
        <div className="card flush" key={pairKey(pair)}>
          <div className="row lang-row">
            <span>{pairName(pair)}</span>
            <PackControl pair={pair} status={packs.statusOf(pair)} onDownload={packs.download} />
          </div>
        </div>
      ))}

      <div className="card flush">
        <LinkRow
          label="Languages"
          onClick={() => {
            push({ name: 'languages' });
          }}
        >
          {/* The model counts once, not once for each pair it covers. */}
          {packs.ready.filter((pair) => !needsModel(pair)).length +
            Number(packs.modelInstalled)}{' '}
          downloaded
        </LinkRow>
        <LinkRow
          label="Shortcuts"
          onClick={() => {
            push({ name: 'shortcuts' });
          }}
        >
          {settings.holdKey === null ? (
            'No key needed'
          ) : (
            <>
              Hold <Keycap>{holdKeyLabel(settings.holdKey)}</Keycap>
            </>
          )}
        </LinkRow>
        <LinkRow
          label="Highlight"
          onClick={() => {
            push({ name: 'highlight' });
          }}
        >
          <span className="dot" style={{ background: settings.highlight.color }} />
          {settings.selectionEnabled ? 'Selection on' : 'Selection off'}
        </LinkRow>
      </div>

      <div className="card flush">
        <div className="row">
          <span id="theme-label">Theme</span>
          <fieldset className="segmented" aria-labelledby="theme-label">
            {THEMES.map((theme) => (
              <label key={theme}>
                <input
                  type="radio"
                  name="theme"
                  checked={settings.theme === theme}
                  onChange={() => {
                    update({ theme });
                  }}
                />
                {THEME_LABELS[theme]}
              </label>
            ))}
          </fieldset>
        </div>
      </div>

      {settings.disabledSites.length > 0 && (
        <details>
          <summary>Disabled sites ({settings.disabledSites.length})</summary>
          <ul className="card flush">
            {settings.disabledSites.map((site) => (
              <li className="row" key={site}>
                <span>{site}</span>
                <Button
                  aria-label={`Enable on ${site}`}
                  onClick={() => {
                    enableSite(site, true);
                  }}
                >
                  Enable
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Screen>
  );
}
