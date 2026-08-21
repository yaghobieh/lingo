import type {
  LingoConfig,
  LingoInstance,
  LingoState,
  LingoListener,
  Locale,
  TranslationMap,
  TranslationBundle,
  TranslateVars,
  PluralEntry,
  LocaleInfo,
  TranslationSource,
  RemoteSourceConfig,
} from '../types';
import {
  DEFAULT_CONFIG,
  DEFAULT_REMOTE_ENDPOINT,
  DEFAULT_STORAGE_KEY,
  SOURCE_REMOTE,
  SOURCE_HYBRID,
  LOG_PREFIX,
  LOCALE_CATALOG,
} from '../constants';
import { normalizeLingoConfig } from '../normalize-config';
import {
  resolveKey,
  interpolate,
  selectPlural,
  getDirection,
  mergeTranslations,
  unflattenTranslations,
  flattenTranslations,
  resolveMissingKeyFallback,
  warnLocalOverridesRemote,
  dedupeStutterNamespaceInFlatKeys,
} from '../utils';
import { formatCurrency, formatDate, formatNumber } from '../utils/format.utils';

function cloneBundle(bundle: Record<Locale, TranslationMap>): TranslationBundle {
  return JSON.parse(JSON.stringify(bundle)) as TranslationBundle;
}

function listRemotes(source: TranslationSource): RemoteSourceConfig[] | null {
  if (source.type === SOURCE_REMOTE) {
    if (
      'remotes' in source &&
      Array.isArray((source as { remotes: RemoteSourceConfig[] }).remotes)
    ) {
      return (source as { remotes: RemoteSourceConfig[] }).remotes;
    }
    const s = source as RemoteSourceConfig & { type: 'remote' };
    return [{ projectId: s.projectId, endpoint: s.endpoint, apiKey: s.apiKey }];
  }
  if (source.type === SOURCE_HYBRID) {
    const r = source.remote;
    return Array.isArray(r) ? r : [r];
  }
  return null;
}

function usesRemote(source: TranslationSource): boolean {
  return source.type === SOURCE_REMOTE || source.type === SOURCE_HYBRID;
}

function initialTranslations(config: LingoConfig): TranslationBundle {
  const s = config.source;
  if (s.type === 'local') return cloneBundle(s.translations);
  if (s.type === SOURCE_HYBRID) return cloneBundle(s.local ?? {});
  return {};
}

function localOverlayForLocale(config: LingoConfig, locale: Locale): TranslationMap {
  if (config.source.type !== SOURCE_HYBRID) return {};
  return cloneBundle({ [locale]: config.source.local?.[locale] ?? {} })[locale] ?? {};
}

