/**
 * The languages offered. All but Georgian (ka) come from Chrome's Translator
 * API, which cannot list them, so they are copied from
 * https://developer.chrome.com/docs/ai/translator-api (39 codes, checked
 * 2026-12-13; Chrome may change the list). Georgian uses lib/model instead.
 *
 * Native names are written out because Chrome ships trimmed locale data, so
 * Intl.DisplayNames cannot be relied on for every language's own name.
 */
export const NATIVE_NAMES = {
  ar: 'العربية',
  bg: 'Български',
  bn: 'বাংলা',
  cs: 'Čeština',
  da: 'Dansk',
  de: 'Deutsch',
  el: 'Ελληνικά',
  en: 'English',
  es: 'Español',
  fi: 'Suomi',
  fr: 'Français',
  he: 'עברית',
  hi: 'हिन्दी',
  hr: 'Hrvatski',
  hu: 'Magyar',
  id: 'Indonesia',
  it: 'Italiano',
  ja: '日本語',
  ka: 'ქართული',
  kn: 'ಕನ್ನಡ',
  ko: '한국어',
  lt: 'Lietuvių',
  mr: 'मराठी',
  nl: 'Nederlands',
  no: 'Norsk',
  pl: 'Polski',
  pt: 'Português',
  ro: 'Română',
  ru: 'Русский',
  sk: 'Slovenčina',
  sl: 'Slovenščina',
  sv: 'Svenska',
  ta: 'தமிழ்',
  te: 'తెలుగు',
  th: 'ไทย',
  tr: 'Türkçe',
  uk: 'Українська',
  vi: 'Tiếng Việt',
  zh: '中文（简体）',
  'zh-Hant': '中文（繁體）',
} as const;

export type LanguageCode = keyof typeof NATIVE_NAMES;

export const LANGUAGE_CODES = Object.keys(NATIVE_NAMES) as readonly LanguageCode[];

export interface LanguagePair {
  readonly source: LanguageCode;
  readonly target: LanguageCode;
}

export type PairKey = `${LanguageCode}>${LanguageCode}`;

export function isLanguageCode(value: unknown): value is LanguageCode {
  return (LANGUAGE_CODES as readonly unknown[]).includes(value);
}

export function pairKey({ source, target }: LanguagePair): PairKey {
  return `${source}>${target}`;
}

export function parsePairKey(key: unknown): LanguagePair | null {
  if (typeof key !== 'string') return null;
  const [source, target, ...rest] = key.split('>');
  if (rest.length > 0 || !isLanguageCode(source) || !isLanguageCode(target)) return null;
  return source === target ? null : { source, target };
}

const englishNames = new Intl.DisplayNames(['en'], { type: 'language' });

/** English name of a language. */
export function languageName(code: LanguageCode): string {
  return englishNames.of(code) ?? code;
}

export function pairName({ source, target }: LanguagePair): string {
  return `${languageName(source)} → ${languageName(target)}`;
}
