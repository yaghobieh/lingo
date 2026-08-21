export { createLingo } from './core';
export { loadLocalBundlesFromUrls } from './load-local-bundles';
export { buildLocaleLayersFromGlobs, isLikelyOverlayLocalePath } from './locale-globs';

export type {
  Locale,
  Direction,
  TranslationMap,
  TranslationBundle,
  TranslateVars,
  PluralEntry,
  RemoteSourceConfig,
  TranslationSource,
  LocaleInfo,
  LingoConfig,
  LingoInstance,
  LingoState,
  LingoListener,
  LingoNamespace,
  LingoKey,
  LingoProject,
  TranslateFn,
} from './types';

export {
  VERSION,
  RTL_LOCALES,
  LOCALE_CATALOG,
  DEFAULT_STORAGE_KEY,
  DEFAULT_REMOTE_ENDPOINT,
  SOURCE_LOCAL,
  SOURCE_REMOTE,
  SOURCE_HYBRID,
  LOG_PREFIX,
} from './constants';

export {
  resolveKey,
  interpolate,
  selectPlural,
  getDirection,
  flattenTranslations,
  unflattenTranslations,
  mergeTranslations,
  mergeTranslationBundles,
  parseMissingKeyFallbackEnv,
  resolveMissingKeyFallback,
  dedupeStutterNamespaceInFlatKeys,
} from './utils';

export { formatDate, formatNumber, formatCurrency } from './utils/format.utils';

export {
  LingoProvider,
  useLingo,
  useTranslate,
  useLocale,
  useDirection,
  useLingoFormat,
  T,
  Lingo,
  LocaleSwitcher,
} from './lingo-react';
