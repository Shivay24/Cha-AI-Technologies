import os
import re
import json
import asyncio
import hashlib
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional

import httpx

WATCHLIST_TICKERS = [
    "HSCL", "FINEORG", "FORCEMOT", "LUPIN", "BLSIN", "KEI", "POLYCAB",
    "SUPREMEIND", "ASTRAL", "CAMS", "CDSL", "DEEPAKNTR", "KPITTECH",
    "AFFLE", "KAYNES", "TATATECH", "SOLARINDS", "PIIND", "ALKYLAMINE",
    "CLEAN", "ASTERDM"
]

EXCHANGE_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "application/xml, text/xml, application/rss+xml, */*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://" + "www.bseindia.com/",
}

BSE_FEEDS = {
    "BSE_ANNOUNCEMENTS": "https://" + "www.bseindia.com/data/xml/announcements.aspx",
    "BSE_INSIDER_TRADING": "https://" + "www.bseindia.com/data/xml/InsiderTradingFeed.aspx",
    "BSE_FINANCIAL_RESULTS": "https://" + "www.bseindia.com/data/xml/FinancialResultsFeed.aspx",
}

NSE_FEEDS = {
    "NSE_ANNOUNCEMENTS": "https://" + "nsearchives.nseindia.com/content/RSS/Online_announcements.xml",
}

GOOGLE_NEWS_INDIA_RSS = (
    "https://" + "news.google.com/rss/search?"
    "q=(NSE+OR+BSE+OR+earnings+OR+order+win+OR+capex+OR+SEBI)+when:1d&hl=en-IN&gl=IN&ceid=IN:en"
)


def _sanitize_url(raw_url: str) -> str:
    u = (raw_url or "").strip()
    md_match = re.search(r"\((https?://[^)\s]+)\)", u)
    if md_match:
        return md_match.group(1)
    plain_match = re.search(r"(https?://[^\s\]\)]+)", u)
    if plain_match:
        return plain_match.group(1)
    return u


def _clean_text(raw: Optional[str]) -> str:
    if not raw:
        return ""
    text = re.sub(r"<[^>]+>", " ", raw)
    return re.sub(r"\s+", " ", text).strip()


def _make_id(source: str, title: str) -> str:
    return hashlib.sha256(f"{source}:{title.lower().strip()}".encode()).hexdigest()[:16]


def _parse_xml_items(xml_text: str, source_tag: str, limit: int = 25) -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    if not xml_text or "<" not in xml_text:
        return items
    try:
        root = ET.fromstring(xml_text)
        nodes = root.findall(".//item") or root.findall(".//entry") or root.findall(".//Table")
        for node in nodes[:limit]:
            title = _clean_text(
                node.findtext("title")
                or node.findtext("NEWSSUB")
                or node.findtext("HEADLINE")
                or ""
            )
            desc = _clean_text(
                node.findtext("description")
                or node.findtext("summary")
                or node.findtext("MORE")
                or ""
            )
            link = _clean_text(
                node.findtext("link")
                or node.findtext("ATTACHMENTNAME")
                or ""
            )
            pub_date = _clean_text(
                node.findtext("pubDate")
                or node.findtext("NEWS_DT")
                or node.findtext("updated")
                or datetime.now(timezone.utc).isoformat()
            )
            if not title:
                continue
            items.append({
                "id": _make_id(source_tag, title),
                "source": source_tag,
                "title": title[:260],
                "summary": desc[:400],
                "url": link,
                "published_at": pub_date,
            })
    except ET.ParseError:
        pass
    return items


async def _fetch_xml_feed(client: httpx.AsyncClient, source: str, url: str) -> List[Dict[str, Any]]:
    try:
        clean_u = _sanitize_url(url)
        headers = dict(EXCHANGE_HEADERS)
        if "nseindia.com" in clean_u:
            headers["Referer"] = "https://" + "www.nseindia.com/"
        resp = await client.get(clean_u, headers=headers, timeout=12.0, follow_redirects=True)
        if resp.status_code == 200:
            return _parse_xml_items(resp.text, source, limit=25)
    except Exception:
        pass
    return []


