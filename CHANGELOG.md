# Changelog

## 1.0.2 — 2026-08-21

### Added
- `formatDate`, `formatNumber`, and `formatCurrency` on the Lingo instance and as standalone utils.
- React `useLingoFormat()` hook bound to the active locale.
- Cursor skills and rules under `.cursor/`.

## 1.0.1

Remote source, hybrid overlays, and missing-key fallback.

## 1.0.0

Initial release.

### Features
- **Core engine**: `createLingo()` with key resolution, interpolation, and plural support.
- **Local source**: Bundle translations inline.
- **Remote source**: Fetch translations from Lingo Portal API by project ID.
- **React adapter**: `LingoProvider`, `useLingo`, `<T>`, `<LocaleSwitcher>`.
- **RTL support**: Auto `dir` and `lang` on locale change.
- **Locale catalog**: 30+ locales with name, native name, flag, and direction.
- **Plural rules**: CLDR categories for 15+ language families.
- **Caching**: Persist selected locale in localStorage.
- **Utilities**: `flattenTranslations`, `unflattenTranslations`, `mergeTranslations`, `getDirection`.
- **Logo and icon**: Speech-bubble with "A文" symbolizing translation.
