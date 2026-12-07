# Git LFS limits report (T6 step 1)

Date: 2026-12-07. Status: **report only. Nothing has been migrated, and Git history has not been rewritten.**

## GitHub limits (Free plan, current docs)

| Item | Allowance |
| --- | --- |
| LFS storage | 10 GB, included |
| LFS bandwidth | 10 GB per month, included; resets on the 1st of each month |
| Over the allowance | Blocked for the rest of the month when the budget is $0; billed when no budget is set |
| What counts | Pushing adds the file size to storage. Every download, including clones and CI checkouts, counts against bandwidth |

Sources: [Git LFS billing](https://docs.github.com/billing/managing-billing-for-git-large-file-storage/about-billing-for-git-large-file-storage), [Product usage included with each plan](https://docs.github.com/en/billing/reference/product-usage-included).

## This repository today

| Measure | Value |
| --- | --- |
| Git pack size (all history) | 136.7 MiB |
| Tracked binary files (`.glb`, images, zips, audio) | 858 files, about 165 MiB in the current tree; largest single file under 20 MiB |
| Files already in LFS | 0 (no `.gitattributes`) |
| Lock files tracked by mistake | 6 under `.kiln/review/.locks/` |

## What the numbers mean

- **Storage is not a risk.** Moving the current tree into LFS uses about 0.17 GB of the 10 GB. New assets through M7 (estimated at 1–2 GB, see the asset inventory) still fit.
- **Bandwidth is the real limit.** Every fresh clone downloads all LFS files at HEAD, about 165 MiB, so 10 GB covers about 60 full clones a month. Automated CI checkouts that fetch LFS files would use this up quickly. Mitigations are `lfs: false` in CI, caching, or LFS checkouts only for jobs that render assets.
- **A forward-only migration** (`git add --renormalize`, no history rewrite) does **not** shrink the existing 136.7 MiB of history. It stops future growth only. Shrinking history needs `git lfs migrate import`, which rewrites history and needs your approval.

## Recommendation

1. Go ahead with steps 2–3 forward-only: add `.gitattributes` for `*.glb *.png *.jpg *.webp *.zip *.ogg *.wav`, run `git add --renormalize .`, and untrack `.kiln/review/.locks/`.
2. Keep CI from fetching LFS files unless a job needs them.
3. No history rewrite now. Reconsider only if clone size becomes a problem.

**Decision needed from you:** go or no-go for steps 2–3. Until then the repository is unchanged.
