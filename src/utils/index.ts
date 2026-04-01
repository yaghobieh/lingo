import type {
  TranslationMap,
  TranslateVars,
  PluralEntry,
  Direction,
  Locale,
  TranslationBundle,
  MissingKeyFallback,
} from '../types';
import { RTL_LOCALES, LOG_PREFIX } from '../constants';

/**
 * Resolve a dot-separated key from a nested translation map.
 * e.g. resolveKey({ auth: { login: 'Sign In' } }, 'auth.login') → 'Sign In'
 */
export function resolveKey(map: TranslationMap, key: string): string | PluralEntry | undefined {
  const parts = key.split('.');
  let current: unknown = map;

  for (const part of parts) {
    if (current == null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }

  if (typeof current === 'string') return current;
  if (current && typeof current === 'object' && 'other' in current) return current as PluralEntry;
  return undefined;
}

/**
 * Interpolate variables into a string.
 * e.g. interpolate('Hello, {{name}}!', { name: 'John' }) → 'Hello, John!'
 */
export function interpolate(template: string, vars?: TranslateVars): string {
  if (!vars) return template;
  return template.replace(/\{\{(\s*\w+\s*)\}\}/g, (_, rawKey) => {
    const k = rawKey.trim();
    return vars[k] != null ? String(vars[k]) : `{{${k}}}`;
  });
}

/**
 * Select the correct plural form for a given count.
 * Follows CLDR plural categories: zero, one, two, few, many, other.
 */
export function selectPlural(entry: PluralEntry, count: number, locale: Locale): string {
  const abs = Math.abs(count);
  const cat = getPluralCategory(abs, locale);

  if (cat === 'zero' && entry.zero) return entry.zero;
  if (cat === 'one' && entry.one) return entry.one;
  if (cat === 'two' && entry.two) return entry.two;
  if (cat === 'few' && entry.few) return entry.few;
  if (cat === 'many' && entry.many) return entry.many;
  return entry.other;
}

/**
 * Simplified CLDR plural category resolver.
 * Covers the most common rules; extend as needed.
 */
function getPluralCategory(n: number, locale: Locale): string {
  const lang = locale.split('-')[0];

  if (n === 0) return 'zero';

  switch (lang) {
    case 'ar':
      if (n === 1) return 'one';
      if (n === 2) return 'two';
      if (n % 100 >= 3 && n % 100 <= 10) return 'few';
      if (n % 100 >= 11 && n % 100 <= 99) return 'many';
      return 'other';

    case 'he':
      if (n === 1) return 'one';
      if (n === 2) return 'two';
      return 'other';

    case 'ru':
    case 'uk':
    case 'pl':
    case 'cs': {
      const mod10 = n % 10;
      const mod100 = n % 100;
      if (mod10 === 1 && mod100 !== 11) return 'one';
      if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) return 'few';
      return 'many';
    }

    case 'fr':
    case 'pt':
      return n <= 1 ? 'one' : 'other';

    case 'ja':
    case 'ko':
    case 'zh':
    case 'th':
    case 'vi':
    case 'id':
    case 'ms':
      return 'other';

    default:
      return n === 1 ? 'one' : 'other';
  }
}

/** Get text direction for a locale */
export function getDirection(locale: Locale): Direction {
  return RTL_LOCALES.has(locale.split('-')[0]) ? 'rtl' : 'ltr';
}

/** Flatten a nested translation map into dot-separated keys */
export function flattenTranslations(map: TranslationMap, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(map)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      result[fullKey] = value;
    } else {
      Object.assign(result, flattenTranslations(value, fullKey));
    }
  }

  return result;
}

export function dedupeStutterNamespaceInFlatKeys(flat: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = { ...flat };
  for (const [key, value] of Object.entries(flat)) {
    const parts = key.split('.');
    if (parts.length >= 3 && parts[0] === parts[1]) {
      const collapsed = parts.slice(1).join('.');
      if (out[collapsed] === undefined) out[collapsed] = value;
    }
  }
  return out;
}

/** Unflatten dot-separated keys back into a nested map */
export function unflattenTranslations(flat: Record<string, string>): TranslationMap {
  const result: TranslationMap = {};

  for (const [key, value] of Object.entries(flat)) {
    const parts = key.split('.');
    let current = result;

    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!current[part] || typeof current[part] === 'string') {
        current[part] = {};
      }
      current = current[part] as TranslationMap;
    }

    current[parts[parts.length - 1]] = value;
  }

  return result;
}

/** Merge two translation maps (deep merge, b overrides a) */
export function mergeTranslations(a: TranslationMap, b: TranslationMap): TranslationMap {
  const result: TranslationMap = { ...a };

  for (const [key, value] of Object.entries(b)) {
    if (typeof value === 'string') {
      result[key] = value;
    } else if (typeof result[key] === 'object' && typeof value === 'object') {
      result[key] = mergeTranslations(result[key] as TranslationMap, value);
    } else {
      result[key] = value;
    }
  }

  return result;
}

export function mergeTranslationBundles(a: TranslationBundle, b: TranslationBundle): TranslationBundle {
  const locales = new Set([...Object.keys(a), ...Object.keys(b)]);
  const out: TranslationBundle = {} as TranslationBundle;
  for (const loc of locales) {
    out[loc] = mergeTranslations(a[loc] ?? {}, b[loc] ?? {});
  }
  return out;
}

export function warnLocalOverridesRemote(
  remoteNested: TranslationMap,
  localNested: TranslationMap,
  debug: boolean
): void {
  if (!debug) return;
  const r = flattenTranslations(remoteNested);
  const l = flattenTranslations(localNested);
  for (const k of Object.keys(l)) {
    if (Object.prototype.hasOwnProperty.call(r, k)) {
      console.warn(`${LOG_PREFIX} Local file overlay overrides remote for "${k}" (local wins).`);
    }
  }
}

export function resolveMissingKeyFallback(
  key: string,
  locale: Locale,
  fb: MissingKeyFallback | undefined
): string | undefined {
  if (fb == null) return undefined;
  if (typeof fb === 'function') return fb(key, locale);
  if (typeof fb === 'string') return fb;
  const maps = Array.isArray(fb) ? fb : [fb];
  for (const m of maps) {
    if (m[key] !== undefined) return m[key];
    const dot = key.indexOf('.');
    if (dot !== -1) {
      const ns = key.slice(0, dot);
      if (m[ns] !== undefined) return m[ns];
    }
  }
  return undefined;
}

export function parseMissingKeyFallbackEnv(raw: string): MissingKeyFallback | undefined {
  const t = raw.trim();
  if (!t) return undefined;
  if (t.startsWith('[') || t.startsWith('{')) {
    try {
      const v = JSON.parse(t) as unknown;
      if (Array.isArray(v) && v.every((x) => x != null && typeof x === 'object' && !Array.isArray(x))) {
        return v as Record<string, string>[];
      }
      if (v != null && typeof v === 'object' && !Array.isArray(v)) {
        return v as Record<string, string>;
      }
    } catch {
      return t;
    }
  }
  return t;
}
