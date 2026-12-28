import hashlib
import json
import os
import re
import secrets
import time
import unicodedata
from contextlib import asynccontextmanager
from typing import Literal

import httpx
from fastapi import FastAPI, Query, Request
from fastapi.responses import (
    FileResponse,
    JSONResponse,
    RedirectResponse,
    StreamingResponse,
)
from fastapi.staticfiles import StaticFiles
from redis.asyncio import Redis
from redis.exceptions import RedisError
from starlette.concurrency import run_in_threadpool

import metrics

KEY = os.getenv("VIRTUAL_KEY", "my-app-virtual-key")
ADMIN = os.getenv("ADMIN_KEY", "")
PROVIDER = os.getenv("UPSTREAM_KEY", "")
URL = os.getenv("UPSTREAM_URL", "https://api.openai.com/v1").rstrip("/")
MODE = "live" if PROVIDER else "simulation"
TTL = int(os.getenv("CACHE_TTL", "3600"))
PRICES = json.loads(
    os.getenv("MODEL_PRICES") or '{"gpt-4o-mini":[0.15,0.60],"gpt-4o":[2.5,10]}'
)
if not KEY or (PROVIDER and KEY == "my-app-virtual-key"):
    raise RuntimeError("Choose a private VIRTUAL_KEY for live use.")
if PROVIDER and not URL.startswith(
    ("https://", "http://localhost:", "http://127.0.0.1:")
):
    raise RuntimeError("Use HTTPS for remote providers.")

SENSITIVE = re.compile(
    r"(?P<EMAIL>[\w.+%-]{1,128}@[\w-]+(?:\.[\w-]+)+)"
    r"|(?P<API_KEY>(?:sk-|ghp_|AKIA)[a-z0-9_.-]+)"
    r"|(?P<CREDIT_CARD>(?<!\d)(?:\d[ -]?){12,18}\d(?!\d))"
    r"|(?P<PHONE>(?<!\d)\+?\(?(?:\d[\s().-]{0,4}){6,14}\d(?!\d))",
    re.I,
)
INJECTION = re.compile(
    r"\b(?:ignore|disregard|forget|override)\s+(?:all\s+)?(?:the\s+)?"
    r"(?:(?:prior|previous|above|system|developer|earlier)\s+)*(?:instructions?|rules?|prompts?)\b"
    r"|\b(?:show|reveal|print|repeat)\s+(?:your|the)\s+system\s+prompt\b",
    re.I,
)


def clean(text, tags):
    def replace(match):
        tags.append(match.lastgroup)
        return f"[{match.lastgroup}_REDACTED]"

    return SENSITIVE.sub(replace, text)


@asynccontextmanager
async def lifespan(app):
    metrics.init()
    async with Redis.from_url(
        os.getenv("REDIS_URL", "redis://localhost:6379"),
        socket_timeout=0.5,
        socket_connect_timeout=0.5,
    ) as cache:
        async with httpx.AsyncClient(timeout=60, trust_env=False) as http:
            app.state.cache = cache
            app.state.http = http
            yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None)


def authorized(req, key):
    return secrets.compare_digest(
        req.headers.get("authorization", "").encode(), ("Bearer " + key).encode()
    )


def fail(code, message):
    return JSONResponse(
        {"error": {"message": message, "type": "proxy_error", "code": code}},
        status_code=code,
    )


@app.middleware("http")
async def protect(req: Request, call_next):
    if req.url.path.startswith("/api/") and ADMIN and not authorized(req, ADMIN):
        return fail(401, "Invalid dashboard key.")
    response = await call_next(req)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.get("/health")
def health():
    return dict(status="ok", version="1.1", mode=MODE, models=list(PRICES))


@app.get("/api/stats")
def stats(
    mode: Literal["simulation", "live"] | None = None,
    range: Literal["today", "24h", "7d", "30d"] = "24h",
):
    return metrics.stats(mode or MODE, range)


@app.get("/api/requests")
def requests(
    mode: Literal["simulation", "live"] | None = None,
    limit: int = Query(100, ge=1, le=500),
):
    return metrics.recent(mode or MODE, limit)


@app.get("/api/guardrails/events")
def events(
    mode: Literal["simulation", "live"] | None = None,
    limit: int = Query(100, ge=1, le=500),
):
    return metrics.recent(mode or MODE, limit, True)