async def _fetch_marketaux(client: httpx.AsyncClient) -> List[Dict[str, Any]]:
    api_key = os.getenv("MARKETAUX_API_KEY", "").strip()
    if not api_key:
        return []
    url = "https://" + "api.marketaux.com/v1/news/all"
    params = {
        "api_token": api_key,
        "countries": "in",
        "filter_entities": "true",
        "language": "en",
        "limit": 20,
    }
    try:
        resp = await client.get(url, params=params, timeout=12.0)
        if resp.status_code == 200:
            data = resp.json().get("data", [])
            out = []
            for row in data:
                title = _clean_text(row.get("title"))
                if not title:
                    continue
                symbols = [e.get("symbol") for e in row.get("entities", []) if e.get("symbol")]
                out.append({
                    "id": _make_id("MARKETAUX", title),
                    "source": "MARKETAUX",
                    "title": title[:260],
                    "summary": _clean_text(row.get("description") or row.get("snippet"))[:400],
                    "symbols": symbols,
                    "url": row.get("url", ""),
                    "published_at": row.get("published_at", ""),
                })
            return out
    except Exception:
        pass
    return []


async def _fetch_newsdata(client: httpx.AsyncClient) -> List[Dict[str, Any]]:
    api_key = os.getenv("NEWSDATA_API_KEY", "").strip()
    if not api_key:
        return []
    url = "https://" + "newsdata.io/api/1/latest"
    params = {
        "apikey": api_key,
        "country": "in",
        "category": "business",
        "language": "en",
        "q": "NSE OR BSE OR quarterly results OR order win OR capex",
    }
    try:
        resp = await client.get(url, params=params, timeout=12.0)
        if resp.status_code == 200:
            results = resp.json().get("results", [])
            out = []
            for row in results[:20]:
                title = _clean_text(row.get("title"))
                if not title:
                    continue
                out.append({
                    "id": _make_id("NEWSDATA", title),
                    "source": "NEWSDATA",
                    "title": title[:260],
                    "summary": _clean_text(row.get("description"))[:400],
                    "url": row.get("link", ""),
                    "published_at": row.get("pubDate", ""),
                })
            return out
    except Exception:
        pass
    return []


async def _fetch_gnews(client: httpx.AsyncClient) -> List[Dict[str, Any]]:
    api_key = os.getenv("GNEWS_API_KEY", "").strip()
    if not api_key:
        return []
    url = "https://" + "gnews.io/api/v4/search"
    params = {
        "token": api_key,
        "q": "NSE OR BSE stocks earnings",
        "country": "in",
        "lang": "en",
        "max": 15,
    }
    try:
        resp = await client.get(url, params=params, timeout=12.0)
        if resp.status_code == 200:
            articles = resp.json().get("articles", [])
            out = []
            for row in articles:
                title = _clean_text(row.get("title"))
                if not title:
                    continue
                out.append({
                    "id": _make_id("GNEWS", title),
                    "source": "GNEWS",
                    "title": title[:260],
                    "summary": _clean_text(row.get("description"))[:400],
                    "url": row.get("url", ""),
                    "published_at": row.get("publishedAt", ""),
                })
            return out
    except Exception:
        pass
    return []


