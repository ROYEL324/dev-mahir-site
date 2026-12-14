import type { AppLanguage } from '../types';

/**
 * Selects the localized string based on active storefront language ('en' or 'bn'),
 * gracefully falling back to the primary text when a translation is not yet populated.
 */
export function pickLangText(
  lang: AppLanguage,
  enValue?: string | null,
  bnValue?: string | null
): string {
  const en = (enValue || '').trim();
  const bn = (bnValue || '').trim();
  if (lang === 'bn') {
    return bn || en;
  }
  return en || bn;
}
