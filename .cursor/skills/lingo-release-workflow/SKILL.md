---
name: lingo-release-workflow
description: Lingo release workflow — version bump, CHANGELOG, build, publish.
---

# Lingo release workflow

1. Update `CHANGELOG.md` and `src/constants` `VERSION`
2. Set `package.json` version
3. Branch `release/x.y.z` from `main`. Tickets use `{feature|bug}/{PROJECT}-{n}`
4. PR ticket branches into `release/x.y.z`
5. `npm run build`
6. Merge release to `main` only when the user asks
7. Do not publish unless asked