async def collect_all_feeds() -> Dict[str, Any]:
    async with httpx.AsyncClient() as client:
        tasks = [
            _fetch_xml_feed(client, "BSE_ANNOUNCEMENTS", BSE_FEEDS["BSE_ANNOUNCEMENTS"]),
            _fetch_xml_feed(client, "BSE_INSIDER_TRADING", BSE_FEEDS["BSE_INSIDER_TRADING"]),
            _fetch_xml_feed(client, "BSE_FINANCIAL_RESULTS", BSE_FEEDS["BSE_FINANCIAL_RESULTS"]),
            _fetch_xml_feed(client, "NSE_ANNOUNCEMENTS", NSE_FEEDS["NSE_ANNOUNCEMENTS"]),
            _fetch_xml_feed(client, "GOOGLE_NEWS_IN", GOOGLE_NEWS_INDIA_RSS),
            _fetch_marketaux(client),
            _fetch_newsdata(client),
            _fetch_gnews(client),
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)

    source_counts: Dict[str, int] = {
        "BSE_ANNOUNCEMENTS": 0,
        "BSE_INSIDER_TRADING": 0,
        "BSE_FINANCIAL_RESULTS": 0,
        "NSE_ANNOUNCEMENTS": 0,
        "GOOGLE_NEWS_IN": 0,
        "MARKETAUX": 0,
        "NEWSDATA": 0,
        "GNEWS": 0,
    }
    seen_titles = set()
    merged: List[Dict[str, Any]] = []

    for batch in results:
        if not isinstance(batch, list):
            continue
        for item in batch:
            src = item.get("source", "UNKNOWN")
            source_counts[src] = source_counts.get(src, 0) + 1
            norm_key = re.sub(r"[^a-z0-9]", "", item["title"].lower())[:65]
            if norm_key and norm_key not in seen_titles:
                seen_titles.add(norm_key)
                merged.append(item)

    return {
        "total_raw": sum(source_counts.values()),
        "deduplicated_count": len(merged),
        "source_breakdown": source_counts,
        "items": merged[:90],
    }


def _extract_json_block(raw_text: str) -> Dict[str, Any]:
    cleaned = (raw_text or "").strip()
    cleaned = re.sub(r"<think>.*?</think>", "", cleaned, flags=re.DOTALL).strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                pass
    return {}


async def _call_openai_compat(
    client: httpx.AsyncClient,
    url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    user_content: str,
    temperature: float = 0.15,
    timeout: float = 28.0,
) -> Dict[str, Any]:
    clean_url = _sanitize_url(url)
    resp = await client.post(
        clean_url,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": model,
            "temperature": temperature,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
            ],
        },
        timeout=timeout,
    )
    if resp.status_code != 200:
        raise RuntimeError(f"{model} HTTP {resp.status_code}: {resp.text[:180]}")
    raw_text = (
        resp.json()
        .get("choices", [{}])[0]
        .get("message", {})
        .get("content", "{}")
    )
    parsed = _extract_json_block(raw_text)
    if not parsed:
        raise RuntimeError(f"{model}: Unparseable JSON output")
    return parsed


async def _call_gemini_direct(
    client: httpx.AsyncClient,
    api_key: str,
    model: str,
    system_prompt: str,
    user_content: str,
    temperature: float = 0.15,
    timeout: float = 30.0,
) -> Dict[str, Any]:
    base_url = _sanitize_url("https://" + "[generativelanguage.googleapis.com/v1beta/models](https://generativelanguage.googleapis.com/v1beta/models)")
    url = f"{base_url}/{model}:generateContent?key={api_key}"
    resp = await client.post(
        url,
        headers={"Content-Type": "application/json"},
        json={
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_content}]}],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json",
            },
        },
        timeout=timeout,
    )
    if resp.status_code != 200:
        raise RuntimeError(f"{model} HTTP {resp.status_code}: {resp.text[:180]}")
    parts = (
        resp.json()
        .get("candidates", [{}])[0]
        .get("content", {})
        .get("parts", [])
    )
    raw_text = "".join(p.get("text", "") for p in parts)
    parsed = _extract_json_block(raw_text)
    if not parsed:
        raise RuntimeError(f"{model}: Empty Gemini JSON")
    return parsed


def _build_providers() -> List[tuple]:
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    openrouter_key = os.getenv("OPENROUTER_API_KEY", "").strip()

    groq_endpoint = "https://" + "[api.groq.com/openai/v1/chat/completions](https://api.groq.com/openai/v1/chat/completions)"
    openrouter_endpoint = "https://" + "openrouter.ai/api/v1/chat/completions"

    providers = []
    if groq_key:
        providers.append(("Groq-Scout", "openai", groq_endpoint, groq_key, "meta-llama/llama-4-scout-17b-16e-instruct"))
        providers.append(("Groq-8B", "openai", groq_endpoint, groq_key, "llama-3.1-8b-instant"))
    if gemini_key:
        providers.append(("Gemini-Flash", "gemini", "", gemini_key, "gemini-2.5-flash"))
        providers.append(("Gemini-2.0", "gemini", "", gemini_key, "gemini-2.0-flash"))
    if openrouter_key:
        providers.append(("OpenRouter-Free", "openai", openrouter_endpoint, openrouter_key, "openrouter/free"))
    return providers


