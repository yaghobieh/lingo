import type { Locale, TranslationBundle, TranslationMap } from './types';
import { LOG_PREFIX } from './constants';
import { flattenTranslations, unflattenTranslations } from './utils';

const EXT_RE = /\.(json|mjs|cjs|ts|js)$/i;

export function isLikelyOverlayLocalePath(path: string): boolean {
  const name = path.split('/').pop()?.split('\\').pop() ?? '';
  return /^hybrid-overlay-/i.test(name) || /^overlay[-.]/i.test(name);
}

function basenameLocale(path: string): string | null {
  const name = path.split('/').pop()?.split('\\').pop() ?? '';
  const stem = name.replace(EXT_RE, '');
  if (!stem || isLikelyOverlayLocalePath(path)) return null;
  return stem;
}

function overlayStemLocale(path: string): string | null {
  const name = path.split('/').pop()?.split('\\').pop() ?? '';
  const stem = name.replace(EXT_RE, '');
  const m = stem.match(/^hybrid-overlay-(.+)$/i);
  if (m) return m[1] ?? null;
  const m2 = stem.match(/^overlay[-.](.+)$/i);
  return m2 ? m2[1] ?? null : basenameLocale(path);
}

function moduleToFlat(mod: unknown): Record<string, string> {
  const raw =
    mod &&
    typeof mod === 'object' &&
    'default' in (mod as object) &&
    (mod as { default: unknown }).default !== undefined
      ? (mod as { default: unknown }).default
      : mod;
  if (!raw || typeof raw !== 'object') return {};
  const o = raw as Record<string, unknown>;
  const vals = Object.values(o);
  if (vals.length > 0 && vals.every((v) => typeof v === 'string')) {
    return o as Record<string, string>;
  }
  return flattenTranslations(o as TranslationMap);
}

function emptyBundleForLocales(locales: Locale[]): TranslationBundle {
  return Object.fromEntries(locales.map((l) => [l, {}])) as TranslationBundle;
}

function warnFlatOverlap(
  prev: Record<string, string>,
  next: Record<string, string>,
  label: string,
  debug: boolean
): void {
  if (!debug) return;
  for (const k of Object.keys(next)) {
    if (Object.prototype.hasOwnProperty.call(prev, k)) {
      console.warn(
        `${LOG_PREFIX} "${k}" exists in multiple ${label} files; later value wins (use local overlay to override remote).`
      );
    }
  }
}

function mergeFlatIntoBundle(
  bundle: TranslationBundle,
  locale: Locale,
  flat: Record<string, string>,
  debug: boolean,
  overlapLabel: string
): void {
  const existing = flattenTranslations(bundle[locale] ?? {});
  warnFlatOverlap(existing, flat, overlapLabel, debug);
  const merged = { ...existing, ...flat };
  bundle[locale] = unflattenTranslations(merged);
}

export type LocaleGlobMapsOptions = {
  locales: Locale[];
  baseGlob: Record<string, unknown>;
  overlayGlob?: Record<string, unknown>;
  debug?: boolean;
};

export function buildLocaleLayersFromGlobs(
  opts: LocaleGlobMapsOptions
): { translations: TranslationBundle; overlay: TranslationBundle } {
  const translations = emptyBundleForLocales(opts.locales);
  const overlay = emptyBundleForLocales(opts.locales);
  const debug = opts.debug === true;

  for (const [path, mod] of Object.entries(opts.baseGlob)) {
    if (isLikelyOverlayLocalePath(path)) continue;
    const locale = basenameLocale(path);
    if (!locale || !opts.locales.includes(locale)) continue;
    const flat = moduleToFlat(mod);
    mergeFlatIntoBundle(translations, locale, flat, debug, 'base locale file');
  }

  const overlayMap = opts.overlayGlob ?? {};
  for (const [path, mod] of Object.entries(overlayMap)) {
    const locale = overlayStemLocale(path);
    if (!locale || !opts.locales.includes(locale)) continue;
    const flat = moduleToFlat(mod);
    mergeFlatIntoBundle(overlay, locale, flat, debug, 'overlay locale file');
  }

  return { translations, overlay };
}
