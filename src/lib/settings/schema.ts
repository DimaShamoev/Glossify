import { isHexColor } from '../color';
import { isLanguageCode, type LanguageCode } from '../languages';

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export interface Highlight {
  readonly color: string;
  readonly opacity: number;
}

export interface Settings {
  readonly version: 2;
  readonly enabled: boolean;
  readonly source: LanguageCode;
  readonly target: LanguageCode;
  /** See lib/shortcuts/hold-key.ts. Null: hovering needs no key. */
  readonly holdKey: string | null;
  readonly disabledSites: readonly string[];
  readonly selectionEnabled: boolean;
  readonly highlight: Highlight;
  /** For the popup and the on-page translations. */
  readonly theme: Theme;
}

export const MIN_OPACITY = 0.1;

export const DEFAULT_SETTINGS: Settings = {
  version: 2,
  enabled: true,
  source: 'en',
  target: 'es',
  holdKey: null,
  disabledSites: [],
  selectionEnabled: true,
  highlight: { color: '#ffd54a', opacity: 0.6 },
  theme: 'system',
};

const V1_MODIFIERS: Record<string, string> = { alt: 'Alt', ctrl: 'Control', shift: 'Shift' };

function parseHoldKey(data: Record<string, unknown>): string | null {
  if (typeof data['holdKey'] === 'string' && data['holdKey'] !== '') return data['holdKey'];
  // Version 1 stored `modifier: 'none' | 'alt' | 'ctrl' | 'shift'`.
  const legacy = data['modifier'];
  return data['holdKey'] === undefined && typeof legacy === 'string'
    ? (V1_MODIFIERS[legacy] ?? null)
    : null;
}

function parseHighlight(raw: unknown): Highlight {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<
    Record<keyof Highlight, unknown>
  >;
  const { color, opacity } = DEFAULT_SETTINGS.highlight;
  return {
    color: isHexColor(data.color) ? data.color.toLowerCase() : color,
    opacity:
      typeof data.opacity === 'number' && Number.isFinite(data.opacity)
        ? Math.min(1, Math.max(MIN_OPACITY, data.opacity))
        : opacity,
  };
}

/** Turns whatever is in storage, including version 1, into valid settings. */
export function parseSettings(raw: unknown): Settings {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_SETTINGS;
  const data = raw as Record<string, unknown>;
  const flag = (value: unknown, fallback: boolean): boolean =>
    typeof value === 'boolean' ? value : fallback;
  const source = isLanguageCode(data['source']) ? data['source'] : DEFAULT_SETTINGS.source;
  let target = isLanguageCode(data['target']) ? data['target'] : DEFAULT_SETTINGS.target;
  if (target === source) target = source === 'en' ? 'es' : 'en';
  const sites = data['disabledSites'];

  return {
    version: 2,
    enabled: flag(data['enabled'], DEFAULT_SETTINGS.enabled),
    source,
    target,
    holdKey: parseHoldKey(data),
    disabledSites: Array.isArray(sites)
      ? [...new Set(sites.filter((site): site is string => typeof site === 'string'))]
      : [],
    selectionEnabled: flag(data['selectionEnabled'], DEFAULT_SETTINGS.selectionEnabled),
    highlight: parseHighlight(data['highlight']),
    theme: THEMES.find((theme) => theme === data['theme']) ?? DEFAULT_SETTINGS.theme,
  };
}

export function isActiveOn(settings: Settings, hostname: string): boolean {
  return settings.enabled && !settings.disabledSites.includes(hostname);
}
