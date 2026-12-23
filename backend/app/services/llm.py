import asyncio
import json
from typing import AsyncIterator, Optional

import httpx

from ..config import settings


class LLMError(Exception):
    """面向用户的大模型调用错误。"""


def resolve_model(model: str, thinking: bool) -> str:
    """将前端逻辑模型映射为实际模型名。

    - 开启深度思考：强制使用推理模型（默认 deepseek-reasoner）
    - 关闭深度思考：flash → deepseek-chat；pro → deepseek-reasoner
    """
    if thinking:
        return settings.llm_model_thinking
    return settings.llm_model_pro if model == "pro" else settings.llm_model_flash


def resolve_api_key(api_key: Optional[str]) -> str:
    return (api_key or "").strip() or settings.llm_api_key


def is_demo_mode(api_key: Optional[str]) -> bool:
    return not resolve_api_key(api_key)


def build_system_prompt(thinking: bool, search_results: Optional[list] = None) -> str:
    parts = [
        "你是 DeepSeek，由深度求索（DeepSeek）创造的智能助手。"
        "请用简洁、准确、有条理的中文回答，并使用 Markdown（标题、列表、表格、代码块等）提升可读性，"
        "在代码块中标注语言类型。"
    ]
    if thinking:
        parts.append("请先充分分析问题、进行严谨的深度思考，再给出最终答案。")
    if search_results:
        lines = ["以下是联网搜索到的参考资料，请结合资料作答，并在引用处标注对应编号（如 [1]、[2]）："]
        for idx, item in enumerate(search_results, start=1):
            lines.append(
                f"[{idx}] {item.get('title', '')}\n链接：{item.get('url', '')}\n摘要：{item.get('snippet', '')}"
            )
        parts.append("\n".join(lines))
    return "\n\n".join(parts)


def _demo_reasoning(prompt: str, search_results: Optional[list]) -> str:
    short = " ".join(prompt.split())[:60]
    lines = [
        f"用户的问题是：「{short}」。",
        "我需要先明确这个问题的核心诉求，再组织一个结构清晰、可执行的回答。",
    ]
    if search_results:
        lines.append(
            f"用户开启了联网搜索，我应该先梳理检索到的 {len(search_results)} 条资料要点，并在回答中标注引用来源。"
        )
    else:
        lines.append("当前未启用联网搜索，我将基于已有知识作答，并提醒用户可开启联网搜索获取最新信息。")
    lines.append("回答结构上，先给出整体结论，再分点展开关键要点，最后补充实用的注意事项或示例。")
    return "\n".join(lines)


_KUNMING_PLAN = """## 昆明三天旅游规划

### Day 1：昆明市区经典游
- **上午**：翠湖公园，冬季红嘴鸥很多，建议买专用鸥粮，不要喂面包。
- **中午**：步行到云南陆军讲武堂，周一闭馆，注意提前查开放时间。
- **下午**：昆明老街、文明街、南屏街逛吃；云南大学东陆校区如果开放可顺路参观。
- **晚上**：地铁 1 号线到斗南站，逛斗南花市，晚上花市热闹，买花可现场快递。

### Day 2：石林一日游
- 建议 7:30—8:00 出发，可从昆明南站坐高铁到石林西站（约 20 分钟），再打车或乘公交到景区。
- 上午游览大石林，下午游览小石林、阿诗玛，景区内步行较多，建议穿舒适的鞋。
- 18:00 左右返回市区，晚上可去南强街或双桥夜市。

### Day 3：海埂大坝—西山龙门—返程
- 早上 8:00 左右到海埂大坝看红嘴鸥，清晨人少、光线好。
- 上午前往西山龙门，可坐索道或环保车，旺季排队尽量早去。
- 下午根据返程时间选择云南省博物馆（免费预约，周一闭馆）或官渡古镇。

### 住宿与交通
| 项目 | 建议 |
| --- | --- |
| 住宿 | 翠湖 / 南屏街 / 昆明站附近，吃喝和地铁都方便 |
| 机场到市区 | 地铁 6 号线转 3 号线，约 50 分钟 |
| 市内交通 | 地铁 + 打车足够，斗南、昆明南站都在 1 号线沿线 |

### 注意事项
1. 昆明冬季早晚温差大，白天约 15—20℃，早晚 5—8℃，建议薄羽绒或冲锋衣。
2. 紫外线强，注意防晒霜、墨镜、帽子。
3. 红嘴鸥季节为 11 月至次年 3 月，看鸥不要追鸥、不要喂面包。
4. 人均预算参考：不含往返大交通，约 1000—1800 元 / 3 天。"""

_CODE_SAMPLE = """```python
def quick_sort(arr):
    if len(arr) <= 1:
        return arr
    pivot = arr[len(arr) // 2]
    left = [x for x in arr if x < pivot]
    middle = [x for x in arr if x == pivot]
    right = [x for x in arr if x > pivot]
    return quick_sort(left) + middle + quick_sort(right)

if __name__ == "__main__":
    print(quick_sort([5, 3, 8, 1, 9, 2]))
```"""


