import type { Locale, TranslationBundle } from './types';
import { unflattenTranslations } from './utils';

export async function loadLocalBundlesFromUrls(
  pathsByLocale: Record<Locale, string>
): Promise<TranslationBundle> {
  const out: TranslationBundle = {};
  const entries = Object.entries(pathsByLocale);
  await Promise.all(
    entries.map(async ([locale, url]) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`[Lingo] Failed to load ${url} (${res.status})`);
      const flat = (await res.json()) as Record<string, string>;
      out[locale] = unflattenTranslations(flat);
    })
  );
  return out;
}
