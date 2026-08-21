---
name: lingo-code-quality
description: Lingo code quality — types in type files, constants in const files, locale formatters stay pure.
---

# Lingo code quality

- Types in `src/types/`, constants in `src/constants/`
- Prefer `import type`
- No `any`
- Formatters in `utils/format.utils.ts` stay pure (locale in, string out)
- React hooks read locale from `useLingo` — do not store a second locale
