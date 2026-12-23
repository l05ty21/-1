"""验证真实模型请求协议；用模拟服务避免消耗 API 额度。"""
import asyncio
import json

import httpx
import pytest

from app.config import settings
from app.services import llm
from app.services.search import _demo_results
from urllib.parse import parse_qs, urlparse


@pytest.mark.parametrize("model", ["flash", "pro"])
@pytest.mark.parametrize("thinking", [False, True])
def test_model_and_thinking_are_independent(monkeypatch, model, thinking):
    monkeypatch.setattr(settings, "llm_model_flash", "deepseek-flash")
    monkeypatch.setattr(settings, "llm_model_pro", "deepseek-v4-pro")
    real_client = httpx.AsyncClient

    def handler(request):
        payload = json.loads(request.content)
        assert payload["model"] == ("deepseek-flash" if model == "flash" else "deepseek-v4-pro")
        assert payload["thinking"]["type"] == ("enabled" if thinking else "disabled")
        assert payload["stream"] is True
        chunks = []
        if thinking:
            chunks.append({"choices": [{"delta": {"reasoning_content": "分析"}}]})
        chunks.append({"choices": [{"delta": {"content": "回答"}}]})
        body = "".join("data: " + json.dumps(chunk) + "\n\n" for chunk in chunks) + "data: [DONE]\n\n"
        return httpx.Response(200, text=body, headers={"content-type": "text/event-stream"})

    monkeypatch.setattr(llm.httpx, "AsyncClient", lambda **kwargs: real_client(transport=httpx.MockTransport(handler), **kwargs))

    async def run():
        return [item async for item in llm.stream_llm(
            [{"role": "user", "content": "测试"}], model=model,
            thinking=thinking, api_key="test-key-not-real",
        )]

    events = asyncio.run(run())
    assert events == ([("reasoning", "分析")] if thinking else []) + [("content", "回答")]


def test_search_fallback_encodes_query():
    query = "中文 & Python #1?"
    for result in _demo_results(query):
        parsed = parse_qs(urlparse(result["url"]).query)
        assert (parsed.get("wd") or parsed.get("q")) == [query]
        assert result["source"] == "demo"
