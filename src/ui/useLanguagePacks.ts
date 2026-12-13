import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EMPTY_RECORD, reconcile, withState, type PackRecord } from '../lib/downloads/record';
import { loadRecord, updateRecord } from '../lib/downloads/store';
import {
  LANGUAGE_CODES,
  pairKey,
  parsePairKey,
  type LanguageCode,
  type LanguagePair,
  type PairKey,
} from '../lib/languages';
import { isModelInstalled } from '../lib/model/installed';
import { needsModel } from '../lib/model/nllb';
import type { ModelStatus } from '../lib/model/protocol';
import { toApiPair, type TranslatorApi } from '../lib/translator/api';
import {
  describeError,
  downloadPair,
  statusFrom,
  type PairStatus,
} from '../lib/translator/download';
import { useModel } from './useModel';

export interface LanguagePacks {
  /** False until the stored record has been compared with Chrome. */
  readonly checked: boolean;
  readonly ready: readonly LanguagePair[];
  /** Downloads started earlier or now, and not finished. */
  readonly unfinished: readonly LanguagePair[];
  readonly statusOf: (pair: LanguagePair) => PairStatus;
  /** Must be called straight from a click handler. */
  readonly download: (pair: LanguagePair) => void;
  /** Whether the model for languages Chrome lacks is on disk. */
  readonly modelInstalled: boolean;
  readonly removeModel: () => void;
  /** Also look up every target for this source. */
  readonly check: (source: LanguageCode) => void;
}

const pairsFrom = (source: LanguageCode): LanguagePair[] =>
  LANGUAGE_CODES.filter((target) => target !== source).map((target) => ({ source, target }));

/** Every pair the model covers. */
const MODEL_PAIRS: readonly LanguagePair[] = LANGUAGE_CODES.flatMap(pairsFrom).filter(needsModel);

const toPairs = (keys: readonly PairKey[]): LanguagePair[] =>
  keys.flatMap((key) => parsePairKey(key) ?? []);

function withoutModelPairs(record: PackRecord): PackRecord {
  return toPairs(record.pending)
    .filter(needsModel)
    .reduce((next, pair) => withState(next, pair, 'none'), record);
}

function modelPairStatus(status: ModelStatus | null, pending: boolean): PairStatus {
  if (!status) return { kind: 'checking' };
  if (status.state === 'installed') return { kind: 'ready' };
  if (status.state === 'downloading') return { kind: 'downloading', progress: status.progress };
  if (status.state === 'error') return { kind: 'error', message: status.message };
  return { kind: pending ? 'interrupted' : 'downloadable' };
}

/** `current` is the pair in settings; null until settings have loaded. */
export function useLanguagePacks(
  api: TranslatorApi | undefined,
  current: LanguagePair | null,
): LanguagePacks {
  const [record, setRecord] = useState<PackRecord>(EMPTY_RECORD);
  const [available, setAvailable] = useState<ReadonlyMap<PairKey, Availability>>(new Map());
  const [jobs, setJobs] = useState<ReadonlyMap<PairKey, PairStatus>>(new Map());
  const [sources, setSources] = useState<ReadonlySet<LanguageCode>>(new Set());
  const [checked, setChecked] = useState(false);
  /** Pairs downloaded from this popup: a slower, older check must not undo them. */
  const touched = useRef(new Set<PairKey>());

  const model = useModel();
  const { refresh: refreshModel, installed: modelInstalled } = model;

  const source = current?.source;
  const target = current?.target;

  useEffect(() => {
    if (!api || !source || !target) return;
    const outdated = new AbortController();
    void (async () => {
      const stored = await loadRecord();
      const wanted = [
        ...toPairs([...stored.ready, ...stored.pending]),
        { source: target, target: source },
        ...[source, ...sources].flatMap(pairsFrom),
      ];
      // Chrome knows nothing about the model's languages.
      const unique = new Map(
        wanted.filter((pair) => !needsModel(pair)).map((pair) => [pairKey(pair), pair]),
      );
      const results = await Promise.all(
        [...unique.values()].map(async (pair) => {
          const availability = await api.availability(toApiPair(pair)).catch(() => undefined);
          return [pair, availability] as const;
        }),
      );
      const known = results.filter(
        (result): result is readonly [LanguagePair, Availability] => result[1] !== undefined,
      );
      // Read before "checked", or a model pair in settings would be moved off.
      const installed = await isModelInstalled();
      const next = await updateRecord((latest) => {
        const reconciled = reconcile(
          latest,
          known.filter(([pair]) => !touched.current.has(pairKey(pair))),
        );
        return installed ? withoutModelPairs(reconciled) : reconciled;
      });
      await refreshModel(toPairs(next.pending).some(needsModel));
      if (outdated.signal.aborted) return;
      setRecord(next);
      setAvailable(new Map(known.map(([pair, value]) => [pairKey(pair), value])));
      setChecked(true);
    })();
    return () => {
      outdated.abort();
    };
  }, [api, source, target, sources, refreshModel]);

  const { download: downloadModel, remove: deleteModel } = model;

  const download = useCallback(
    (pair: LanguagePair) => {
      const key = pairKey(pair);
      if (needsModel(pair)) {
        // Remembered so that a popup closed now can show it again.
        void updateRecord((latest) => withState(latest, pair, 'pending')).then(setRecord);
        downloadModel();
        return;
      }
      if (!api) return;
      const setJob = (status: PairStatus): void => {
        setJobs((previous) => new Map(previous).set(key, status));
      };
      const save = async (state: 'ready' | 'pending'): Promise<void> => {
        setRecord(await updateRecord((latest) => withState(latest, pair, state)));
      };

      touched.current.add(key);
      setJob({ kind: 'downloading', progress: 0 });
      // create() first: it needs the click's user activation.
      const running = downloadPair(api, pair, (progress) => {
        setJob({ kind: 'downloading', progress });
      });
      // Remembered so that a popup closed now can offer to resume.
      void save('pending');
      running.then(
        async () => {
          await save('ready');
          setJob({ kind: 'ready' });
        },
        // It stays "pending", so the error and Retry remain wherever it is listed.
        (error: unknown) => {
          setJob({ kind: 'error', message: describeError(error) });
        },
      );
    },
    [api, downloadModel],
  );

  // Once the model is in, nothing that needs it is unfinished.
  useEffect(() => {
    if (modelInstalled) void updateRecord(withoutModelPairs).then(setRecord);
  }, [modelInstalled]);

  const removeModel = useCallback(() => {
    void deleteModel();
  }, [deleteModel]);

  const check = useCallback((from: LanguageCode) => {
    setSources((previous) => (previous.has(from) ? previous : new Set(previous).add(from)));
  }, []);

  const statusOf = useCallback(
    (pair: LanguagePair): PairStatus => {
      const key = pairKey(pair);
      if (needsModel(pair)) return modelPairStatus(model.status, record.pending.includes(key));
      const job = jobs.get(key);
      if (job) return job;
      if (record.ready.includes(key)) return { kind: 'ready' };
      return statusFrom(available.get(key), record.pending.includes(key));
    },
    [jobs, record, available, model.status],
  );

  return useMemo(
    () => ({
      checked,
      // Chrome's first: they are the ones to fall back to.
      ready: [...toPairs(record.ready), ...(modelInstalled ? MODEL_PAIRS : [])],
      unfinished: toPairs(record.pending),
      statusOf,
      download,
      check,
      modelInstalled,
      removeModel,
    }),
    [checked, record, statusOf, download, check, modelInstalled, removeModel],
  );
}
