"""Hybrid semantic router for HUB specialized modes (guide, tutor, debugger).

Layer 1: Fast deterministic rules from game context and explicit button intent (0 ms).
Layer 2: Multilingual embedding similarity via Cloudflare Workers AI (@cf/baai/bge-m3).
Layer 3: Safe fallback so a turn never fails if embeddings are unavailable or uncertain.

Pure Python stdlib math so it runs identically on Cloudflare Python Workers and locally.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
import logging
import math
from typing import Any, Literal, Protocol

from app.protocol import UserMessage

log = logging.getLogger(__name__)

RouteMode = Literal["guide", "tutor", "debugger"]
RouteSource = Literal["rule", "semantic", "fallback"]

DEFAULT_ROUTER_MODEL = "@cf/baai/bge-m3"
DEFAULT_THRESHOLD = 0.58
DEFAULT_MARGIN = 0.015


@dataclass(frozen=True)
class RouteDecision:
    mode: RouteMode
    source: RouteSource
    confidence: float
    reason: str


@dataclass(frozen=True)
class ModeConfig:
    mode: RouteMode
    prompt_file: str
    tool_names: frozenset[str]
    use_fast_model: bool


MODE_CONFIGS: dict[RouteMode, ModeConfig] = {
    "guide": ModeConfig(
        mode="guide",
        prompt_file="mode_guide.md",
        tool_names=frozenset(
            {
                "get_current_objective",
                "get_objective_hints",
                "get_world_summary",
                "get_player_progress",
                "get_library_entry",
                "focus_camera",
                "open_library_page",
                "point_at_hud",
            }
        ),
        use_fast_model=True,
    ),
    "tutor": ModeConfig(
        mode="tutor",
        prompt_file="mode_tutor.md",
        tool_names=frozenset(
            {
                "get_current_objective",
                "get_objective_hints",
                "get_player_code",
                "get_player_progress",
                "get_library_entry",
                "open_library_page",
                "point_at_hud",
                "focus_camera",
            }
        ),
        use_fast_model=True,
    ),
    "debugger": ModeConfig(
        mode="debugger",
        prompt_file="mode_debugger.md",
        tool_names=frozenset(
            {
                "get_current_objective",
                "get_objective_hints",
                "get_player_code",
                "get_code_diagnostics",
                "get_runtime_trace",
                "get_world_summary",
                "get_player_progress",
                "get_library_entry",
                "highlight_code_line",
                "focus_camera",
                "open_library_page",
                "point_at_hud",
            }
        ),
        use_fast_model=False,
    ),
}


# Bilingual (English + Egyptian/Standard Arabic) exemplars embedded once per worker isolate.
ROUTE_EXEMPLARS: dict[RouteMode, tuple[str, ...]] = {
    "guide": (
        "What do I do now?",
        "I skipped the dialogue, what is my current task?",
        "Where is the water pump on the map?",
        "Where is the build button or the library?",
        "Why is my Hydro Farm not making any food?",
        "Give me a hint for this mission.",
        "Open the library page for me.",
        "What does the Library say about building dependencies?",
        "أنا عملت skip للكلام، المفروض أعمل إيه دلوقتي؟",
        "فين زرار البناء أو المكتبة أو الكود؟",
        "فين مضخة المياه على الخريطة؟ مش لاقيها",
        "اديني تلميح عشان مش عارف أبدأ منين",
        "افتحلي صفحة المكتبة",
    ),
    "tutor": (
        "What is a loop?",
        "What is a variable and how do I use it?",
        "What is a list and how does for each work?",
        "How do I count trips in REBOOT Script?",
        "Just give me the full code to solve this lesson.",
        "Explain how functions and parameters work.",
        "What is the difference between if and repeat?",
        "يعني إيه loop أو تكرار في البرمجة؟",
        "يعني إيه parameter في الـ function؟",
        "إزاي أعمل variable يعد الرحلات؟",
        "اكتبلي الكود كامل بتاع الـ if",
        "اشرحلي يعني إيه condition أو شرط",
    ),
    "debugger": (
        "Why is there an error in my code?",
        "My code won't run, where is the mistake?",
        "Where is the bug in Cart-1's code?",
        "Cart-1 stopped with an error, what happened?",
        "Why isn't Cart-1 delivering anything to the Hub?",
        "My Workshop isn't making any repair kits, what am I missing?",
        "Why did the program crash on this line?",
        "فيه غلط في الكود بتاعي، فين بالظبط؟",
        "ليه الكود وقف عند السطر ده؟",
        "الكارت وقف ليه وإزاي أحميه من الوقوف؟",
        "الكود مش شغال والعربية مش بتتحرك ليه؟",
        "السطر ده بيجيب error ليه؟",
    ),
}


class Embedder(Protocol):
    async def embed(self, texts: list[str]) -> list[list[float]]: ...


def _extract_vectors(raw: Any) -> list[list[float]]:
    """Extract float vectors from Cloudflare Workers AI binding or REST responses."""
    data = raw.to_py() if hasattr(raw, "to_py") else raw
    if isinstance(data, dict):
        if "result" in data and isinstance(data["result"], dict):
            data = data["result"]
        vectors = data.get("data")
    else:
        vectors = None
    if not isinstance(vectors, list) or not vectors:
        raise ValueError("embedding response missing data vectors")
    return [[float(v) for v in row] for row in vectors]


class WorkersAIEmbedder:
    """Calls Cloudflare Workers AI directly via the Worker's env.AI binding."""

    def __init__(self, ai_binding: Any, model: str = DEFAULT_ROUTER_MODEL) -> None:
        self.ai = ai_binding
        self.model = model

    async def embed(self, texts: list[str]) -> list[list[float]]:
        payload: Any = {"text": texts}
        try:
            from js import Object
            from pyodide.ffi import to_js

            payload = to_js(payload, dict_converter=Object.fromEntries)
        except ImportError:
            pass
        raw = await self.ai.run(self.model, payload)
        return _extract_vectors(raw)