async def run_stage1_gemini_forensic(
    feed_items: List[Dict[str, Any]],
    live_fundamentals: Dict[str, Any],
) -> Dict[str, Any]:
    providers = _build_providers()
    if not providers:
        return {
            "error": "GROQ_API_KEY and GEMINI_API_KEY missing in Vercel.",
            "market_pulse_summary": f"Fetched {len(feed_items)} live headlines. Add GROQ_API_KEY or GEMINI_API_KEY in Vercel.",
            "candidates": [],
        }

    system_prompt = (
        "You are Stage-1 Quantitative & Forensic Analyst for Cha-AI PMS Tech (Indian NSE/BSE Direct Equity Desk). "
        "STRICT MANDATE: Direct Indian equities ONLY (no F&O), 1-Year holding horizon, >30% return potential. "
        "FORENSIC GUARDRAILS: ROCE >= 20%, Debt/Equity <= 0.5, 0% Promoter Pledge, CFO/PAT >= 0.70. "
        "PRACTICAL EXCEPTION RULE: Do NOT auto-reject high-ROCE growth compounders if CFO/PAT or CFO/EBITDA is "
        "temporarily below 0.70 strictly due to documented brownfield/greenfield Capex or order-book working capital scaling. "
        "Flag the exact reason clearly.\n\n"
        "Output ONLY valid raw JSON (no markdown fences) matching this exact schema:\n"
        "{\n"
        '  "market_pulse_summary": "2-sentence crisp Indian market & filing pulse",\n'
        '  "filtered_noise_count": 0,\n'
        '  "candidates": [\n'
        "    {\n"
        '      "symbol": "NSE_SYMBOL",\n'
        '      "company_name": "Full Company Name",\n'
        '      "is_watchlist": true,\n'
        '      "catalyst_type": "Earnings / Order Win / Capex / Insider Buy / Policy",\n'
        '      "headline": "Exact verified catalyst headline",\n'
        '      "source": "BSE_ANNOUNCEMENTS / NSE_ANNOUNCEMENTS / etc",\n'
        '      "cmp": 0.0,\n'
        '      "dma_200": 0.0,\n'
        '      "forensic_status": "PASS | EXCEPTION_CAPEX_WC | FAIL",\n'
        '      "forensic_notes": "ROCE, D/E, Pledge, CFO/PAT check & practical business context",\n'
        '      "estimated_1y_upside_pct": 35.0\n'
        "    }\n"
        "  ]\n"
        "}"
    )

    compact_feeds = [
        {
            "src": item.get("source", ""),
            "title": item.get("title", "")[:140],
            **({"syms": item["symbols"]} if item.get("symbols") else {}),
        }
        for item in feed_items[:22]
    ]

    user_payload_str = json.dumps(
        {
            "watchlist": WATCHLIST_TICKERS,
            "fundamentals": live_fundamentals,
            "headlines": compact_feeds,
        },
        separators=(",", ":"),
    )

    errors: List[str] = []
    async with httpx.AsyncClient() as client:
        for prov_name, kind, endpoint, key, model in providers:
            try:
                if kind == "gemini":
                    parsed = await _call_gemini_direct(
                        client=client,
                        api_key=key,
                        model=model,
                        system_prompt=system_prompt,
                        user_content=user_payload_str,
                        temperature=0.15,
                        timeout=28.0,
                    )
                else:
                    parsed = await _call_openai_compat(
                        client=client,
                        url=endpoint,
                        api_key=key,
                        model=model,
                        system_prompt=system_prompt,
                        user_content=user_payload_str,
                        temperature=0.15,
                        timeout=26.0,
                    )
                if isinstance(parsed, dict) and ("candidates" in parsed or "market_pulse_summary" in parsed):
                    parsed.setdefault("candidates", [])
                    if parsed.get("market_pulse_summary"):
                        parsed["market_pulse_summary"] = f"[{prov_name}] {parsed['market_pulse_summary']}"
                    return parsed
                errors.append(f"{prov_name}/{model}: Missing keys")
            except Exception as ex:
                errors.append(f"{prov_name}/{model}: {str(ex)[:110]}")
                continue

    err_summary = " | ".join(errors)
    return {
        "error": err_summary,
        "market_pulse_summary": f"Stage-1 Retry Exhausted ({err_summary}). Raw news still fetched below.",
        "candidates": [],
    }


