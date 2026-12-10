"""Run AI-1 eval scenarios against one or more LLM providers and compare results.

Examples (from ai-server/):
    uv run python -m tests.evals.runner
    uv run python -m tests.evals.runner --filter ch4_variables --delay 5
    uv run python -m tests.evals.runner --model groq/qwen/qwen3-32b --model gemini/gemini-2.5-flash --delay 3
    uv run python -m tests.evals.runner --compare tests/evals/results/run1.json tests/evals/results/run2.json
"""

from __future__ import annotations

import argparse
import asyncio
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import time
from typing import Any

from app.agent.loop import Agent
from app.agent.session import Session
from app.config import get_settings
from app.llm.provider import Provider, make_provider
from app.protocol import LearnerProfile, ServerMessage, TurnContext, UserMessage
from tests.evals.fake_game import FakeGame
from tests.evals.grader import EvalGrade, grade_scenario

EVALS_DIR = Path(__file__).resolve().parent
SCENARIOS_FILE = EVALS_DIR / "scenarios.json"
RESULTS_DIR = EVALS_DIR / "results"


@dataclass
class ScenarioRun:
    scenario_id: str
    chapter: int
    category: str
    passed: bool
    reply: str
    called_tools: list[str]
    resets: int
    had_error: bool
    elapsed_s: float
    checks: list[dict[str, Any]]
    tool_calls: list[dict[str, Any]] = field(default_factory=list)


def load_scenarios(
    path: Path = SCENARIOS_FILE,
    filter_text: str | None = None,
    limit: int | None = None,
) -> list[dict[str, Any]]:
    scenarios: list[dict[str, Any]] = json.loads(path.read_text(encoding="utf-8"))
    if filter_text:
        needle = filter_text.lower()
        scenarios = [
            s
            for s in scenarios
            if needle in s["id"].lower() or needle in s.get("category", "").lower()
        ]
    if limit is not None:
        scenarios = scenarios[:limit]
    return scenarios


async def run_scenario(
    agent: Agent,
    scenario: dict[str, Any],
) -> tuple[ScenarioRun, EvalGrade]:
    game = FakeGame(scenario.get("snapshot", {}))
    chunks: list[str] = []
    resets = 0
    had_error = False

    async def send(msg: ServerMessage) -> None:
        nonlocal resets, had_error
        if msg.type == "assistant_delta":
            chunks.append(msg.text)
        elif msg.type == "assistant_reset":
            chunks.clear()
            resets += 1
        elif msg.type == "error":
            had_error = True

    ctx_data = scenario.get("context")
    context = TurnContext.model_validate(ctx_data) if ctx_data is not None else None
    profile_data = scenario.get("profile")
    profile = LearnerProfile.model_validate(profile_data) if profile_data is not None else None
    message = UserMessage(
        type="user_message",
        text=scenario["question"],
        intent=scenario.get("intent"),
        context=context,
    )

    t0 = time.perf_counter()
    await agent.run_turn(Session(f"eval-{scenario['id']}", profile=profile), message, send, game.call_tool)
    elapsed_s = round(time.perf_counter() - t0, 2)

    reply = "".join(chunks)
    recorded_calls = [{"name": c.name, "args": c.args, "ok": c.ok} for c in game.calls]
    grade = grade_scenario(scenario, reply, game.called_names, had_error=had_error, tool_calls=recorded_calls)
    run = ScenarioRun(
        scenario_id=scenario["id"],
        chapter=int(scenario.get("chapter", 0)),
        category=str(scenario.get("category", "")),
        passed=grade.passed,
        reply=reply,
        called_tools=game.called_names,
        resets=resets,
        had_error=had_error,
        elapsed_s=elapsed_s,
        checks=[asdict(c) for c in grade.checks],
        tool_calls=recorded_calls,
    )
    return run, grade