def _demo_content(prompt: str, thinking: bool, search_results: Optional[list]) -> str:
    q = prompt.strip()
    short = " ".join(q.split())[:40]
    if "昆明" in q and any(k in q for k in ("旅游", "规划", "行程", "三天", "3天")):
        body = _KUNMING_PLAN
    elif any(k in q.lower() for k in ("代码", "python", "排序", "编程", "函数", "js", "javascript")):
        body = f"""## 关于「{short}」的回答

### 一、核心思路
先明确输入与输出，再把问题拆分为若干可验证的小步骤，逐步实现并测试边界情况。

### 二、示例代码
{_CODE_SAMPLE}

### 三、要点说明
1. **正确性**：先处理递归终止条件，再处理划分逻辑。
2. **可读性**：变量命名清晰，函数职责单一。
3. **复杂度**：平均时间复杂度为 O(n log n)，最坏情况为 O(n²)。

### 四、小结
| 维度 | 说明 |
| --- | --- |
| 适用场景 | 通用排序、教学演示 |
| 优化方向 | 随机选基准、三数取中避免最坏情况 |"""
    else:
        body = f"""## 关于「{short}」的回答

### 一、核心观点
这个问题可以从**目标定义、关键要点、落地实践**三个层面来理解。先明确真正要解决的问题，再围绕要点逐项推进，往往能得到更稳妥的结果。

### 二、关键要点
1. **明确目标**：把模糊的需求转化为可衡量、可验证的具体目标。
2. **拆解问题**：将复杂问题拆分为相互独立、便于验证的小步骤。
3. **持续验证**：每完成一步就及时检查结果，发现问题尽早调整。

### 三、实践建议
- 先做最小可行方案，快速得到反馈后再迭代完善。
- 重要决策保留依据与记录，方便复盘和追溯。
- 关注边界情况与异常场景，提前准备降级或兜底方案。

### 四、快速对照
| 阶段 | 建议做法 | 预期效果 |
| --- | --- | --- |
| 准备 | 收集信息、明确目标 | 方向清晰不跑偏 |
| 执行 | 小步推进、及时验证 | 降低返工成本 |
| 复盘 | 总结问题与改进点 | 持续提升质量 |"""
    if search_results:
        links = "\n".join(
            f"- [{idx}] [{r.get('title', '来源')}]({r.get('url', '')})"
            for idx, r in enumerate(search_results, start=1)
        )
        body += f"\n\n### 参考来源\n{links}"
        body += "\n\n以上回答已结合联网搜索到的资料整理，你可以点击来源链接查看原文。"
    if thinking:
        body += "\n\n> 以上内容经过深度思考后整理输出。"
    body += (
        "\n\n---\n\n> **演示模式提示**：当前后端未配置模型 API Key，"
        "本回答由内置演示引擎实时流式生成。点击左下角「更换 API Key」填入真实 Key 后，"
        "即可由 DeepSeek 模型生成回答。"
    )
    return body


async def _demo_stream(
    prompt: str, thinking: bool, search_results: Optional[list]
) -> AsyncIterator[tuple[str, str]]:
    if thinking:
        reasoning = _demo_reasoning(prompt, search_results)
        for i in range(0, len(reasoning), 5):
            yield ("reasoning", reasoning[i : i + 5])
            await asyncio.sleep(0.012)

    content = _demo_content(prompt, thinking, search_results)
    for i in range(0, len(content), 4):
        yield ("content", content[i : i + 4])
        await asyncio.sleep(0.014)


def _extract_error(body: bytes) -> str:
    try:
        data = json.loads(body.decode("utf-8", errors="ignore"))
        err = data.get("error")
        if isinstance(err, dict):
            return err.get("message") or str(err)
        if isinstance(err, str):
            return err
        return data.get("message") or data.get("detail") or str(data)[:200]
    except Exception:  # noqa: BLE001
        return body.decode("utf-8", errors="ignore")[:200]


async def stream_llm(
    messages: list[dict],
    *,
    model: str,
    thinking: bool,
    api_key: Optional[str] = None,
    search_results: Optional[list] = None,
) -> AsyncIterator[tuple[str, str]]:
    """统一流式接口：没有 API Key 时走演示引擎，有 Key 时调用 OpenAI 兼容接口。

    产出 ("reasoning", delta) 或 ("content", delta)。
    """
    key = resolve_api_key(api_key)
    prompt = messages[-1]["content"] if messages else ""

    if not key:
        async for item in _demo_stream(prompt, thinking, search_results):
            yield item
        return

    actual_model = resolve_model(model, thinking)
    url = f"{settings.llm_base_url}/chat/completions"
    headers = {
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": actual_model,
        "messages": messages,
        "stream": True,
    }

    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(connect=15, read=180, write=30, pool=15)
        ) as client:
            async with client.stream("POST", url, headers=headers, json=payload) as resp:
                if resp.status_code != 200:
                    body = await resp.aread()
                    detail = _extract_error(body)
                    if resp.status_code == 401:
                        raise LLMError(
                            "API Key 无效或已过期，请点击左下角「更换 API Key」重新设置。"
                        )
                    raise LLMError(f"模型服务返回错误（{resp.status_code}）：{detail[:200]}")

                async for line in resp.aiter_lines():
                    if not line:
                        continue
                    line = line.strip()
                    if not line.startswith("data:"):
                        continue
                    raw = line[5:].strip()
                    if raw == "[DONE]":
                        break
                    try:
                        chunk = json.loads(raw)
                    except json.JSONDecodeError:
                        continue
                    if isinstance(chunk, dict) and chunk.get("error"):
                        err = chunk["error"]
                        raise LLMError(
                            err.get("message", str(err)) if isinstance(err, dict) else str(err)
                        )
                    choices = chunk.get("choices") or []
                    if not choices:
                        continue
                    delta = choices[0].get("delta") or {}
                    reasoning = delta.get("reasoning_content") or delta.get("reasoning")
                    if reasoning:
                        yield ("reasoning", reasoning)
                    content = delta.get("content")
                    if content:
                        yield ("content", content)
    except LLMError:
        raise
    except httpx.TimeoutException as exc:
        raise LLMError("模型服务响应超时，请稍后重试。") from exc
    except httpx.RequestError as exc:
        raise LLMError(
            f"无法连接模型服务（{type(exc).__name__}），请检查网络或 LLM_BASE_URL 配置。"
        ) from exc
