---
trigger: always_on
---

# Documentation & Catalog Hygiene

- Keep `assets/catalog/asset-catalog.json` synchronized with briefs, reference images, Kiln revisions, and exported GLBs.
- Run `npm run pipeline:validate` after modifying pipeline scripts, tokens, or catalog entries.
- Document any new commands, material roles, or workflow changes in `docs/pipeline/ASSET_PIPELINE.md` and `README.md`.
- Never mark an asset `Game Ready` without verified approvals through `asset:ingest`. Direct third-party imports use Gate 2. Disposable validation assets use the explicit test path.
