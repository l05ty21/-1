import re
from typing import Optional

import httpx
from bs4 import BeautifulSoup

from ..config import settings

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
)


def _demo_results(query: str) -> list[dict]:
    """演示模式：给出可直接访问的搜索链接，保证无网络/无 Key 时界面也能展示来源。"""
    q = query.strip()[:80]
    return [
        {
            "title": f"「{q}」相关搜索结果 - 百度搜索",
            "url": f"https://www.baidu.com/s?wd={httpx.QueryParams({'wd': q})['wd']}",
            "snippet": f"在百度搜索「{q}」查看更多网页、资讯与问答内容。",
            "source": "demo",
        },
        {
            "title": f"「{q}」 - 必应搜索",
            "url": f"https://www.bing.com/search?q={httpx.QueryParams({'q': q})['q']}",
            "snippet": f"使用必应检索「{q}」的最新网页信息与相关资料。",
            "source": "demo",
        },
        {
            "title": f"「{q}」 - 知乎搜索",
            "url": f"https://www.zhihu.com/search?type=content&q={httpx.QueryParams({'q': q})['q']}",
            "snippet": f"在知乎查看关于「{q}」的讨论与经验分享。",
            "source": "demo",
        },
    ]


async def _tavily_search(query: str) -> list[dict]:
    payload = {
        "api_key": settings.tavily_api_key,
        "query": query,
        "max_results": 5,
        "search_depth": "basic",
    }
    async with httpx.AsyncClient(timeout=12) as client:
        resp = await client.post("https://api.tavily.com/search", json=payload)
        resp.raise_for_status()
        data = resp.json()
    results = []
    for item in data.get("results", [])[:5]:
        results.append(
            {
                "title": item.get("title", ""),
                "url": item.get("url", ""),
                "snippet": (item.get("content") or "")[:240],
                "source": "tavily",
            }
        )
    return results


async def _baidu_search(query: str) -> list[dict]:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.6",
        "Accept": "text/html,application/xhtml+xml",
    }
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(connect=6, read=10, write=6, pool=6),
        follow_redirects=True,
        headers=headers,
    ) as client:
        resp = await client.get("https://www.baidu.com/s", params={"wd": query})
        if resp.status_code != 200:
            return []
        soup = BeautifulSoup(resp.text, "html.parser")

    results: list[dict] = []
    seen: set[str] = set()
    for div in soup.select("div.result, div.c-container"):
        link = div.select_one("h3.t a") or div.select_one("h3 a")
        if not link:
            continue
        url = link.get("href", "").strip()
        title = link.get_text(" ", strip=True)
        if not url.startswith("http") or not title or title in seen:
            continue
        seen.add(title)
        snippet_el = div.select_one(".c-abstract") or div.select_one("[class*='content-right']")
        snippet = snippet_el.get_text(" ", strip=True) if snippet_el else ""
        if not snippet:
            snippet = div.get_text(" ", strip=True).replace(title, "")
        snippet = re.sub(r"\s+", " ", snippet)[:240]
        results.append({"title": title, "url": url, "snippet": snippet, "source": "baidu"})
        if len(results) >= 5:
            break
    return results


async def _so360_search(query: str) -> list[dict]:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.6",
        "Accept": "text/html,application/xhtml+xml",
    }
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(connect=6, read=10, write=6, pool=6),
        follow_redirects=True,
        headers=headers,
    ) as client:
        resp = await client.get("https://www.so.com/s", params={"q": query})
        if resp.status_code != 200:
            return []
        soup = BeautifulSoup(resp.text, "html.parser")

    results: list[dict] = []
    for li in soup.select("li.res-list"):
        link = li.select_one("h3 a")
        if not link:
            continue
        url = link.get("href", "").strip()
        title = link.get_text(" ", strip=True)
        if not url.startswith("http") or not title:
            continue
        snippet_el = li.select_one(".res-desc, .g-desc, p")
        snippet = snippet_el.get_text(" ", strip=True) if snippet_el else ""
        snippet = re.sub(r"\s+", " ", snippet)[:240]
        results.append({"title": title, "url": url, "snippet": snippet, "source": "so360"})
        if len(results) >= 5:
            break
    return results


async def _bing_search(query: str) -> list[dict]:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.6",
        "Accept": "text/html,application/xhtml+xml",
    }
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(connect=6, read=10, write=6, pool=6),
        follow_redirects=True,
        headers=headers,
    ) as client:
        resp = await client.get(
            "https://www.bing.com/search",
            params={"q": query, "setlang": "zh-hans", "cc": "cn"},
        )
        if resp.status_code != 200:
            return []
        soup = BeautifulSoup(resp.text, "html.parser")

    results: list[dict] = []
    for li in soup.select("li.b_algo"):
        link = li.select_one("h2 a")
        if not link:
            continue
        url = link.get("href", "").strip()
        title = link.get_text(" ", strip=True)
        if not url.startswith("http"):
            continue
        snippet_el = li.select_one(".b_caption p") or li.select_one("p")
        snippet = snippet_el.get_text(" ", strip=True) if snippet_el else ""
        snippet = re.sub(r"\s+", " ", snippet)[:240]
        results.append({"title": title, "url": url, "snippet": snippet, "source": "bing"})
        if len(results) >= 5:
            break
    return results


async def _scrape_search(query: str) -> list[dict]:
    """依次尝试百度、360、必应抓取，任一返回即止。"""
    for crawler in (_baidu_search, _so360_search, _bing_search):
        try:
            results = await crawler(query)
            if results:
                return results
        except Exception:  # noqa: BLE001
            continue
    return []


async def web_search(query: str, demo: bool = False) -> list[dict]:
    """联网搜索：Tavily API（若配置）→ 百度/360/必应抓取 → 演示结果 / 空列表。"""
    query = query.strip()
    if not query:
        return []

    if settings.tavily_api_key:
        try:
            results = await _tavily_search(query)
            if results:
                return results
        except Exception:  # noqa: BLE001
            pass

    results = await _scrape_search(query)
    if results:
        return results
    return _demo_results(query) if demo else []
