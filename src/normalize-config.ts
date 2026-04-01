import type { LingoConfig } from './types';
import { buildLocaleLayersFromGlobs } from './locale-globs';
import { mergeTranslationBundles } from './utils';

export function normalizeLingoConfig(cfg: LingoConfig): LingoConfig {
  if (!cfg.localeLayersFromGlobs) return cfg;
  const { translations, overlay } = buildLocaleLayersFromGlobs({
    ...cfg.localeLayersFromGlobs,
    debug: cfg.debug,
  });
  const s = cfg.source;
  let nextSource = s;
  if (s.type === 'local') {
    nextSource = { type: 'local', translations };
  } else if (s.type === 'hybrid') {
    let local = mergeTranslationBundles(translations, overlay);
    const manual = s.local;
    if (manual && Object.keys(manual).length > 0) {
      local = mergeTranslationBundles(local, manual);
    }
    nextSource = { type: 'hybrid', remote: s.remote, local };
  }
  const { localeLayersFromGlobs: _, ...rest } = cfg;
  return { ...rest, source: nextSource };
}