class CloudflareRESTEmbedder:
    """Calls Cloudflare Workers AI over HTTPS for local development or non-Worker hosts."""

    def __init__(self, account_id: str, api_token: str, model: str = DEFAULT_ROUTER_MODEL) -> None:
        self.account_id = account_id.strip()
        self.api_token = api_token.strip()
        self.model = model

    async def embed(self, texts: list[str]) -> list[list[float]]:
        from app.llm.http_provider import _post_json

        url = f"https://api.cloudflare.com/client/v4/accounts/{self.account_id}/ai/run/{self.model}"
        data = await _post_json(
            url,
            {"text": texts},
            {"Authorization": f"Bearer {self.api_token}"},
        )
        return _extract_vectors(data)


def _normalize(vector: list[float]) -> list[float]:
    norm = math.sqrt(sum(x * x for x in vector))
    if norm <= 0.0:
        return vector
    inv = 1.0 / norm
    return [x * inv for x in vector]


def _dot(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


class SemanticRouter:
    """Routes each player turn to a specialized HUB mode (guide, tutor, debugger)."""

    def __init__(
        self,
        embedder: Embedder | None = None,
        *,
        threshold: float = DEFAULT_THRESHOLD,
        margin: float = DEFAULT_MARGIN,
        exemplars: dict[RouteMode, tuple[str, ...]] | None = None,
        prototype_cache: dict[str, dict[RouteMode, list[list[float]]]] | None = None,
    ) -> None:
        self.embedder = embedder
        self.threshold = threshold
        self.margin = margin
        self.exemplars = exemplars or ROUTE_EXEMPLARS
        self._prototype_cache = prototype_cache
        self._prototypes: dict[RouteMode, list[list[float]]] | None = None
        self._init_lock = asyncio.Lock()

    async def route(self, message: UserMessage) -> RouteDecision:
        # Layer 1: zero-latency deterministic rules from explicit intent and game context.
        rule_decision = self._route_by_rules(message)
        if rule_decision is not None:
            return rule_decision

        # Layer 2: semantic similarity using multilingual embeddings (@cf/baai/bge-m3).
        if self.embedder is not None:
            try:
                semantic = await self._route_by_embeddings(message)
                if semantic is not None:
                    return semantic
            except Exception as exc:
                log.warning("semantic router failed (%s); falling back to context default", type(exc).__name__)

        # Layer 3: safe context fallback.
        return self._fallback_decision(message)

    def _route_by_rules(self, message: UserMessage) -> RouteDecision | None:
        if message.intent == "what_now":
            return RouteDecision(mode="guide", source="rule", confidence=1.0, reason="intent:what_now")
        if message.intent == "explain_concept":
            return RouteDecision(mode="tutor", source="rule", confidence=1.0, reason="intent:explain_concept")
        if message.context is not None and message.context.diagnostics:
            return RouteDecision(mode="debugger", source="rule", confidence=1.0, reason="context:diagnostics")
        return None

    async def _ensure_prototypes(self) -> dict[RouteMode, list[list[float]]]:
        if self._prototypes is not None:
            return self._prototypes
        cache_key = getattr(self.embedder, "model", None)
        if self._prototype_cache is not None and isinstance(cache_key, str) and cache_key in self._prototype_cache:
            self._prototypes = self._prototype_cache[cache_key]
            return self._prototypes
        async with self._init_lock:
            if self._prototypes is not None:
                return self._prototypes
            if self._prototype_cache is not None and isinstance(cache_key, str) and cache_key in self._prototype_cache:
                self._prototypes = self._prototype_cache[cache_key]
                return self._prototypes
            assert self.embedder is not None
            flat_texts: list[str] = []
            mode_slices: list[tuple[RouteMode, int, int]] = []
            for mode, phrases in self.exemplars.items():
                start = len(flat_texts)
                flat_texts.extend(phrases)
                mode_slices.append((mode, start, len(flat_texts)))
            vectors = await self.embedder.embed(flat_texts)
            if len(vectors) != len(flat_texts):
                raise ValueError(f"expected {len(flat_texts)} prototype vectors, got {len(vectors)}")
            normalized = [_normalize(v) for v in vectors]
            self._prototypes = {mode: normalized[start:end] for mode, start, end in mode_slices}
            if self._prototype_cache is not None and isinstance(cache_key, str):
                self._prototype_cache[cache_key] = self._prototypes
            return self._prototypes

    async def _route_by_embeddings(self, message: UserMessage) -> RouteDecision | None:
        assert self.embedder is not None
        prototypes = await self._ensure_prototypes()
        query_vectors = await self.embedder.embed([message.text])
        query = _normalize(query_vectors[0])

        # Outside a code lesson with no diagnostics, there is no code to debug.
        in_code_lesson = message.context.in_code_lesson if message.context is not None else True
        candidates: tuple[RouteMode, ...] = ("guide", "tutor", "debugger") if in_code_lesson else ("guide", "tutor")

        scored: list[tuple[float, RouteMode]] = []
        for mode in candidates:
            sims = sorted((_dot(query, proto) for proto in prototypes[mode]), reverse=True)
            # Top-2 average smooths out single outlier matches while staying sharp on direct hits.
            top_k = sims[:2]
            score = sum(top_k) / len(top_k) if top_k else 0.0
            scored.append((score, mode))

        scored.sort(reverse=True)
        best_score, best_mode = scored[0]
        second_score = scored[1][0] if len(scored) > 1 else 0.0

        if best_score < self.threshold:
            return None
        if (best_score - second_score) < self.margin:
            return None

        return RouteDecision(
            mode=best_mode,
            source="semantic",
            confidence=round(best_score, 4),
            reason=f"embedding:{best_mode}({best_score:.2f}>{second_score:.2f})",
        )

    def _fallback_decision(self, message: UserMessage) -> RouteDecision:
        if message.context is not None and not message.context.in_code_lesson:
            return RouteDecision(mode="guide", source="fallback", confidence=0.0, reason="fallback:outside_lesson")
        return RouteDecision(mode="debugger", source="fallback", confidence=0.0, reason="fallback:safe_default")
