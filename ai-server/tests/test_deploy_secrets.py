"""Every rotated provider key must reach the Cloudflare Worker.

A key name has to appear in three places: app/llm/keys.py (rotation),
worker.py (copied from Worker bindings into the environment) and
scripts/deploy-ai.mjs (uploaded from .env as a Worker secret).
"""

import ast
import re
from pathlib import Path

from app.llm.keys import KEY_NAMES

SERVER = Path(__file__).resolve().parents[1]
DEPLOY_SCRIPT = SERVER.parent / "scripts" / "deploy-ai.mjs"


def _worker_secret_names() -> set[str]:
    tree = ast.parse((SERVER / "worker.py").read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(
            isinstance(t, ast.Name) and t.id == "_SECRET_NAMES" for t in node.targets
        ):
            return set(ast.literal_eval(node.value))
    raise AssertionError("_SECRET_NAMES not found in worker.py")


def _deploy_secret_names() -> set[str]:
    match = re.search(r"const secretNames = \[([^\]]*)\]", DEPLOY_SCRIPT.read_text(encoding="utf-8"))
    assert match, "secretNames not found in scripts/deploy-ai.mjs"
    return set(re.findall(r"'([A-Z0-9_]+)'", match.group(1)))


def _rotated_names() -> set[str]:
    return {name for names in KEY_NAMES.values() for name in names}


def test_worker_reads_every_rotated_key():
    assert _rotated_names() <= _worker_secret_names()


def test_deploy_uploads_every_rotated_key():
    assert _rotated_names() <= _deploy_secret_names()


def test_worker_and_deploy_list_the_same_secrets():
    assert _worker_secret_names() == _deploy_secret_names()
