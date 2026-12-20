"""Direct Gemini and Groq calls for runtimes that cannot install LiteLLM.

Cloudflare Python Workers cannot bundle LiteLLM's native dependencies, so the
hosted assistant uses the same Provider interface over HTTPS instead.
"""

from __future__ import annotations

import asyncio
import json
import urllib.error
import urllib.request
from collections.abc import AsyncIterator
from typing import Any

from app.llm.keys import gemini_key_order, groq_key_order
from app.llm.provider import Chunk, TextChunk, ToolCall
from app.llm.usage import from_gemini, from_openai, record

_THOUGHT_SIGNATURES: dict[str, str] = {}


class ProviderHttpError(Exception):
    def __init__(self, status: int, body: str) -> None:
        super().__init__(f"HTTP {status}: {body[:500]}")
        self.status = status
        self.body = body


async def _post_json(url: str, payload: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
    """POST JSON. Python Workers block sockets, so use the runtime fetch when it exists."""
    try:
        from js import Object, fetch
        from pyodide.ffi import to_js
    except ImportError:
        return await asyncio.to_thread(_post_json_urllib, url, payload, headers)

    init = to_js(
        {
            "method": "POST",
            "headers": {"Content-Type": "application/json", **headers},
            "body": json.dumps(payload),
        },
        dict_converter=Object.fromEntries,
    )
    response = await fetch(url, init)
    body = str(await response.text())
    if int(response.status) >= 400:
        raise ProviderHttpError(int(response.status), body)
    return json.loads(body)


def _post_json_urllib(url: str, payload: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", **headers},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise ProviderHttpError(exc.code, body) from exc


def _text_of(content: Any) -> str:
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    return json.dumps(content, ensure_ascii=False)


class GeminiProvider:
    def __init__(self, model: str) -> None:
        self.model = model.split("/", 1)[1] if model.startswith("gemini/") else model

    async def stream(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> AsyncIterator[Chunk]:
        payload = _gemini_payload(messages, tools)
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"
        keys = gemini_key_order()
        data: dict[str, Any] | None = None
        for index, key in enumerate(keys):
            try:
                data = await _post_json(url, payload, {"x-goog-api-key": key})
                break
            except Exception:
                if index + 1 < len(keys):
                    continue
                raise
        assert data is not None
        usage = from_gemini(data.get("usageMetadata"))
        if usage is not None:
            record(self.model, usage)
        for chunk in _gemini_chunks(data):
            yield chunk


class GroqProvider:
    def __init__(self, model: str) -> None:
        self.model = model.split("/", 1)[1] if model.startswith("groq/") else model

    async def stream(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> AsyncIterator[Chunk]:
        payload: dict[str, Any] = {"model": self.model, "messages": messages}
        if tools:
            payload["tools"] = tools
        keys = groq_key_order()
        data: dict[str, Any] | None = None
        last_error: Exception | None = None
        for index, key in enumerate(keys):
            try:
                data = await _post_json(
                    "https://api.groq.com/openai/v1/chat/completions",
                    payload,
                    {"Authorization": f"Bearer {key}"},
                )
                break
            except Exception as exc:
                last_error = exc
                if index + 1 < len(keys):
                    continue
                raise
        if data is None:
            raise last_error or RuntimeError("GROQ_API_KEY is not set")
        usage = from_openai(data.get("usage"))
        if usage is not None:
            record(self.model, usage)
        choice = (data.get("choices") or [{}])[0]
        message = choice.get("message") or {}
        content = message.get("content")
        if isinstance(content, str) and content:
            yield TextChunk(content)
        for index, call in enumerate(message.get("tool_calls") or []):
            function = call.get("function") or {}
            raw_args = function.get("arguments") or "{}"
            try:
                args = json.loads(raw_args) if isinstance(raw_args, str) else raw_args
            except json.JSONDecodeError:
                args = None
            yield ToolCall(
                id=str(call.get("id") or f"call_{index}"),
                name=str(function.get("name") or ""),
                args=args if isinstance(args, dict) or args is None else {},
            )


def make_http_provider(model: str) -> GeminiProvider | GroqProvider:
    if model.startswith("groq/"):
        return GroqProvider(model)
    if model.startswith("gemini/") or model.startswith("google/"):
        return GeminiProvider(model)
    raise ValueError(f"No HTTP provider for model {model}")


_GEMINI_UNSUPPORTED_SCHEMA_KEYS = {
    "additionalProperties",
    "unevaluatedProperties",
    "patternProperties",
    "$schema",
    "$id",
    "$defs",
    "definitions",
    "examples",
    "const",
}


def _gemini_schema(value: Any) -> Any:
    """Gemini rejects JSON Schema keywords such as additionalProperties."""
    if isinstance(value, list):
        return [_gemini_schema(item) for item in value]
    if not isinstance(value, dict):
        return value
    return {
        key: _gemini_schema(item)
        for key, item in value.items()
        if key not in _GEMINI_UNSUPPORTED_SCHEMA_KEYS
    }


def _gemini_payload(messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:
    system_parts: list[str] = []
    contents: list[dict[str, Any]] = []
    names_by_id: dict[str, str] = {}

    for message in messages:
        role = message.get("role")
        if role == "system":
            text = _text_of(message.get("content"))
            if text:
                system_parts.append(text)
            continue
        if role == "tool":
            call_id = str(message.get("tool_call_id") or "")
            name = names_by_id.get(call_id, "tool")
            raw = message.get("content")
            try:
                response = json.loads(raw) if isinstance(raw, str) else raw
            except json.JSONDecodeError:
                response = {"result": raw}
            if not isinstance(response, dict):
                response = {"result": response}
            contents.append(
                {
                    "role": "user",
                    "parts": [{"functionResponse": {"name": name, "response": response}}],
                }
            )
            continue
        if role == "assistant" and message.get("tool_calls"):
            parts: list[dict[str, Any]] = []
            text = _text_of(message.get("content"))
            if text:
                parts.append({"text": text})
            for call in message.get("tool_calls") or []:
                function = call.get("function") or {}
                name = str(function.get("name") or "")
                call_id = str(call.get("id") or "")
                if call_id and name:
                    names_by_id[call_id] = name
                raw_args = function.get("arguments") or "{}"
                try:
                    args = json.loads(raw_args) if isinstance(raw_args, str) else raw_args
                except json.JSONDecodeError:
                    args = {}
                part: dict[str, Any] = {"functionCall": {"name": name, "args": args if isinstance(args, dict) else {}}}
                signature = _THOUGHT_SIGNATURES.get(call_id)
                if signature:
                    part["thoughtSignature"] = signature
                parts.append(part)
            contents.append({"role": "model", "parts": parts or [{"text": ""}]})
            continue
        gemini_role = "model" if role == "assistant" else "user"
        contents.append({"role": gemini_role, "parts": [{"text": _text_of(message.get("content"))}]})

    payload: dict[str, Any] = {"contents": contents}
    if system_parts:
        payload["systemInstruction"] = {"parts": [{"text": "\n\n".join(system_parts)}]}
    if tools:
        declarations = []
        for tool in tools:
            function = tool.get("function") or tool
            declarations.append(
                {
                    "name": function.get("name"),
                    "description": function.get("description") or "",
                    "parameters": _gemini_schema(
                        function.get("parameters") or {"type": "object", "properties": {}}
                    ),
                }
            )
        payload["tools"] = [{"functionDeclarations": declarations}]
    return payload


def _gemini_chunks(data: dict[str, Any]) -> list[Chunk]:
    chunks: list[Chunk] = []
    candidates = data.get("candidates") or []
    if not candidates:
        feedback = data.get("promptFeedback") or data.get("error") or data
        raise RuntimeError(f"Gemini returned no candidates: {feedback}")
    parts = ((candidates[0].get("content") or {}).get("parts")) or []
    call_index = 0
    for part in parts:
        text = part.get("text")
        if isinstance(text, str) and text:
            chunks.append(TextChunk(text))
        call = part.get("functionCall")
        if isinstance(call, dict):
            call_id = str(call.get("id") or f"gemini_{call_index}")
            call_index += 1
            signature = part.get("thoughtSignature")
            if isinstance(signature, str) and signature:
                _THOUGHT_SIGNATURES[call_id] = signature
            args = call.get("args") if isinstance(call.get("args"), dict) else {}
            chunks.append(ToolCall(id=call_id, name=str(call.get("name") or ""), args=args))
    return chunks
