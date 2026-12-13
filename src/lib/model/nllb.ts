/**
 * The model for languages Chrome cannot translate: Meta's NLLB-200 (distilled,
 * 600M), converted to ONNX by Xenova. Licence: CC-BY-NC-4.0, so non-commercial
 * use only.
 */
import type { LanguageCode, LanguagePair } from '../languages';

export const MODEL = {
  id: 'Xenova/nllb-200-distilled-600M',
  /** Pinned, so the files cannot change under us. */
  revision: '261c31d1a5732c67cdd16d80e8d6088507c7ccea',
  /** Approximate total of the files downloaded. */
  bytes: 912_000_000,
} as const;

/** Languages only this model can translate. */
const MODEL_ONLY: readonly LanguageCode[] = ['ka'];

export function needsModel({ source, target }: LanguagePair): boolean {
  return MODEL_ONLY.includes(source) || MODEL_ONLY.includes(target);
}

export const NLLB_CODES: Record<LanguageCode, string> = {
  ar: 'arb_Arab',
  bg: 'bul_Cyrl',
  bn: 'ben_Beng',
  cs: 'ces_Latn',
  da: 'dan_Latn',
  de: 'deu_Latn',
  el: 'ell_Grek',
  en: 'eng_Latn',
  es: 'spa_Latn',
  fi: 'fin_Latn',
  fr: 'fra_Latn',
  he: 'heb_Hebr',
  hi: 'hin_Deva',
  hr: 'hrv_Latn',
  hu: 'hun_Latn',
  id: 'ind_Latn',
  it: 'ita_Latn',
  ja: 'jpn_Jpan',
  ka: 'kat_Geor',
  kn: 'kan_Knda',
  ko: 'kor_Hang',
  lt: 'lit_Latn',
  mr: 'mar_Deva',
  nl: 'nld_Latn',
  no: 'nob_Latn',
  pl: 'pol_Latn',
  pt: 'por_Latn',
  ro: 'ron_Latn',
  ru: 'rus_Cyrl',
  sk: 'slk_Latn',
  sl: 'slv_Latn',
  sv: 'swe_Latn',
  ta: 'tam_Taml',
  te: 'tel_Telu',
  th: 'tha_Thai',
  tr: 'tur_Latn',
  uk: 'ukr_Cyrl',
  vi: 'vie_Latn',
  zh: 'zho_Hans',
  'zh-Hant': 'zho_Hant',
};
