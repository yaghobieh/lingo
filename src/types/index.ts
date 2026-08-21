/** Locale code (e.g. 'en', 'es', 'fr', 'ar', 'he', 'zh') */
export type Locale = string;

/** Direction: LTR or RTL */
export type Direction = 'ltr' | 'rtl';

/** A flat or nested map of translation keys to strings */
export interface TranslationMap {
  [key: string]: string | TranslationMap;
}

/** All translations for a project: locale → key map */
export type TranslationBundle = Record<Locale, TranslationMap>;

/** Interpolation variables passed to t() */
export type TranslateVars = Record<string, string | number | boolean>;

/** Plural rules: { one: '...', few: '...', many: '...', other: '...' } */
export interface PluralEntry {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
}

export type RemoteSourceConfig = {
  projectId: string;
  endpoint?: string;
  apiKey?: string;
};

export type RemoteTranslationSource =
  | { type: 'remote'; remotes: RemoteSourceConfig[] }
  | ({ type: 'remote' } & RemoteSourceConfig);

/** Source of translations: bundled locally or fetched from Lingo Portal */
export type TranslationSource =
  | { type: 'local'; translations: TranslationBundle }
  | RemoteTranslationSource
  | {
      type: 'hybrid';
      remote: RemoteSourceConfig | RemoteSourceConfig[];
      local?: TranslationBundle;
    };

/** Locale metadata */
export interface LocaleInfo {
  code: Locale;
  name: string;
  nativeName: string;
  direction: Direction;
  flag?: string;
}

/** Main configuration */
export interface LingoConfig {
  /** Default locale (used on first load) */
  defaultLocale: Locale;
  /** Fallback locale when a key is missing in the active locale */
  fallbackLocale?: Locale;
  /** List of supported locales */
  locales: Locale[];
  /**
   * Optional path bundle (e.g. Vite eager globs). When set with `source`, not required at call site.
   * Same as calling `buildLocaleLayersFromGlobs` and passing bundles into `source`.
   */
  localeLayersFromGlobs?: LocaleGlobMapsInput;
  /** Where translations come from */
  source: TranslationSource;
  /**
   * When a key has no dots, try `namespace + '.' + key` in order (e.g. `t('title')` → `common.title`).
   */
  namespaces?: string[];
  /** Cache translations in localStorage (default: true) */
  cache?: boolean;
  /** Key to use in localStorage (default: 'lingo_locale') */
  storageKey?: string;
  /** Log missing keys to console in dev (default: true) */
  debug?: boolean;
  /** Called when locale changes */
  onLocaleChange?: (locale: Locale) => void;
  /** Called when a translation key is missing */
  onMissingKey?: (key: string, locale: Locale) => void;
  /**
   * Minimum milliseconds between automatic remote refetches for the same locale.
   * Avoids hammering the API when setLocale or subscribers repeat.
   */
  remoteRevalidateIntervalMs?: number;
  /**
   * Optional WebSocket URL. When the server sends a message with
   * `{ "type": "lingo:bundle-updated", "locales": ["en"] }` (locales optional),
   * remote cache for those locales is invalidated and the active locale refetches once.
   */
  remoteBundleWebSocketUrl?: string;
  /**
   * If set, only these dotted keys from the remote bundle are merged (after unflatten). Local / hybrid overlay is unchanged.
   */
  remoteKeysAllowlist?: string[];
  /**
   * When a key is missing, return this instead of the raw key. Does not run interpolation.
   * Maps are checked in order: exact dotted key, then namespace segment (first path segment) for any key under that namespace.
   */
  missingKeyFallback?: MissingKeyFallback;
}

export type MissingKeyFallbackMap = Record<string, string>;

export type MissingKeyFallback =
  | string
  | MissingKeyFallbackMap
  | MissingKeyFallbackMap[]
  | ((key: string, locale: Locale) => string);

export type LocaleGlobMapsInput = {
  locales: Locale[];
  baseGlob: Record<string, unknown>;
  overlayGlob?: Record<string, unknown>;
};

/** The translate function */
export type TranslateFn = (key: string, vars?: TranslateVars) => string;

/** The public Lingo instance */
export interface LingoInstance {
  /** Translate a key */
  t: TranslateFn;
  /** Current active locale */
  locale: Locale;
  /** Change the active locale */
  setLocale: (locale: Locale) => Promise<void>;
  /** All supported locales */
  locales: Locale[];
  /** Direction of the current locale */
  direction: Direction;
  /** Get locale metadata */
  getLocaleInfo: (locale: Locale) => LocaleInfo | undefined;
  /** Check if translations are loading (remote source) */
  isLoading: boolean;
  /** Last remote fetch error message, if any */
  remoteFetchError: string | null;
  /** Subscribe to locale changes */
  subscribe: (listener: LingoListener) => () => void;
  /** Get all translations for the current locale */
  getTranslations: () => TranslationMap;
  /** Add or override translations at runtime */
  addTranslations: (locale: Locale, translations: TranslationMap) => void;
  /** Refetch remote (and re-apply hybrid local overlay). Dedupes concurrent fetches per locale. */
  refreshRemote: (options?: { locale?: Locale; force?: boolean }) => Promise<void>;
  formatDate: (value: Date | number | string, options?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (value: number, currency: string, options?: Intl.NumberFormatOptions) => string;
}

/** Listener callback for state changes */
export type LingoListener = (state: LingoState) => void;

/** Internal state */
export interface LingoState {
  locale: Locale;
  direction: Direction;
  isLoading: boolean;
  translations: TranslationBundle;
  stateRevision: number;
  remoteFetchError: string | null;
}

/** Namespace descriptor (used in Portal) */
export interface LingoNamespace {
  id: string;
  name: string;
  keys: LingoKey[];
}

/** Single translation key (used in Portal) */
export interface LingoKey {
  id: string;
  key: string;
  description?: string;
  values: Record<Locale, string>;
  namespace?: string;
  tags?: string[];
  updatedAt?: string;
}

/** Project (used in Portal) */
export interface LingoProject {
  id: string;
  name: string;
  locales: Locale[];
  defaultLocale: Locale;
  namespaces: LingoNamespace[];
  createdAt: string;
  updatedAt: string;
}
