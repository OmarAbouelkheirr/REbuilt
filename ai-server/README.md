# REBOOT AI server

The in-game assistant (HUB). Plan: [docs/tech/ai-assistant](../docs/tech/ai-assistant/README.md).

## Run

```
cd ai-server
uv sync
copy .env.example .env      # then set ASSISTANT_MODEL (and the provider key), or "fake"
uv run uvicorn app.main:app --port 8787
```

- `GET /health` reports whether a model is configured.
- `POST /api/parent-report` writes an optional Arabic note for a parent from structured counts (no chat text).
- The game connects to `ws://127.0.0.1:8787/ws`.

## Test

```
uv run pytest -q
```
