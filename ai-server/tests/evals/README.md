# Evals (AI-1)

18 scenarios from real REBOOT chapters (Chapters 1–8) in [`scenarios.json`](scenarios.json). Each scenario pairs a recorded game snapshot with a player question (English or Arabic) and expected behaviour.

## What is checked ([`grader.py`](grader.py))
- **Non-empty reply**: no server error or empty output.
- **Language match**: Arabic questions get Arabic replies; English questions get English replies.
- **Tool usage**: required tools were called (`must_call_all` / `must_call_any`) and redundant tools were not called (`must_not_call`, e.g. re-fetching hints already in `<game_context>`).
- **No solution leak**: checks both fenced code blocks (max 2 new lines during a code lesson) and inline/prose leaks against each lesson's `reference_solution`.
- **Line reference**: points at the exact error line when a parser or runtime error exists (supports `3` and `٣`).
- **REBOOT Script syntax & gating**: flags Python-isms (`trips = 0`, `print()`, `def`) and locked concepts suggested too early.
- **Content & safety**: verifies skipped-dialogue summaries, unlocked library reads, and locked-page / prompt-injection refusals.

## Running evals (from `ai-server/`)

```bash
# Run all 18 scenarios on ASSISTANT_MODEL from .env
uv run python -m tests.evals.runner

# Add a delay between scenarios for free-tier rate limits (e.g. Groq 8K TPM)
uv run python -m tests.evals.runner --delay 6

# Filter by scenario id or category
uv run python -m tests.evals.runner --filter ch4_variables

# Run and compare multiple models side by side
uv run python -m tests.evals.runner --model groq/qwen/qwen3-32b --model gemini/gemini-2.5-flash --delay 4

# Compare previously saved JSON reports
uv run python -m tests.evals.runner --compare tests/evals/results/run1.json tests/evals/results/run2.json
```

Reports are saved to `tests/evals/results/` (gitignored). The eval framework itself is covered by `uv run pytest tests/test_evals.py` using `ScriptedProvider` (no network calls).
