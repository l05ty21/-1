"""后端接口集成测试（pytest + FastAPI TestClient）。

测试使用独立数据库 deepseek_chat_test 与内置演示引擎（不消耗真实 API Key）。
运行前请确保本机 MySQL 已启动：
    cd backend && python -m pytest tests -v
"""

import json
import os
import uuid

# 必须在导入 app 之前设置环境变量
os.environ["DB_NAME"] = "deepseek_chat_test"
os.environ["LLM_API_KEY"] = ""
os.environ["TAVILY_API_KEY"] = ""

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def stub_search(monkeypatch):
    # 外网抓取另作冒烟验证；接口测试固定搜索结果，避免超时与验证码影响。
    async def search(query, demo=False):
        return [{"title": query, "url": "https://example.com/reference", "snippet": "测试资料", "source": "test"}]

    monkeypatch.setattr("app.routers.chat.web_search", search)


def register(client: TestClient, prefix: str = "user"):
    username = f"{prefix}_{uuid.uuid4().hex[:10]}"
    resp = client.post(
        "/api/auth/register", json={"username": username, "password": "123456"}
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    return data["access_token"], data["user"]


def auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def parse_sse(text: str) -> list[tuple[str, dict]]:
    events = []
    for block in text.replace("\r\n", "\n").split("\n\n"):
        event = None
        data_lines = []
        for line in block.splitlines():
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                data_lines.append(line[5:].strip())
        if event and data_lines:
            events.append((event, json.loads("\n".join(data_lines))))
    return events


def test_health(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_register_login_and_validation(client):
    token, user = register(client, "auth")
    assert user["username"].startswith("auth_")
    assert user["has_api_key"] is False

    # 重复注册
    dup = client.post(
        "/api/auth/register",
        json={"username": user["username"], "password": "123456"},
    )
    assert dup.status_code == 400
    assert "已存在" in dup.json()["detail"]

    # 参数校验
    short = client.post(
        "/api/auth/register", json={"username": "ab", "password": "123456"}
    )
    assert short.status_code == 422

    # 错误密码
    wrong = client.post(
        "/api/auth/login",
        json={"username": user["username"], "password": "wrong-pass"},
    )
    assert wrong.status_code == 401

    # 正确登录
    login = client.post(
        "/api/auth/login",
        json={"username": user["username"], "password": "123456"},
    )
    assert login.status_code == 200
    login_token = login.json()["access_token"]

    me = client.get("/api/auth/me", headers=auth_header(login_token))
    assert me.status_code == 200
    assert me.json()["id"] == user["id"]

    # 未登录访问受保护接口
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/sessions").status_code == 401


def test_session_crud_and_isolation(client):
    token, _ = register(client, "sess")
    headers = auth_header(token)

    created = client.post("/api/sessions", headers=headers, json={"title": "我的会话"})
    assert created.status_code == 201
    session_id = created.json()["id"]
    assert created.json()["title"] == "我的会话"

    listed = client.get("/api/sessions", headers=headers).json()
    assert any(item["id"] == session_id for item in listed)

    renamed = client.patch(
        f"/api/sessions/{session_id}", headers=headers, json={"title": "重命名后的会话"}
    )
    assert renamed.status_code == 200
    assert renamed.json()["title"] == "重命名后的会话"

    empty_msgs = client.get(f"/api/sessions/{session_id}/messages", headers=headers)
    assert empty_msgs.status_code == 200
    assert empty_msgs.json() == []

    # 其他用户无法访问/修改/删除该会话
    other_token, _ = register(client, "other")
    other_headers = auth_header(other_token)
    assert client.get("/api/sessions", headers=other_headers).json() == []
    assert (
        client.get(f"/api/sessions/{session_id}/messages", headers=other_headers).status_code
        == 404
    )
    assert (
        client.patch(
            f"/api/sessions/{session_id}", headers=other_headers, json={"title": "x"}
        ).status_code
        == 404
    )
    assert (
        client.delete(f"/api/sessions/{session_id}", headers=other_headers).status_code
        == 404
    )

    deleted = client.delete(f"/api/sessions/{session_id}", headers=headers)
    assert deleted.status_code == 200
    assert client.get(f"/api/sessions/{session_id}/messages", headers=headers).status_code == 404


def test_chat_stream_thinking_search_and_persistence(client):
    token, _ = register(client, "chat")
    headers = auth_header(token)

    payload = {
        "message": "帮我规划昆明三天旅游",
        "model": "pro",
        "thinking": True,
        "search": True,
    }
    resp = client.post("/api/chat/stream", headers=headers, json=payload)
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("text/event-stream")
    assert resp.headers.get("x-accel-buffering") == "no"

    events = parse_sse(resp.text)
    names = [name for name, _ in events]

    # 事件顺序：session → search(start/done) → reasoning/content 混合 → done
    assert events[0][0] == "session"
    session_id = events[0][1]["session_id"]
    assert events[0][1]["title"] == "帮我规划昆明三天旅游"
    assert names.index("search") < names.index("reasoning") < names.index("done")
    assert names[-1] == "done"

    search_done = [data for name, data in events if name == "search"][-1]
    assert search_done["status"] == "done"
    assert isinstance(search_done["results"], list)

    reasoning = "".join(data["delta"] for name, data in events if name == "reasoning")
    content = "".join(data["delta"] for name, data in events if name == "content")
    assert len(reasoning) > 20
    assert "昆明三天旅游规划" in content
    assert "|" in content  # GFM 表格
    done = [data for name, data in events if name == "done"][-1]
    assert done["demo"] is True
    assert isinstance(done["message_id"], int)

    # 落库检查
    msgs = client.get(f"/api/sessions/{session_id}/messages", headers=headers).json()
    assert [m["role"] for m in msgs] == ["user", "assistant"]
    assistant = msgs[1]
    assert assistant["content"] == content
    assert assistant["reasoning"] == reasoning
    assert assistant["model"] == "pro"
    assert assistant["thinking_enabled"] is True
    assert assistant["search_enabled"] is True
    assert isinstance(assistant["search_results"], list)

    # 重新生成：删除旧助手消息，不新增用户消息
    old_assistant_id = assistant["id"]
    regen = client.post(
        "/api/chat/stream",
        headers=headers,
        json={
            "session_id": session_id,
            "message": "帮我规划昆明三天旅游",
            "model": "flash",
            "thinking": False,
            "search": False,
            "regenerate": True,
        },
    )
    assert regen.status_code == 200
    regen_events = parse_sse(regen.text)
    regen_done = [data for name, data in regen_events if name == "done"][-1]
    assert regen_done["message_id"] != old_assistant_id

    msgs_after = client.get(f"/api/sessions/{session_id}/messages", headers=headers).json()
    assert [m["role"] for m in msgs_after] == ["user", "assistant"]
    assert msgs_after[1]["id"] == regen_done["message_id"]
    assert msgs_after[1]["model"] == "flash"
    assert msgs_after[1]["thinking_enabled"] is False


def test_chat_stream_plain_and_auth(client):
    token, _ = register(client, "plain")
    headers = auth_header(token)

    # 未登录 401
    assert client.post("/api/chat/stream", json={"message": "hi"}).status_code == 401

    # 空消息 422
    assert (
        client.post("/api/chat/stream", headers=headers, json={"message": ""}).status_code
        == 422
    )

    resp = client.post(
        "/api/chat/stream",
        headers=headers,
        json={
            "message": "用 Python 写一个快速排序",
            "model": "flash",
            "thinking": False,
            "search": False,
        },
    )
    assert resp.status_code == 200
    events = parse_sse(resp.text)
    names = [name for name, _ in events]
    assert "reasoning" not in names
    assert "search" not in names
    content = "".join(data["delta"] for name, data in events if name == "content")
    assert "```python" in content
    assert "quick_sort" in content


def test_user_api_key_and_balance(client):
    token, _ = register(client, "key")
    headers = auth_header(token)

    balance = client.get("/api/user/balance", headers=headers)
    assert balance.status_code == 200
    assert balance.json()["demo"] is True
    assert balance.json()["balance"] == "演示模式"

    short = client.put("/api/user/api-key", headers=headers, json={"api_key": "abc"})
    assert short.status_code == 400

    saved = client.put(
        "/api/user/api-key", headers=headers, json={"api_key": "sk-test-1234567890"}
    )
    assert saved.status_code == 200
    assert saved.json()["has_api_key"] is True
    assert saved.json()["masked_key"].startswith("sk-")
    assert "1234567890" not in saved.json()["masked_key"]

    me = client.get("/api/auth/me", headers=headers).json()
    assert me["has_api_key"] is True

    cleared = client.put("/api/user/api-key", headers=headers, json={"api_key": ""})
    assert cleared.status_code == 200
    assert cleared.json()["has_api_key"] is False
    assert cleared.json()["masked_key"] is None