async def run_stage2_grok_cio(stage1_dossier: Dict[str, Any]) -> Dict[str, Any]:
    candidates = stage1_dossier.get("candidates", [])
    if not candidates:
        return {
            "cio_regime_note": "No high-conviction NSE/BSE forensic catalysts passed Stage-1 screening.",
            "approved_setups": [],
        }

    providers = _build_providers()
    if not providers:
        fallback_setups = [
            {
                "symbol": c["symbol"],
                "company_name": c.get("company_name", c["symbol"]),
                "verdict": "ACCUMULATE (STAGE-1)",
                "conviction_score": 82,
                "cmp": c.get("cmp", 0.0),
                "buy_zone": f"₹{c.get('cmp', 0.0)}",
                "hard_stop_loss": f"₹{round(float(c.get('dma_200') or float(c.get('cmp') or 0) * 0.90), 2)}",
                "target_1y": f"₹{round(float(c.get('cmp') or 0) * 1.35, 2)}",
                "expected_upside_pct": c.get("estimated_1y_upside_pct", 35.0),
                "risk_reward": "1 : 3.0",
                "forensic_badge": c.get("forensic_status", "PASS"),
                "catalyst_thesis": f"{c.get('headline', '')} — {c.get('forensic_notes', '')}",
                "invalidation_trigger": "Close below 200-DMA or forensic ratio breach",
            }
            for c in candidates
            if c.get("forensic_status") in ("PASS", "EXCEPTION_CAPEX_WC")
        ]
        return {
            "cio_regime_note": "Running on Stage-1 Forensic Screening (Add GROQ_API_KEY or GEMINI_API_KEY in Vercel).",
            "approved_setups": fallback_setups,
        }

    system_prompt = (
        "You are Chief Investment Officer (Stage-2 Checker) for Cha-AI PMS Tech (Indian NSE/BSE Direct Equity Desk). "
        "You audit Stage-1 forensic dossiers.\n\n"
        "STRICT PORTFOLIO MANDATE:\n"
        "1. Direct Indian NSE/BSE equities ONLY (zero F&O).\n"
        "2. 1-Year (12-Month) holding horizon.\n"
        "3. Minimum target return MUST exceed +30% (+32% to +48% realistic fundamental re-rating + EPS growth).\n"
        "4. Reject any candidate with promoter pledging > 0%, D/E > 0.5, or unverified hype.\n"
        "5. Allow Capex/Working-Capital CFO exceptions ONLY when ROCE >= 20% and order-book visibility is concrete.\n"
        "6. For every approved stock, compute exact INR price levels based on its CMP & 200-DMA:\n"
        "   - Buy Rate Zone (e.g., '₹1,420 - ₹1,465')\n"
        "   - Hard Stop-Loss (structural invalidation below 200-DMA / key support, max 10%-14% risk)\n"
        "   - 1-Year Target Price (must be >= +32% above midpoint of Buy Zone)\n"
        "   - Risk-Reward Ratio (minimum 1:2.5)\n\n"
        "Output ONLY valid raw JSON (no markdown fences):\n"
        "{\n"
        '  "cio_regime_note": "Sharp 1-2 sentence portfolio stance",\n'
        '  "approved_setups": [\n'
        "    {\n"
        '      "symbol": "NSE_SYMBOL",\n'
        '      "company_name": "Full Name",\n'
        '      "verdict": "STRONG BUY | ACCUMULATE",\n'
        '      "conviction_score": 92,\n'
        '      "cmp": 1450.0,\n'
        '      "buy_zone": "₹1,420 - ₹1,465",\n'
        '      "hard_stop_loss": "₹1,275",\n'
        '      "target_1y": "₹1,980",\n'
        '      "expected_upside_pct": 37.3,\n'
        '      "risk_reward": "1 : 3.2",\n'
        '      "forensic_badge": "ROCE 26% | D/E 0.08 | 0% Pledge",\n'
        '      "catalyst_thesis": "Concise 2-line institutional thesis explaining the >30% 1Y re-rating path",\n'
        '      "invalidation_trigger": "What breaks the thesis"\n'
        "    }\n"
        "  ],\n"
        '  "rejected_tickers": [\n'
        '    {"symbol": "TICKER", "reason": "Why CIO rejected it"}\n'
        "  ]\n"
        "}"
    )

    errors: List[str] = []
    async with httpx.AsyncClient() as client:
        for prov_name, kind, endpoint, key, model in providers:
            try:
                if kind == "gemini":
                    parsed = await _call_gemini_direct(
                        client=client,
                        api_key=key,
                        model=model,
                        system_prompt=system_prompt,
                        user_content=json.dumps(stage1_dossier),
                        temperature=0.1,
                        timeout=32.0,
                    )
                else:
                    parsed = await _call_openai_compat(
                        client=client,
                        url=endpoint,
                        api_key=key,
                        model=model,
                        system_prompt=system_prompt,
                        user_content=json.dumps(stage1_dossier),
                        temperature=0.1,
                        timeout=32.0,
                    )
                if isinstance(parsed, dict):
                    parsed.setdefault("approved_setups", [])
                    parsed.setdefault("cio_regime_note", f"Stage-2 {prov_name} ({model}) Institutional Review Complete.")
                    return parsed
            except Exception as ex:
                errors.append(f"{prov_name}/{model}: {str(ex)[:110]}")
                continue

    return {
        "error": f"Stage-2 CIO Failed: {' | '.join(errors)}",
        "approved_setups": [],
    }