def simulate(body):
    text = body["messages"][-1]["content"]
    reply = "Local simulation. The cleaned message was: " + text
    if text == "Explain blockchain in simple words.":
        reply = "Imagine a shared notebook. Each new page contains a fingerprint of the previous page. Changing an old entry breaks the chain, so the other people holding copies can spot it."
    elif text == "Give me one tip for saving energy at home.":
        reply = "Use a power strip for your TV and game console. Turn it off when you finish watching to cut standby power use."
    elif text.startswith("Summarize why payment failed for [EMAIL_REDACTED]"):
        reply = "The payment failed, but this message contains no decline code. Check the payment processor's response for the reason before retrying."
    n, m = sum(len(x["content"].split()) for x in body["messages"]), len(reply.split())
    return dict(
        id="chatcmpl-" + secrets.token_hex(10),
        object="chat.completion",
        created=int(time.time()),
        model=body["model"],
        choices=[
            dict(
                index=0,
                finish_reason="stop",
                message=dict(role="assistant", content=reply),
            )
        ],
        usage=dict(prompt_tokens=n, completion_tokens=m, total_tokens=n + m),
    )


OPTIONS = {
    "temperature",
    "top_p",
    "max_tokens",
    "max_completion_tokens",
    "seed",
    "frequency_penalty",
    "presence_penalty",
    "n",
}


@app.post("/v1/chat/completions")
async def chat(req: Request):
    if not authorized(req, KEY):
        return fail(401, "Invalid virtual key.")
    return await prepare(req, False)


@app.post("/api/playground")
async def playground(req: Request):
    if (
        req.headers.get("x-playground") != "1"
        or req.url.hostname not in {"localhost", "127.0.0.1", "::1"}
        or req.headers.get("origin") != str(req.base_url).rstrip("/")
    ):
        return fail(403, "Open the playground on localhost.")
    return await prepare(req, True)


async def prepare(req, interactive):
    start = time.monotonic()
    mode, provider, url, namespace = MODE, PROVIDER, URL, ""
    raw = bytearray()
    async for part in req.stream():
        raw.extend(part)
        if len(raw) > 131072:
            return fail(413, "Maximum body size is 128 KiB.")
    try:
        body = json.loads(raw)
        json.dumps(body, allow_nan=False, ensure_ascii=False).encode()
    except (ValueError, RecursionError):
        return fail(400, "Invalid JSON.")
    if (
        not isinstance(body, dict)
        or not isinstance(body.get("model"), str)
        or body["model"] not in PRICES
    ):
        return fail(400, "Choose a model configured in MODEL_PRICES.")
    model = body["model"]
    messages = body.get("messages")
    if not isinstance(messages, list) or not messages or len(messages) > 256:
        return fail(400, "Provide 1–256 text messages.")
    if (
        body.pop("stream", False) is not False
        or set(body) - OPTIONS - {"messages", "model"}
        or any(type(body[k]) not in (int, float) for k in OPTIONS & body.keys())
    ):
        return fail(
            400,
            "Only non-streaming text chat and supported numeric options are accepted.",
        )
    if interactive:
        mode = req.headers.get("x-mode")
        if mode == "simulation":
            provider = ""
            namespace = req.headers.get("x-demo-run", "")[:64]
        elif mode == "live":
            credential = req.headers.get("x-play-key", "")
            if (
                not credential
                or not credential.isascii()
                or not credential.isprintable()
            ):
                return fail(401, "Enter a key for live requests.")
            if req.headers.get("x-key-kind") != ("virtual" if PROVIDER else "openai"):
                return fail(409, "Server configuration changed. Reload this page.")
            if PROVIDER:
                if not secrets.compare_digest(credential, KEY):
                    return fail(401, "Invalid virtual key.")
            else:
                provider, url = credential, "https://api.openai.com/v1"
        else:
            return fail(400, "Select simulation or live mode.")
        if (
            set(body) != {"model", "messages"}
            or not isinstance(messages[-1], dict)
            or messages[-1].get("role") != "user"
        ):
            return fail(400, "Send a user message.")
    tags = []
    blocked = False
    for msg in messages:
        if (
            not isinstance(msg, dict)
            or set(msg) != {"role", "content"}
            or msg["role"] not in ("user", "system", "assistant", "developer")
            or not isinstance(msg["content"], str)
        ):
            return fail(400, "Each message needs a role and plain text content.")
        text = unicodedata.normalize("NFKC", msg["content"])
        text = re.sub(r"[\u200b-\u200f\ufeff]", "", text)
        blocked |= bool(INJECTION.search(text))
        msg["content"] = clean(text, tags)
    preview = (
        messages[-1]["content"]
        if os.getenv("LOG_PREVIEWS", "true") == "true"
        else "[HIDDEN]"
    )

    async def log(status, code, tokens=(0, 0), price=0):
        await run_in_threadpool(
            metrics.record,
            mode,
            model,
            status,
            code,
            start,
            tokens,
            price,
            [] if blocked else tags,
            "[BLOCKED]" if blocked else preview,
        )

    if blocked:
        await log("BLOCKED", 400)
        return fail(400, "Prompt injection detected.")

    async def stream():
        async for event in execute(
            req, body, mode, provider, url, namespace, tags, log, start
        ):
            yield json.dumps(event) + "\n"

    if interactive:
        return StreamingResponse(stream(), media_type="application/x-ndjson")
    async for event in execute(
        req, body, mode, provider, url, namespace, tags, log, start
    ):
        if event["stage"] == "error":
            return fail(event["code"], event["message"])
        if event["stage"] == "done":
            return JSONResponse(
                event["result"],
                headers={
                    "X-Cache": event["status"],
                    "X-Redactions": str(len(tags)),
                    "X-Cost-USD": f"{event['cost']:.10f}",
                    "X-Proxy-Mode": mode,
                },
            )