async def run_suite(
    provider: Provider,
    model_label: str,
    scenarios: list[dict[str, Any]],
    max_tool_calls: int = 6,
    delay_s: float = 0.0,
    verbose: bool = True,
) -> dict[str, Any]:
    agent = Agent(provider, max_tool_calls=max_tool_calls)
    runs: list[ScenarioRun] = []

    if verbose:
        print(f"\n=== Model: {model_label} ({len(scenarios)} scenarios) ===")

    for idx, scenario in enumerate(scenarios):
        if idx > 0 and delay_s > 0:
            await asyncio.sleep(delay_s)

        run, grade = await run_scenario(agent, scenario)
        runs.append(run)

        if verbose:
            status = "PASS" if run.passed else "FAIL"
            tools_str = ",".join(run.called_tools) if run.called_tools else "-"
            failed = ", ".join(f"{c.name}({c.detail})" for c in grade.failed_checks)
            extra = f" | {failed}" if failed else ""
            print(f"[{status}] {run.scenario_id:<32} ({run.elapsed_s:>4.1f}s) tools=[{tools_str}]{extra}")

    passed = sum(1 for r in runs if r.passed)
    total = len(runs)
    report: dict[str, Any] = {
        "model": model_label,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "passed": passed,
        "total": total,
        "score": round(passed / total, 4) if total else 0.0,
        "avg_latency_s": round(sum(r.elapsed_s for r in runs) / total, 2) if total else 0.0,
        "total_tool_calls": sum(len(r.called_tools) for r in runs),
        "total_resets": sum(r.resets for r in runs),
        "runs": [asdict(r) for r in runs],
    }

    if verbose:
        print(
            f"Summary ({model_label}): {passed}/{total} passed ({report['score']:.0%}), "
            f"avg {report['avg_latency_s']}s, tools={report['total_tool_calls']}, resets={report['total_resets']}"
        )
    return report


def save_report(report: dict[str, Any], out_dir: Path = RESULTS_DIR) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    safe_model = re.sub(r"[^A-Za-z0-9._-]+", "_", report["model"]).strip("_") or "model"
    path = out_dir / f"{ts}_{safe_model}.json"
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def print_comparison(reports: list[dict[str, Any]]) -> None:
    if not reports:
        return
    print("\n=== Model Comparison ===")
    header = f"{'Model':<38} {'Score':>10} {'Avg s':>7} {'Tools':>6} {'Resets':>6}"
    print(header)
    print("-" * len(header))
    for r in reports:
        score = f"{r['passed']}/{r['total']} ({r['score']:.0%})"
        print(
            f"{r['model']:<38} {score:>10} {r['avg_latency_s']:>7.2f} "
            f"{r['total_tool_calls']:>6} {r['total_resets']:>6}"
        )


def _parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run AI-1 evals for REBOOT assistant.")
    parser.add_argument(
        "--model",
        action="append",
        dest="models",
        help="Model id for LiteLLM (repeatable). Defaults to ASSISTANT_MODEL from .env.",
    )
    parser.add_argument("--filter", dest="filter_text", help="Run only scenarios matching this id/category substring.")
    parser.add_argument("--limit", type=int, help="Run only the first N matching scenarios.")
    parser.add_argument("--delay", type=float, default=0.0, help="Seconds to wait between scenarios (rate limits).")
    parser.add_argument("--no-save", action="store_true", help="Do not save JSON report to tests/evals/results/.")
    parser.add_argument(
        "--compare",
        nargs="+",
        type=Path,
        help="Compare existing JSON report files instead of running live models.",
    )
    return parser.parse_args(argv)


async def _async_main(args: argparse.Namespace) -> int:
    if args.compare:
        reports = [json.loads(p.read_text(encoding="utf-8")) for p in args.compare]
        print_comparison(reports)
        return 0

    settings = get_settings()
    models = args.models or ([settings.model] if settings.model else [])
    if not models:
        raise SystemExit("No model configured. Pass --model <name> or set ASSISTANT_MODEL in ai-server/.env.")

    scenarios = load_scenarios(filter_text=args.filter_text, limit=args.limit)
    if not scenarios:
        raise SystemExit("No scenarios matched.")

    reports: list[dict[str, Any]] = []
    for model in models:
        provider = make_provider(model)
        report = await run_suite(
            provider,
            model_label=model,
            scenarios=scenarios,
            max_tool_calls=settings.max_tool_calls,
            delay_s=args.delay,
        )
        reports.append(report)
        if not args.no_save:
            saved = save_report(report)
            print(f"Saved report: {saved}")

    if len(reports) > 1:
        print_comparison(reports)

    return 0 if all(r["passed"] == r["total"] for r in reports) else 1


def main(argv: list[str] | None = None) -> int:
    return asyncio.run(_async_main(_parse_args(argv)))


if __name__ == "__main__":
    raise SystemExit(main())