async def execute_auto_news_pulse(
    fundamentals_fetcher=None,
) -> Dict[str, Any]:
    feed_bundle = await collect_all_feeds()

    live_fundamentals: Dict[str, Any] = {}
    if callable(fundamentals_fetcher):
        try:
            tasks = [fundamentals_fetcher(sym) for sym in WATCHLIST_TICKERS[:12]]
            snap_results = await asyncio.gather(*tasks, return_exceptions=True)
            for sym, res in zip(WATCHLIST_TICKERS[:12], snap_results):
                if isinstance(res, dict) and res.get("current_price"):
                    pat = float(res.get("pat_last_year") or 0)
                    cfo = float(res.get("cfo_last_year") or 0)
                    live_fundamentals[sym] = {
                        "cmp": res.get("current_price"),
                        "dma_200": res.get("dma_200"),
                        "roce": res.get("roce"),
                        "cfo_pat": round(cfo / pat, 2) if pat > 0 else 0,
                        "de_ratio": res.get("debt_to_equity"),
                        "pledge_pct": res.get("promoter_pledge_pct"),
                    }
        except Exception:
            pass

    stage1 = await run_stage1_gemini_forensic(feed_bundle["items"], live_fundamentals)
    stage2 = await run_stage2_grok_cio(stage1)

    return {
        "status": "OK",
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "pipeline": {
            "stage_1_maker": "groq-llama-4-scout -> gemini-2.5-flash -> openrouter",
            "stage_2_checker": "groq-llama-4-scout -> gemini-2.5-flash -> openrouter",
            "mandate": "NSE/BSE Direct Equity | 1-Year Horizon | >30% Target",
        },
        "feed_telemetry": {
            "total_raw_items": feed_bundle["total_raw"],
            "deduplicated_items": feed_bundle["deduplicated_count"],
            "sources": feed_bundle["source_breakdown"],
        },
        "market_pulse_summary": stage1.get("market_pulse_summary", ""),
        "cio_regime_note": stage2.get("cio_regime_note", ""),
        "approved_setups": stage2.get("approved_setups", []),
        "stage1_candidates": stage1.get("candidates", []),
        "rejected_tickers": stage2.get("rejected_tickers", []),
        "raw_headlines": feed_bundle["items"][:30],
        "diagnostics": {
            "stage1_error": stage1.get("error"),
            "stage2_error": stage2.get("error"),
        },
    }
