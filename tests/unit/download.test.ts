import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TranslatorApi } from '../../src/lib/translator/api';
import { describeError, downloadPair, statusFrom } from '../../src/lib/translator/download';

const pair = { source: 'en', target: 'es' } as const;
const api = (overrides: Partial<TranslatorApi>): TranslatorApi => ({
  availability: () => Promise.resolve('downloadable'),
  create: () => new Promise(() => undefined),
  ...overrides,
});

afterEach(() => {
  vi.useRealTimers();
});

describe('statusFrom', () => {
  it.each([
    [undefined, false, { kind: 'checking' }],
    ['available', true, { kind: 'ready' }],
    ['downloading', false, { kind: 'downloading', progress: null }],
    ['downloadable', false, { kind: 'downloadable' }],
    ['downloadable', true, { kind: 'interrupted' }],
    ['downloading', true, { kind: 'interrupted' }],
    ['unavailable', true, { kind: 'unavailable' }],
  ] as const)('%s, started before: %s', (availability, pending, status) => {
    expect(statusFrom(availability, pending)).toEqual(status);
  });
});

describe('downloadPair', () => {
  it('calls create() synchronously, so user activation still applies', () => {
    const create = vi.fn<TranslatorApi['create']>(() => new Promise(() => undefined));
    vi.useFakeTimers();
    void downloadPair(api({ create }), pair, vi.fn()).catch(() => undefined);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('reports progress and destroys the translator afterwards', async () => {
    const destroy = vi.fn();
    const onProgress = vi.fn();
    const create: TranslatorApi['create'] = ({ monitor }) => {
      const target = new EventTarget();
      monitor?.(target as CreateMonitor);
      target.dispatchEvent(Object.assign(new Event('downloadprogress'), { loaded: 0.5 }));
      return Promise.resolve({
        inputQuota: 100,
        measureInputUsage: () => Promise.resolve(0),
        translate: () => Promise.resolve(''),
        destroy,
      });
    };
    await downloadPair(api({ create }), pair, onProgress);
    expect(onProgress).toHaveBeenCalledWith(0.5);
    expect(destroy).toHaveBeenCalled();
  });

  it('gives up on a stalled download', async () => {
    vi.useFakeTimers();
    const failed = expect(downloadPair(api({}), pair, vi.fn())).rejects.toThrow('stalled');
    await vi.advanceTimersByTimeAsync(120_000);
    await failed;
  });
});

describe('describeError', () => {
  it('explains known errors', () => {
    expect(describeError(new DOMException('', 'NotSupportedError'))).toContain(
      'could not download',
    );
    expect(describeError(new Error('x'))).toContain('Retry');
  });
});
