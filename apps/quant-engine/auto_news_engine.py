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
    "Referer": "https://www.bseindia.com/",
}

BSE_FEEDS = {
    "BSE_ANNOUNCEMENTS": "https://www.bseindia.com/data/xml/announcements.aspx",
    "BSE_INSIDER_TRADING": "https://www.bseindia.com/data/xml/InsiderTradingFeed.aspx",
    "BSE_FINANCIAL_RESULTS": "https://www.bseindia.com/data/xml/FinancialResultsFeed.aspx",
}

NSE_FEEDS = {
    "NSE_ANNOUNCEMENTS": "https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml",
}

GOOGLE_NEWS_INDIA_RSS = (
    "https://news.google.com/rss/search?"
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
            headers["Referer"] = "https://www.nseindia.com/"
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
    url = "https://api.marketaux.com/v1/news/all"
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
    url = "https://newsdata.io/api/1/latest"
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
    url = "https://gnews.io/api/v4/search"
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
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end != -1 and end > start:
            try:
                parsed = json.loads(cleaned[start : end + 1])
                return parsed if isinstance(parsed, dict) else {}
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
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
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


def _build_providers() -> list[tuple[str, str, str, str, str]]:
    providers: list[tuple[str, str, str, str, str]] = []

    gemini_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if gemini_key:
        providers.append(("Gemini-3.8-Flash", "gemini", "", gemini_key, "gemini-3.8-flash"))
        providers.append(("Gemini-3.5-Flash-Lite", "gemini", "", gemini_key, "gemini-3.5-flash-lite"))

    groq_key = (os.getenv("GROQ_API_KEY") or "").strip()
    groq_url = "https://api.groq.com/openai/v1/chat/completions"
    if groq_key:
        providers.append(("Groq-Qwen3.6-27B", "openai", groq_url, groq_key, "qwen/qwen3.6-27b"))
        providers.append(("Groq-OSS-120B", "openai", groq_url, groq_key, "openai/gpt-oss-120b"))
        providers.append(("Groq-OSS-20B", "openai", groq_url, groq_key, "openai/gpt-oss-20b"))

    openrouter_key = (os.getenv("OPENROUTER_API_KEY") or "").strip()
    if openrouter_key:
        providers.append((
            "OpenRouter-Auto",
            "openai",
            "https://openrouter.ai/api/v1/chat/completions",
            openrouter_key,
            os.getenv("OPENROUTER_MODEL", "google/gemini-3.8-flash"),
        ))

    return providers
async def _fetch_learned_precedents() -> str:
    """Loads self-learning post-trade debrief lessons from Supabase cio_learned_rules."""
    sb_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    sb_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not sb_url or not sb_key:
        return ""
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                f"{sb_url}/rest/v1/cio_learned_rules",
                params={"select": "symbol,horizon_used,extracted_rule", "order": "created_at.desc", "limit": "12"},
                headers={"apikey": sb_key, "Authorization": f"Bearer {sb_key}"},
            )
            if resp.status_code == 200:
                rows = resp.json() or []
                if rows:
                    bullets = "\n".join(
                        f"- [{r.get('symbol')} | {r.get('horizon_used', '1Y')}]: {r.get('extracted_rule')}"
                        for r in rows
                        if r.get("extracted_rule")
                    )
                    return f"\n\nSELF-LEARNING PRECEDENT BOOK (Apply these past post-trade audit lessons strictly):\n{bullets}\n"
    except Exception:
        pass
    return ""
    
