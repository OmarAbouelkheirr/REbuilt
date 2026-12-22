"""Talk to the local HUB tutor v2 model yourself.

Starts llama-server with the v2 GGUF (if it is not already running), then lets you
pick a mission and type questions. Uses the exact v2 prompt (build_messages).

Run:  run_chat.bat   (or)   ..\\..\\ai-server\\.venv\\Scripts\\python chat.py
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
sys.stdin.reconfigure(encoding="utf-8")
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from build_dataset_v2 import GATHER_GOALS, build_messages, load_facts  # noqa: E402

MODEL = Path(os.environ.get("HUB_GGUF", r"E:\REBOOT-ML\gguf\hub-tutor-v2-q4_k_m.gguf"))
SERVER = Path(os.environ.get("LLAMA_SERVER", r"E:\REBOOT-ML\llama.cpp\bin\llama-server.exe"))
PORT = int(os.environ.get("HUB_PORT", "8088"))
THREADS = os.environ.get("HUB_THREADS", "4")
URL = f"http://127.0.0.1:{PORT}"

HELP = """Commands:
  /m            pick another mission
  /state D C    set state: delivered D, carrying C (gather missions only)
  /nostate      clear state
  /facts        show the facts the model sees
  /prompt       show the full prompt of the last question
  /cloud        toggle: also ask the real cloud HUB the same question (uses API quota)
  /q            quit
Anything else is sent to HUB as the player's question."""


def http(path: str, body: dict | None = None, timeout: float = 120):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(URL + path, data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def server_up() -> bool:
    try:
        return http("/health", timeout=2).get("status") == "ok"
    except Exception:
        return False


def start_server():
    if server_up():
        print(f"Using llama-server already running on port {PORT}.")
        return None
    for p in (MODEL, SERVER):
        if not p.exists():
            sys.exit(f"Missing: {p}")
    print(f"Starting llama-server with {MODEL.name} ({THREADS} threads)...")
    log = open(HERE / "llama-server.log", "w", encoding="utf-8")
    proc = subprocess.Popen(
        [str(SERVER), "-m", str(MODEL), "--port", str(PORT), "--host", "127.0.0.1",
         "-t", THREADS, "-c", "2048", "--no-webui"],
        stdout=log, stderr=subprocess.STDOUT,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    for _ in range(120):
        if proc.poll() is not None:
            sys.exit("llama-server exited; see llama-server.log")
        if server_up():
            print("Model loaded.\n")
            return proc
        time.sleep(0.5)
    proc.kill()
    sys.exit("llama-server did not start in 60s; see llama-server.log")


def pick_mission(facts: dict) -> str:
    names = list(facts)
    print("\nMissions:")
    for i, n in enumerate(names, 1):
        print(f"  {i:2}. {n:22} [{facts[n]['kind']}] {facts[n]['task'][:70]}")
    while True:
        s = input("\nMission number or name: ").strip()
        if s.isdigit() and 1 <= int(s) <= len(names):
            return names[int(s) - 1]
        if s in facts:
            return s
        print("Not found, try again.")


def main() -> int:
    facts = load_facts()
    proc = start_server()
    try:
        group = pick_mission(facts)
        state = None
        last_msgs = None
        cloud = None
        compare = False
        print(f"\nMission: {group}  ({facts[group]['kind']})\n{HELP}\n")
        while True:
            tag = f"{group}" + (f" | delivered {state['progress'][0]}/{state['progress'][1]}, carrying {state['carrying']}" if state else "")
            try:
                q = input(f"[{tag}] You: ").strip()
            except (EOFError, KeyboardInterrupt):
                break
            if not q:
                continue
            if q == "/q":
                break
            if q == "/m":
                group, state = pick_mission(facts), None
                print(f"\nMission: {group}  ({facts[group]['kind']})\n")
                continue
            if q == "/facts":
                print("Task:", facts[group]["task"])
                for f in facts[group]["facts"]:
                    print(" -", f["text"])
                continue
            if q == "/prompt":
                print(last_msgs[1]["content"] if last_msgs else "(no question yet)")
                continue
            if q == "/cloud":
                if cloud is None:
                    print("Loading the cloud HUB (ai-server)...")
                    from cloud_hub import CloudHub
                    cloud = CloudHub()
                compare = not compare
                print("Cloud comparison ON" if compare else "Cloud comparison OFF")
                continue
            if q == "/nostate":
                state = None
                continue
            if q.startswith("/state"):
                if group not in GATHER_GOALS:
                    print(f"State only applies to: {', '.join(GATHER_GOALS)}")
                    continue
                try:
                    d, c = map(int, q.split()[1:3])
                    state = {"progress": [d, GATHER_GOALS[group]], "carrying": c}
                except ValueError:
                    print("Usage: /state DELIVERED CARRYING   e.g. /state 1 0")
                continue
            if q.startswith("/"):
                print(HELP)
                continue
            last_msgs = build_messages(group, q, state)
            t = time.perf_counter()
            r = http("/v1/chat/completions", {"messages": last_msgs, "temperature": 0, "max_tokens": 120})
            dt = time.perf_counter() - t
            label = "LOCAL" if compare else "HUB"
            print(f"{label}: {r['choices'][0]['message']['content'].strip()}   ({dt:.1f}s)")
            if compare:
                try:
                    text, cdt, rung = cloud.ask(q, cloud.context(group, facts[group]["task"], state))
                    print(f"CLOUD: {text}   ({cdt:.1f}s{f', rung {rung}' if rung is not None else ''})")
                except Exception as exc:  # keep the chat alive
                    print(f"CLOUD: [failed: {type(exc).__name__}: {exc}]")
            print()
    finally:
        if proc is not None:
            proc.terminate()
            print("Stopped llama-server.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
