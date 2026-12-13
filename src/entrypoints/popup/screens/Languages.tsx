import { useEffect, useState } from 'react';
import {
  LANGUAGE_CODES,
  languageName,
  NATIVE_NAMES,
  pairKey,
  type LanguageCode,
  type LanguagePair,
} from '../../../lib/languages';
import { MODEL, needsModel } from '../../../lib/model/nllb';
import { Button, Select, Unsupported } from '../../../ui/components';
import { PackControl } from '../../../ui/PackControl';
import { Screen } from '../../../ui/Router';
import type { LanguagePacks } from '../../../ui/useLanguagePacks';

interface Props {
  readonly initialSource: LanguageCode;
  readonly packs: LanguagePacks;
  readonly supported: boolean;
}

const matches = (code: LanguageCode, query: string): boolean =>
  [NATIVE_NAMES[code], languageName(code)].some((name) => name.toLowerCase().includes(query));

export function Languages({ initialSource, packs, supported }: Props) {
  const [source, setSource] = useState(initialSource);
  const [search, setSearch] = useState('');
  const { check } = packs;
  useEffect(() => {
    check(source);
  }, [check, source]);

  const query = search.trim().toLowerCase();
  const readyKeys = new Set(packs.ready.map(pairKey));
  const downloaded = packs.ready.filter(
    (pair) =>
      // The model covers many pairs; list the ones from the chosen language only.
      (!needsModel(pair) || pair.source === source) &&
      (matches(pair.target, query) || matches(pair.source, query)),
  );
  const megabytes = Math.round(MODEL.bytes / 1e6);
  const others = LANGUAGE_CODES.filter((target) => target !== source)
    .map((target) => ({ source, target }))
    .filter((pair) => !readyKeys.has(pairKey(pair)) && matches(pair.target, query));

  const row = (pair: LanguagePair, showSource: boolean) => (
    <li className="row lang-row" key={pairKey(pair)} data-pair={pairKey(pair)}>
      <span className="row-text">
        <span lang={pair.target} dir="auto">
          {NATIVE_NAMES[pair.target]}
        </span>
        <span className="muted">
          {showSource && `${languageName(pair.source)} → `}
          {languageName(pair.target)}
        </span>
      </span>
      <PackControl pair={pair} status={packs.statusOf(pair)} onDownload={packs.download} />
      {needsModel(pair) && !packs.modelInstalled && (
        <p className="muted">
          Needs a {megabytes} MB download. Much slower than other languages. Non-commercial use
          only.
        </p>
      )}
    </li>
  );

  return (
    <Screen title="Languages">
      {!supported && <Unsupported />}
      <Select
        label="Translate from"
        value={source}
        options={LANGUAGE_CODES.map((code) => ({ value: code, label: languageName(code) }))}
        onChange={setSource}
      />
      <input
        className="input"
        type="search"
        aria-label="Search languages"
        placeholder="Search languages"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
        }}
        onKeyDown={(event) => {
          // First Escape empties the search, the next one goes back.
          if (event.key === 'Escape' && search !== '') {
            event.preventDefault();
            setSearch('');
          }
        }}
      />

      <h2>Downloaded</h2>
      {downloaded.length > 0 ? (
        <ul className="card flush" aria-label="Downloaded">
          {downloaded.map((pair) => row(pair, true))}
        </ul>
      ) : (
        <p className="muted">{query ? 'No match.' : 'Nothing yet. Pick a language below.'}</p>
      )}

      <h2>Available from {languageName(source)}</h2>
      {others.length > 0 ? (
        <ul className="card flush" aria-label="Available">
          {others.map((pair) => row(pair, false))}
        </ul>
      ) : (
        <p className="muted">
          {query ? `No language matches “${search.trim()}”.` : 'Everything is downloaded.'}
        </p>
      )}
      {packs.modelInstalled && (
        <p className="muted">
          Georgian uses a {megabytes} MB model.{' '}
          <Button variant="quiet" onClick={packs.removeModel}>
            Remove it
          </Button>
        </p>
      )}
      <p className="muted">
        Downloaded languages work offline. A download carries on if this window closes; press Resume
        to confirm it finished.
      </p>
    </Screen>
  );
}