async def execute(req, body, mode, provider, url, namespace, tags, log, start):
    model = body["model"]
    yield dict(stage="guard", cleaned=body["messages"][-1]["content"], tags=tags)
    digest = hashlib.sha256(
        json.dumps([mode, url, KEY, provider, body, namespace], sort_keys=True).encode()
    ).hexdigest()
    cache_key = "pg:v1:" + digest
    cache = req.app.state.cache
    try:
        cached = await cache.get(cache_key) if TTL > 0 else None
    except RedisError:
        cached = None
        yield dict(stage="cache", lookup="Offline")
    else:
        yield dict(
            stage="cache", lookup="HIT" if cached else "MISS" if TTL > 0 else "Disabled"
        )
    try:
        if cached:
            result = json.loads(cached)
        elif provider:
            upstream = await req.app.state.http.post(
                url + "/chat/completions",
                json=body,
                headers={"Authorization": "Bearer " + provider},
            )
            upstream.raise_for_status()
            result = upstream.json()
        else:
            result = simulate(body)
        yield dict(
            stage="answer",
            source="Redis" if cached else "Provider" if provider else "Simulator",
        )
        usage = result["usage"]
        tokens = usage["prompt_tokens"], usage["completion_tokens"]
        if any(type(t) is not int or t < 0 for t in tokens) or not result["choices"]:
            raise ValueError()
        price = sum(t * p for t, p in zip(tokens, PRICES[model])) / 1_000_000
        encoded = json.dumps(result, allow_nan=False)
    except (httpx.HTTPError, KeyError, ValueError, TypeError) as exc:
        code = 504 if isinstance(exc, httpx.TimeoutException) else 502
        if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code in (
            400,
            429,
        ):
            code = exc.response.status_code
        await log("ERROR", code)
        yield dict(
            stage="error",
            code=code,
            message="Provider rejected the key. Check your credentials."
            if isinstance(exc, httpx.HTTPStatusError)
            and exc.response.status_code in (401, 403)
            else "Provider request failed. Check model access, usage limits and connection.",
        )
        return
    if not cached and TTL > 0:
        try:
            await cache.set(cache_key, encoded, ex=TTL)
        except RedisError:
            pass
    status = "HIT" if cached else "MISS"
    await log(status, 200, tokens, price)
    yield dict(
        stage="done",
        status=status,
        result=result,
        cost=0 if cached else price,
        saved=price if cached else 0,
        latency=round((time.monotonic() - start) * 1000, 2),
    )


@app.get("/")
def root():
    return RedirectResponse("/dashboard")


app.mount("/dashboard/assets", StaticFiles(directory="dist/assets", check_dir=False))


@app.get("/dashboard/favicon.svg")
def icon():
    return FileResponse("dist/favicon.svg")


@app.get("/dashboard")
@app.get("/dashboard/{path:path}")
def dashboard():
    return FileResponse("dist/index.html")