export function createLingo(userConfig: LingoConfig): LingoInstance {
  const config: LingoConfig = normalizeLingoConfig({
    ...DEFAULT_CONFIG,
    ...userConfig,
  } as LingoConfig);
  const listeners = new Set<LingoListener>();

  const remoteLoadedLocales = new Set<Locale>();
  const fetchWaiters = new Map<Locale, Promise<void>>();
  const lastRemoteFetchAt = new Map<Locale, number>();

  let state: LingoState = {
    locale: loadSavedLocale(config) ?? config.defaultLocale,
    direction: getDirection(config.defaultLocale),
    isLoading: false,
    translations: initialTranslations(config),
    stateRevision: 0,
    remoteFetchError: null,
  };

  state.direction = getDirection(state.locale);

  if (usesRemote(config.source)) {
    fetchTranslations(state.locale);
  }

  let ws: WebSocket | null = null;
  let wsStopped = false;

  function attachBundleWebSocket(): void {
    const url = config.remoteBundleWebSocketUrl?.trim();
    if (typeof WebSocket === 'undefined' || !url) return;

    const connect = () => {
      if (wsStopped) return;
      ws = new WebSocket(url);
      ws.onmessage = (ev) => {
        let locales: string[] | undefined;
        try {
          const msg = JSON.parse(String(ev.data)) as { type?: string; locales?: string[] };
          if (
            msg?.type === 'lingo:bundle-updated' ||
            msg?.type === 'bundle-updated'
          ) {
            locales = msg.locales;
          }
        } catch {
          return;
        }
        if (locales?.length) {
          for (const loc of locales) {
            remoteLoadedLocales.delete(loc);
          }
        } else {
          remoteLoadedLocales.clear();
        }
        void refreshRemote({ force: true });
      };
      ws.onclose = () => {
        if (!wsStopped && config.remoteBundleWebSocketUrl && typeof window !== 'undefined') {
          window.setTimeout(connect, 4000);
        }
      };
    };
    connect();
  }

  if (typeof window !== 'undefined' && config.remoteBundleWebSocketUrl) {
    attachBundleWebSocket();
  }

  function emit(): void {
    for (const listener of listeners) {
      listener(state);
    }
  }

  function setState(patch: Partial<LingoState> | ((prev: LingoState) => Partial<LingoState>)): void {
    const part = typeof patch === 'function' ? patch(state) : patch;
    state = { ...state, ...part };
    emit();
  }

  function loadSavedLocale(cfg: LingoConfig): Locale | null {
    if (!cfg.cache || typeof window === 'undefined') return null;
    try {
      const saved = localStorage.getItem(cfg.storageKey ?? DEFAULT_STORAGE_KEY);
      if (saved && cfg.locales.includes(saved)) return saved;
    } catch { /* noop */ }
    return null;
  }

  function persistLocale(locale: Locale): void {
    if (!config.cache || typeof window === 'undefined') return;
    try {
      localStorage.setItem(config.storageKey ?? DEFAULT_STORAGE_KEY, locale);
    } catch { /* noop */ }
  }

  function shouldSkipFetch(locale: Locale, force: boolean): boolean {
    if (force) return false;
    if (!remoteLoadedLocales.has(locale)) return false;
    const min = config.remoteRevalidateIntervalMs;
    if (min == null) return true;
    return Date.now() - (lastRemoteFetchAt.get(locale) ?? 0) < min;
  }

  function lookUp(map: TranslationMap | undefined, key: string): string | PluralEntry | undefined {
    if (!map) return undefined;
    let r = resolveKey(map, key);
    if (r !== undefined) return r;
    const nsList = config.namespaces;
    if (nsList?.length && !key.includes('.')) {
      for (const ns of nsList) {
        r = resolveKey(map, `${ns}.${key}`);
        if (r !== undefined) return r;
      }
      const flat = flattenTranslations(map);
      for (const ns of nsList) {
        const suffix = `${ns}.${key}`;
        let best: string | undefined;
        let bestLen = Infinity;
        for (const [fk, fv] of Object.entries(flat)) {
          if (typeof fv !== 'string') continue;
          if (fk === suffix) return fv;
          if (fk.endsWith(`.${suffix}`) && fk.length < bestLen) {
            best = fv;
            bestLen = fk.length;
          }
        }
        if (best !== undefined) return best;
      }
    }
    return undefined;
  }

  async function fetchTranslations(locale: Locale, options?: { force?: boolean }): Promise<void> {
    const remotes = listRemotes(config.source);
    if (!remotes?.length) return;

    const force = options?.force === true;
    if (shouldSkipFetch(locale, force)) return;

    const existingWait = fetchWaiters.get(locale);
    if (existingWait) return existingWait;

    const work = (async () => {
      setState({ isLoading: true });
      try {
        let mergedFlat: Record<string, string> = {};
        for (let i = 0; i < remotes.length; i++) {
          const remote = remotes[i];
          const endpoint = remote.endpoint ?? DEFAULT_REMOTE_ENDPOINT;
          const pathUrl = `${endpoint}/translations/${remote.projectId}/${locale}`;
          const apiKey = remote.apiKey?.trim();
          const url =
            apiKey != null && apiKey !== ''
              ? `${pathUrl}?${new URLSearchParams({ apiKey }).toString()}`
              : pathUrl;
          const res = await fetch(url);
          if (!res.ok) throw new Error(`${LOG_PREFIX} failed to fetch ${locale} (${res.status})`);
          const flat = (await res.json()) as Record<string, string>;
          if (config.debug) {
            for (const k of Object.keys(flat)) {
              if (Object.prototype.hasOwnProperty.call(mergedFlat, k)) {
                console.warn(
                  `${LOG_PREFIX} Remote key "${k}" duplicated across remote sources; later source wins (index ${i}).`
                );
              }
            }
          }
          mergedFlat = { ...mergedFlat, ...flat };
        }
        mergedFlat = dedupeStutterNamespaceInFlatKeys(mergedFlat);
        const allow = config.remoteKeysAllowlist;
        if (allow?.length) {
          const set = new Set(allow);
          mergedFlat = Object.fromEntries(Object.entries(mergedFlat).filter(([k]) => set.has(k)));
        }
        let nested = unflattenTranslations(mergedFlat);
        const overlay = localOverlayForLocale(config, locale);
        warnLocalOverridesRemote(nested, overlay, config.debug === true);
        nested = mergeTranslations(nested, overlay);

        setState((prev) => ({
          isLoading: false,
          remoteFetchError: null,
          translations: {
            ...prev.translations,
            [locale]: nested,
          },
        }));
        remoteLoadedLocales.add(locale);
        lastRemoteFetchAt.set(locale, Date.now());
      } catch (err) {
        if (config.debug) console.warn(LOG_PREFIX, err);
        const message = err instanceof Error ? err.message : String(err);
        setState({ isLoading: false, remoteFetchError: message });
      }
    })();

    fetchWaiters.set(locale, work);
    try {
      await work;
    } finally {
      fetchWaiters.delete(locale);
    }
  }

  async function refreshRemote(opts?: { locale?: Locale; force?: boolean }): Promise<void> {
    const loc = opts?.locale ?? state.locale;
    const force = opts?.force === true;
    if (force) {
      remoteLoadedLocales.delete(loc);
      if (config.source.type === SOURCE_HYBRID) {
        setState((prev) => ({
          translations: {
            ...prev.translations,
            [loc]: localOverlayForLocale(config, loc),
          },
        }));
      } else {
        setState((prev) => {
          const next = { ...prev.translations };
          delete next[loc];
          return { translations: next };
        });
      }
    }
    await fetchTranslations(loc, { force: true });
  }

  function t(key: string, vars?: TranslateVars): string {
    const localMap = state.translations[state.locale];
    let resolved = lookUp(localMap, key);

    if (resolved === undefined && config.fallbackLocale && config.fallbackLocale !== state.locale) {
      const fallbackMap = state.translations[config.fallbackLocale];
      resolved = lookUp(fallbackMap, key);
    }

    if (resolved === undefined) {
      if (config.debug) {
        console.warn(`${LOG_PREFIX} Missing key: "${key}" (locale: ${state.locale})`);
      }
      config.onMissingKey?.(key, state.locale);
      const fbStr = resolveMissingKeyFallback(key, state.locale, config.missingKeyFallback);
      if (fbStr !== undefined) return fbStr;
      return key;
    }

    if (typeof resolved === 'object') {
      const count = vars?.count != null ? Number(vars.count) : 0;
      const str = selectPlural(resolved as PluralEntry, count, state.locale);
      return interpolate(str, vars);
    }

    return interpolate(resolved, vars);
  }

  async function setLocale(locale: Locale): Promise<void> {
    if (!config.locales.includes(locale)) {
      if (config.debug) console.warn(`${LOG_PREFIX} Locale "${locale}" not in supported list`);
      return;
    }

    if (usesRemote(config.source)) {
      await fetchTranslations(locale);
    }

    persistLocale(locale);

    setState({
      locale,
      direction: getDirection(locale),
    });

    if (typeof document !== 'undefined') {
      document.documentElement.dir = getDirection(locale);
      document.documentElement.lang = locale;
    }

    config.onLocaleChange?.(locale);
  }

  function getLocaleInfo(locale: Locale): LocaleInfo | undefined {
    return LOCALE_CATALOG.find((l) => l.code === locale);
  }

  function subscribe(listener: LingoListener): () => void {
    listeners.add(listener);
    listener(state);
    return () => listeners.delete(listener);
  }

  function getTranslations(): TranslationMap {
    return state.translations[state.locale] ?? {};
  }

  function addTranslations(locale: Locale, translations: TranslationMap): void {
    setState((prev) => {
      const existing = prev.translations[locale] ?? {};
      return {
        translations: {
          ...prev.translations,
          [locale]: mergeTranslations(existing, translations),
        },
      };
    });
  }

  return {
    t,
    get locale() { return state.locale; },
    setLocale,
    locales: config.locales,
    get direction() { return state.direction; },
    getLocaleInfo,
    get isLoading() { return state.isLoading; },
    get remoteFetchError() { return state.remoteFetchError; },
    subscribe,
    getTranslations,
    addTranslations,
    refreshRemote,
    formatDate: (value, options) => formatDate(state.locale, value, options),
    formatNumber: (value, options) => formatNumber(state.locale, value, options),
    formatCurrency: (value, currency, options) => formatCurrency(state.locale, value, currency, options),
  };
}
