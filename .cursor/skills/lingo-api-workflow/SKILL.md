---
name: lingo-api-workflow
description: Workflow for adding Lingo core or React API.
---

# Lingo API workflow

1. Types in `src/types/`
2. Pure helpers in `src/utils/`
3. Wire `createLingo` only if the instance should expose the helper
4. React adapter in `lingo-react` when UI apps need a hook
5. Export from `src/index.ts`
6. Hub docs on ForgeStack `/lingo`
7. `CHANGELOG.md`