async def _fetch_live_core_rules() -> str:
    """Loads active human-approved rules from Supabase core_trading_rules."""
    sb_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    sb_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not sb_url or not sb_key:
        return ""
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                f"{sb_url}/rest/v1/core_trading_rules",
                params={
                    "select": "rule_code,category,rule_title,rule_statement,numeric_threshold,version",
                    "is_active": "eq.true",
                    "order": "category.asc,rule_code.asc",
                },
                headers={"apikey": sb_key, "Authorization": f"Bearer {sb_key}"},
            )
            if resp.status_code == 200:
                rows = resp.json() or []
                if rows:
                    lines = "\n".join(
                        f"- [{r.get('rule_code')} v{r.get('version', 1)} | {r.get('category')}]: {r.get('rule_statement')}"
                        for r in rows
                        if r.get("rule_statement")
                    )
                    return f"\n\nLIVE HUMAN-APPROVED CORE RULEBOOK (Enforce these exact thresholds & rules strictly):\n{lines}\n"
    except Exception:
        pass
    return ""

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
    live_core_rules = await _fetch_live_core_rules()

    system_prompt = (
        "You are Stage-1 Police & Defense Lawyer (Quantitative & Forensic Triage) for Cha-AI PMS Tech (Indian NSE/BSE Direct Equity Desk). "
        "STRICT MANDATE: Direct Indian equities ONLY (no F&O). Evaluate catalysts across Multi-Horizons (1M, 3M, 6M, 9M, 1Y).\n"
        "CALIBRATED RULEBOOK v2.0 GUARDRAILS:\n"
        "1. ROCE >= 20%, Debt/Equity <= 0.5, 0% Promoter Pledge, CFO/PAT >= 0.70.\n"
        "2. OTHER INCOME THRESHOLD: Flag only if Other Income > 20% of PBT (15-20% on zero-debt cash-rich firms is benign treasury yield).\n"
        "3. 200-DMA PULLBACK BUFFER: If ROCE >= 25% and CFO/PAT >= 0.70 and CMP is within 5% below 200-DMA, classify as PULLBACK_ACCUMULATION (do NOT reject).\n"
        "4. CAPEX / WC EXCEPTION: Allow CFO/PAT < 0.70 if ROCE >= 20% and working capital is tied to verified order-book/capex expansion.\n"
        "5. Separate OBSERVED FACTS (hard numbers) from ASSUMPTIONS (future growth claims).\n\n"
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
        '      "recommended_horizon": "1M | 3M | 6M | 9M | 1Y",\n'
        '      "headline": "Exact verified catalyst headline",\n'
        '      "source": "BSE_ANNOUNCEMENTS / NSE_ANNOUNCEMENTS / etc",\n'
        '      "cmp": 0.0,\n'
        '      "dma_200": 0.0,\n'
        '      "forensic_status": "PASS | PULLBACK_ACCUMULATION | EXCEPTION_CAPEX_WC | FAIL",\n'
        '      "observed_facts": ["Verified metric 1", "Verified metric 2"],\n'
        '      "assumptions_to_verify": ["Unproven growth/margin assumption 1"],\n'
        '      "forensic_notes": "ROCE, D/E, Pledge, CFO/PAT, Other Income/PBT & business context",\n'
        '      "estimated_upside_pct": 32.0\n'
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
                "verdict": "READY_WITH_CONDITIONS",
                "recommended_horizon": c.get("recommended_horizon", "1Y"),
                "conviction_score": 82,
                "cmp": c.get("cmp", 0.0),
                "buy_zone": f"₹{c.get('cmp', 0.0)}",
                "hard_stop_loss": f"₹{round(float(c.get('dma_200') or float(c.get('cmp') or 0) * 0.90), 2)}",
                "target_1y": f"₹{round(float(c.get('cmp') or 0) * 1.32, 2)}",
                "expected_upside_pct": c.get("estimated_upside_pct", 32.0),
                "risk_reward": "1 : 2.8",
                "forensic_badge": f"{c.get('recommended_horizon', '1Y')} | {c.get('forensic_status', 'PASS')}",
                "observed_facts": c.get("observed_facts", []),
                "assumptions_to_verify": c.get("assumptions_to_verify", []),
                "catalyst_thesis": f"[{c.get('recommended_horizon', '1Y')} HORIZON] {c.get('headline', '')} — {c.get('forensic_notes', '')}",
                "invalidation_trigger": "Close below structural DMA or forensic ratio breach",
            }
            for c in candidates
            if c.get("forensic_status") in ("PASS", "PULLBACK_ACCUMULATION", "EXCEPTION_CAPEX_WC")
        ]
        return {
            "cio_regime_note": "Running on Stage-1 Forensic Screening (Add GROQ_API_KEY or GEMINI_API_KEY in Vercel).",
            "approved_setups": fallback_setups,
        }

    learned_precedents = await _fetch_learned_precedents()
    live_core_rules = await _fetch_live_core_rules()

    system_prompt = (
        "You are Chief Investment Officer & Final Judge (Stage-2) for Cha-AI PMS Tech (Indian NSE/BSE Direct Equity Desk). "
        "You weigh Police charges and Stage-1 Lawyer context under Calibrated Rulebook v2.0.\n\n"
        "STRICT PORTFOLIO MANDATE:\n"
        "1. Direct Indian NSE/BSE equities ONLY (zero F&O). Enforce max 10% corpus weight cap per stock.\n"
        "2. Assign the natural Catalyst Holding Horizon (`1M`, `3M`, `6M`, `9M`, or `1Y`) and realistic target return for that horizon:\n"
        "   - 1M (Tactical Breakout / Order Spike): +10% to +15% target, tight SL (4-6% risk, below 20/50-DMA)\n"
        "   - 3M (Quarterly Earnings Cycle): +16% to +22% target, SL below 50-DMA (6-8% risk)\n"
        "   - 6M (2-Quarter Capex / Order Execution): +22% to +28% target, SL 8-10% risk\n"
        "   - 9M (Pre-Annual Re-rating): +28% to +32% target, SL below 200-DMA (10-12% risk)\n"
        "   - 1Y (Core Compounder): +32% to +48% target, SL below 200-DMA (10-13% risk)\n"
        "3. Reject any candidate with promoter pledging > 0%, D/E > 0.5, Other Income > 20% of PBT without treasury justification, or weak cash conversion (CFO/PAT < 0.70 without capex proof).\n"
        "4. Approve ONLY setups with Thesis Readiness = READY or READY_WITH_CONDITIONS (minimum R:R 1:2.2 for 1M-3M, 1:2.8 for 6M-1Y).\n"
        "5. Include explicit `observed_facts`, `assumptions_to_verify`, `blocking_gaps`, and `invalidation_trigger`.\n"
        f"{learned_precedents}\n"
        "Output ONLY valid raw JSON (no markdown fences):\n"
        "{\n"
        '  "cio_regime_note": "Sharp 1-2 sentence portfolio stance",\n'
        '  "approved_setups": [\n'
        "    {\n"
        '      "symbol": "NSE_SYMBOL",\n'
        '      "company_name": "Full Name",\n'
        '      "verdict": "STRONG BUY | READY_WITH_CONDITIONS",\n'
        '      "recommended_horizon": "1M | 3M | 6M | 9M | 1Y",\n'
        '      "conviction_score": 90,\n'
        '      "cmp": 1450.0,\n'
        '      "buy_zone": "₹1,420 - ₹1,465",\n'
        '      "hard_stop_loss": "₹1,275",\n'
        '      "target_1y": "₹1,950",\n'
        '      "expected_upside_pct": 34.5,\n'
        '      "risk_reward": "1 : 3.0",\n'
        '      "forensic_badge": "1Y | ROCE 26% | CFO/PAT 1.05 | 0% Pledge",\n'
        '      "observed_facts": ["Verified number 1", "Verified number 2"],\n'
        '      "assumptions_to_verify": ["Key assumption to watch"],\n'
        '      "blocking_gaps": ["NONE or minor condition"],\n'
        '      "catalyst_thesis": "[1Y HORIZON] Concise 2-line institutional thesis with facts vs assumptions",\n'
        '      "invalidation_trigger": "Exact price or quarterly fundamental invalidation trigger"\n'
        "    }\n"
        "  ],\n"
        '  "rejected_tickers": [\n'
        '    {"symbol": "TICKER", "reason": "Why Judge rejected it"}\n'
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
                    parsed.setdefault("cio_regime_note", f"Stage-2 Judge {prov_name} ({model}) Rulebook v2.0 Review Complete.")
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
                    other_inc = float(res.get("other_income") or 0)
                    pbt = float(res.get("pbt") or 1.0)
                    live_fundamentals[sym] = {
                        "cmp": res.get("current_price"),
                        "dma_50": res.get("dma_50"),
                        "dma_200": res.get("dma_200"),
                        "roce": res.get("roce"),
                        "cfo_pat": round(cfo / pat, 2) if pat > 0 else 0,
                        "other_inc_pct_pbt": round((other_inc / pbt) * 100.0, 1) if pbt > 0 else 0,
                        "de_ratio": res.get("debt_to_equity"),
                        "pledge_pct": res.get("promoter_pledge_pct"),
                        "pe": res.get("pe"),
                        "peg": res.get("peg"),
                    }
        except Exception:
            pass

    stage1 = await run_stage1_gemini_forensic(feed_bundle["items"], live_fundamentals)
    stage2 = await run_stage2_grok_cio(stage1)

    return {
        "status": "OK",
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "pipeline": {
            "stage_1_police_lawyer": "Calibrated Rulebook v2.0 + Gemini/Groq Triage",
            "stage_2_judge": "Rulebook v2.0 Multi-Horizon Judge + Self-Learning Precedents",
            "mandate": "NSE/BSE Direct Equity | Multi-Horizon (1M/3M/6M/9M/1Y) | 10% Corpus Cap",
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
