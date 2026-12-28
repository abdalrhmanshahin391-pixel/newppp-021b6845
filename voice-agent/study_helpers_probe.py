"""PROBE ONLY (never merged): the site's translation requests, once each, with their time and tokens."""

from __future__ import annotations

import asyncio
import json
import os
import time
from typing import Any

LIMITS = ("x-ratelimit-limit-requests", "x-ratelimit-limit-tokens", "x-ratelimit-remaining-tokens")


async def run(cases: list[dict[str, Any]]) -> dict[str, Any]:
    key = os.getenv("GROQ_API_KEY", "").strip()
    if not key:
        return {"outcome": "secret_missing", "cases": []}
    from openai import AsyncOpenAI

    client = AsyncOpenAI(api_key=key, base_url="https://api.groq.com/openai/v1", max_retries=0)
    gate = asyncio.Semaphore(4)
    models = [f"{m.id} {getattr(m, 'context_window', '')}" for m in (await client.models.list()).data]

    async def one(index: int, case: dict[str, Any]) -> dict[str, Any]:
        async with gate:
            # Every fourth language on the ordinary tier, to compare the time.
            tier = "on_demand" if (index // 4) % 4 == 3 else "flex"
            for attempt in range(2):
                started = time.monotonic()
                try:
                    raw = await client.chat.completions.with_raw_response.create(
                        **case["request"], extra_body={"service_tier": tier}
                    )
                    response = raw.parse()
                    return {
                        "id": case["id"],
                        "tier": tier,
                        "seconds": round(time.monotonic() - started, 2),
                        "finish": response.choices[0].finish_reason,
                        "usage": response.usage.model_dump() if response.usage else {},
                        "limits": {name: raw.headers.get(name) for name in LIMITS},
                        "answer": response.choices[0].message.content or "",
                    }
                except Exception as error:
                    failure = {
                        "id": case["id"],
                        "tier": tier,
                        "error": type(error).__name__,
                        "status": getattr(error, "status_code", None),
                    }
                    if getattr(error, "status_code", None) not in (429, 498):
                        return failure
                    tier = "on_demand"
                    await asyncio.sleep(2)
            return failure

    results = await asyncio.gather(*(one(i, case) for i, case in enumerate(cases)))
    return {"outcome": "ok " + ", ".join(sorted(models)), "cases": list(results)}


def report(result: dict[str, Any]) -> str:
    lines = [f"Outcome: {result.get('outcome')}"]
    lines += ["ANSWER " + json.dumps(item, ensure_ascii=False) for item in result["cases"]]
    return "\n".join(lines) + "\n"
