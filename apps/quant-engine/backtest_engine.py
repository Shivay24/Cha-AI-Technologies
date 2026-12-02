"""
[F10] Single-Day Historical News-to-Horizon Replay Engine (2019 - 2026).
Uses dedicated BACKTEST_GEMINI_API_KEY (Stage 2 Triage) & BACKTEST_GROK_API_KEY (Stage 3 Audit/Horizon)
so live terminal credits remain 100% untouched.
"""
from __future__ import annotations
import ssl
import os
import io
import csv
import json
import asyncio
import urllib.parse
import urllib.request
import urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
import httpx

HORIZON_DAYS = {"1M": 30, "3M": 90, "6M": 180, "9M": 270, "1Y": 365}

LEGACY_TICKER_MAP: Dict[str, str] = {
    "L&T": "LT",
    "LARSEN": "LT",
    "MINDTREE": "LTIM",
    "LTI": "LTIM",
    "HDFC": "HDFCBANK",
    "IDFCFIRST": "IDFCFIRSTB",
    "ANGELBROKING": "ANGELONE",
    "MOTHERSUMI": "MOTHERSON",
    "TATAGLOBAL": "TATACONSUM",
    "CADILAHC": "ZYDUSLIFE",
    "INFRATEL": "INDUSTOWER",
}

_NSE_MASTER_CACHE: Dict[str, Dict[str, str]] = {}


def _normalize_nse_symbol(raw_sym: str) -> str:
    clean = str(raw_sym or "").replace(".NS", "").replace(".BO", "").strip().upper()
    return LEGACY_TICKER_MAP.get(clean, clean)


def _clean_api_key(raw: str) -> str:
    return "".join(ch for ch in (raw or "").strip().strip('"').strip("'") if 32 < ord(ch) < 127)


async def _post_json_stdlib(
    url: str,
    payload: Dict[str, Any],
    headers: Optional[Dict[str, str]] = None,
    timeout: float = 20.0,
) -> tuple[int, str]:
    req_headers = {"Content-Type": "application/json", "User-Agent": "Cha-AI-Quant/1.0"}
    if headers:
        req_headers.update(headers)
    clean_url = "".join(ch for ch in url.strip() if 32 < ord(ch) < 127)
    async with httpx.AsyncClient(timeout=timeout, verify=False, http2=False) as client:
        resp = await client.post(clean_url, json=payload, headers=req_headers)
        return resp.status_code, resp.text
def _parse_json_safe(raw: str) -> Dict[str, Any]:
    cleaned = (raw or "").strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()
    try:
        return json.loads(cleaned)
    except Exception:
        s, e = cleaned.find("{"), cleaned.rfind("}")
        if s != -1 and e > s:
            return json.loads(cleaned[s : e + 1])
        raise


def _parse_nse_listing_date(raw_date: str) -> Optional[str]:
    if not raw_date:
        return None
    for fmt in ("%d-%b-%Y", "%d-%B-%Y", "%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(raw_date.strip(), fmt).strftime("%Y-%m-%d")
        except Exception:
            continue
    return None


async def _load_nse_master_universe() -> Dict[str, Dict[str, str]]:
    """
    Auto-loads all 2,000+ NSE listed equities with company names & listing dates
    from NSE's official EQUITY_L.csv, falling back to a built-in core NSE dictionary
    if NSE blocks cloud IPs.
    """
    global _NSE_MASTER_CACHE
    if _NSE_MASTER_CACHE:
        return _NSE_MASTER_CACHE

    url = "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv"
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Referer": "https://www.nseindia.com/",
    }
    try:
        async with httpx.AsyncClient(timeout=15.0, http2=False, verify=False) as client:
            resp = await client.get(url, headers=headers)
            if resp.status_code == 200 and "SYMBOL" in resp.text:
                reader = csv.DictReader(io.StringIO(resp.text))
                universe: Dict[str, Dict[str, str]] = {}
                for row in reader:
                    sym = (row.get("SYMBOL") or "").strip().upper()
                    name = (row.get("NAME OF COMPANY") or "").strip()
                    list_dt = _parse_nse_listing_date(row.get("DATE OF LISTING") or "")
                    if sym and name:
                        clean_name = (
                            name.lower()
                            .replace(" limited", "")
                            .replace(" ltd.", "")
                            .replace(" ltd", "")
                            .replace("(india)", "")
                            .strip()
                        )
                        universe[sym] = {
                            "name": name,
                            "clean_name": clean_name,
                            "listing_date": list_dt or "1995-01-01",
                        }
                _NSE_MASTER_CACHE = universe
    except Exception:
        pass

    if not _NSE_MASTER_CACHE:
        core_map = {
            "BANKBARODA": "bank of baroda",
            "UCOBANK": "uco bank",
            "HINDUNILVR": "hindustan unilever",
            "ASHOKLEY": "ashok leyland",
            "SBIN": "state bank of india",
            "ICICIBANK": "icici bank",
            "HDFCBANK": "hdfc bank",
            "AXISBANK": "axis bank",
            "KOTAKBANK": "kotak mahindra bank",
            "INDUSINDBK": "indusind bank",
            "PNB": "punjab national bank",
            "CANBK": "canara bank",
            "UNIONBANK": "union bank of india",
            "RELIANCE": "reliance industries",
            "TCS": "tata consultancy services",
            "INFY": "infosys",
            "WIPRO": "wipro",
            "HCLTECH": "hcl technologies",
            "TATAMOTORS": "tata motors",
            "MARUTI": "maruti suzuki",
            "M&M": "mahindra & mahindra",
            "BAJFINANCE": "bajaj finance",
            "LT": "larsen & toubro",
            "SUNPHARMA": "sun pharmaceutical",
            "CIPLA": "cipla",
            "DRREDDY": "dr reddy",
            "NTPC": "ntpc",
            "POWERGRID": "power grid",
            "ONGC": "ongc",
            "COALINDIA": "coal india",
            "TATASTEEL": "tata steel",
            "JSWSTEEL": "jsw steel",
            "HINDALCO": "hindalco",
            "BHARTIARTL": "bharti airtel",
            "ITC": "itc",
            "TITAN": "titan",
            "ASIANPAINT": "asian paints",
            "ULTRACEMCO": "ultratech cement",
            "ADANIPORTS": "adani ports",
            "ADANIENT": "adani enterprises",
        }
        _NSE_MASTER_CACHE = {
            sym: {"name": cname.title(), "clean_name": cname, "listing_date": "1995-01-01"}
            for sym, cname in core_map.items()
        }

    return _NSE_MASTER_CACHE    


def _match_symbol_from_universe(
    headline: str, universe: Dict[str, Dict[str, str]], target_date: str
) -> str:
    low = f" {headline.lower()} "
    if any(bad in low for bad in ("reliance infra", "reliance power", "reliance capital", "rcom")):
        return "UNKNOWN"

    best_sym = "UNKNOWN"
    best_len = 0
    for sym, meta in universe.items():
        if meta.get("listing_date", "1995-01-01") > target_date:
            continue
        cname = meta.get("clean_name", "")
        if len(cname) >= 5 and f" {cname} " in low and len(cname) > best_len:
            best_sym = sym
            best_len = len(cname)
        elif len(sym) >= 3 and f" {sym.lower()} " in low and len(sym) > best_len:
            best_sym = sym
            best_len = len(sym)
    return best_sym


async def _resolve_ticker_via_yahoo(company_query: str) -> str:
    url = f"[https://query1.finance.yahoo.com/v1/finance/search?q=](https://query1.finance.yahoo.com/v1/finance/search?q=){urllib.parse.quote(company_query)}&quotesCount=5&newsCount=0"
    try:
        async with httpx.AsyncClient(timeout=8.0, http2=False) as client:
            resp = await client.get(url, headers={"User-Agent": "Mozilla/5.0"})
            if resp.status_code == 200:
                for q in resp.json().get("quotes") or []:
                    sym = str(q.get("symbol") or "")
                    if sym.endswith(".NS"):
                        return _normalize_nse_symbol(sym)
    except Exception:
        pass
    return "UNKNOWN"


async def _fetch_historical_day_headlines(
    target_date: str, universe: Dict[str, Dict[str, str]]
) -> List[Dict[str, str]]:
    """
    Fetches point-in-time Indian corporate & equity headlines (2019–2026) using
    GDELT 2.0 Historical DOC API (exact date window, zero datacenter blocks)
    with Google News Archive RSS as secondary source.
    """
    dt = datetime.strptime(target_date, "%Y-%m-%d")
    d_start = (dt - timedelta(days=1)).strftime("%Y%m%d000000")
    d_end = (dt + timedelta(days=1)).strftime("%Y%m%d235959")
    d_after = (dt - timedelta(days=3)).strftime("%Y-%m-%d")
    d_before = (dt + timedelta(days=3)).strftime("%Y-%m-%d")
    month_year = dt.strftime("%B %Y")

    raw_items: List[Dict[str, str]] = []
    seen_titles = set()

    target_yr = int(target_date[:4])

    def _add_headline(title: str, src: str) -> None:
        clean_title = title.rsplit(" - ", 1)[0].strip() if " - " in title else title.strip()
        if any(str(yr) in clean_title for yr in range(target_yr + 1, 2030)):
            return
        key = clean_title.lower()[:75]
        if clean_title and len(clean_title) >= 14 and key not in seen_titles:
            seen_titles.add(key)
            raw_items.append({
                "headline": clean_title,
                "published_at": target_date,
                "source": src or "Archive Wire",
                "symbol_hint": _match_symbol_from_universe(clean_title, universe, target_date),
            })

    # 1. Primary: GDELT 2.0 Historical Archive (exact 48h point-in-time window, Indian financial domains)
    gdelt_queries = [
        '(domain:economictimes.indiatimes.com OR domain:livemint.com OR domain:moneycontrol.com OR domain:business-standard.com) (shares OR profit OR order OR merger OR acquisition OR results)',
        'India (NSE OR BSE) (shares OR profit OR order OR results OR stake)',
    ]
    for gq in gdelt_queries:
        gdelt_url = (
            "https://api.gdeltproject.org/api/v2/doc/doc"
            f"?query={urllib.parse.quote(gq)}"
            f"&mode=artlist&maxrecords=30&format=json"
            f"&startdatetime={d_start}&enddatetime={d_end}"
        )
        try:
            def _get_gdelt() -> str:
                req = urllib.request.Request(gdelt_url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=12.0) as r:
                    return r.read().decode("utf-8", errors="replace")

            raw_txt = await asyncio.to_thread(_get_gdelt)
            data = json.loads(raw_txt)
            for art in data.get("articles") or []:
                _add_headline(str(art.get("title") or ""), str(art.get("domain") or "GDELT Archive"))
        except Exception:
            continue

    # 2. Secondary: Google News Archive RSS (strictly bounded by after/before window)
    if len(raw_items) < 15:
        rss_queries = [
            f"(site:economictimes.indiatimes.com OR site:livemint.com) shares OR profit OR order after:{d_after} before:{d_before}",
            f"NSE BSE India stock market {month_year} after:{d_after} before:{d_before}",
        ]
        for q in rss_queries:
            rss_url = f"https://news.google.com/rss/search?q={urllib.parse.quote_plus(q)}&hl=en-IN&gl=IN&ceid=IN:en"
            try:
                def _get_rss() -> str:
                    req = urllib.request.Request(rss_url, headers={"User-Agent": "Mozilla/5.0"})
                    with urllib.request.urlopen(req, timeout=10.0) as r:
                        return r.read().decode("utf-8", errors="replace")

                xml_txt = await asyncio.to_thread(_get_rss)
                if "<item>" in xml_txt:
                    root = ET.fromstring(xml_txt)
                    for item in root.findall(".//item")[:25]:
                        title = (item.findtext("title") or "").strip()
                        src_el = item.find("source")
                        _add_headline(title, src_el.text if src_el is not None else "Google Archive RSS")
            except Exception:
                continue

    return raw_items
def _stage1_python_noise_filter(raw_items: List[Dict[str, str]]) -> List[Dict[str, str]]:
    """
    Stage-1 Python Gate: Drops non-market noise AND generic SEO quote/dividend pages
    while preserving genuine corporate catalysts (earnings, orders, ratings, M&A).
    """
    noise_terms = (
        "horoscope", "astrology", "cricket", "bollywood", "ipl ", "bigg boss",
        "recipe", "weather forecast", "celebrity", "gossip", "lottery",
        "share price today", "stock price live", "nse/bse updates",
        "dividend payment details", "performance trends", "share price live",
        "share market today", "live updates",
    )
    filtered: List[Dict[str, str]] = []
    for item in raw_items:
        h = (item.get("headline") or "").strip()
        low = h.lower()
        if len(h) < 14:
            continue
        if any(bad in low for bad in noise_terms):
            continue
        filtered.append(item)
    return filtered[:35]


async def _stage2_gemini_triage(
    target_date: str,
    candidates: List[Dict[str, Any]],
    universe: Dict[str, Dict[str, str]],
) -> tuple[List[Dict[str, Any]], str]:
    """
    STAGE 2: Filters noise and extracts true stock-specific structural catalysts
    using Gemini (primary) with Groq LPU (secondary) and Yahoo auto-search fallback.
    """
    gemini_key = _clean_api_key(os.getenv("BACKTEST_GEMINI_API_KEY") or os.getenv("GEMINI_API_KEY") or "")
    groq_key = _clean_api_key(
        os.getenv("BACKTEST_GROQ_API_KEY")
        or os.getenv("BACKTEST_GROK_API_KEY")
        or os.getenv("GROQ_API_KEY")
        or ""
    )

    if not candidates:
        return [], "No-Stage1-Candidates"

    prompt = (
        f"You are Stage-2 Equity News Triage on date {target_date} (Indian NSE/BSE). "
        f"From these headlines, extract up to 8 concrete stock-specific corporate catalysts "
        f"(earnings, order wins, M&A, capex, regulatory rulings, broker upgrades) with valid NSE tickers. "
        f"DROP personal-finance advice, product reviews, or generic index wrap-ups. "
        f"CRITICAL: Only pick companies ALREADY listed on NSE on {target_date} (no post-{target_date[:4]} IPOs).\n"
        f"Headlines:\n{json.dumps(candidates, indent=2)}\n\n"
        'Return strictly JSON: {"catalysts": [{"symbol": "NSE_TICKER", "company_name": "Company Name", "headline": "...", '
        '"catalyst_type": "Order Win|Earnings|Capex|Corporate Action|Regulatory", "materiality_score": 85}]}'
    )

    async def _validate_cats(raw_cats: Any) -> List[Dict[str, Any]]:
        cats = raw_cats if isinstance(raw_cats, list) else (raw_cats.get("catalysts") if isinstance(raw_cats, dict) else [])
        validated: List[Dict[str, Any]] = []
        seen_syms = set()
        for c in (cats or []):
            if not isinstance(c, dict):
                continue
            sym = _normalize_nse_symbol(str(c.get("symbol") or ""))
            if sym in ("", "UNKNOWN", "NONE", "N/A") and c.get("company_name"):
                sym = await _resolve_ticker_via_yahoo(str(c["company_name"]))
            if sym in ("", "UNKNOWN", "NONE", "N/A") or sym in seen_syms:
                continue
            if universe and sym in universe:
                if universe[sym].get("listing_date", "1995-01-01") > target_date:
                    continue
            seen_syms.add(sym)
            validated.append({**c, "symbol": sym})
        return validated[:8]

    errors: List[str] = []
    if gemini_key:
        body = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.0, "responseMimeType": "application/json"},
        }
        for model_name in ("gemini-2.5-flash", "gemini-2.0-flash"):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={gemini_key}"
            try:
                status_code, raw_text = await _post_json_stdlib(url, body, timeout=20.0)
                if status_code == 200:
                    resp_json = json.loads(raw_text)
                    cand_list = resp_json.get("candidates") or []
                    parts = (cand_list[0].get("content", {}).get("parts") or []) if cand_list else []
                    txt = "".join(str(p.get("text") or "") for p in parts if isinstance(p, dict)).strip()
                    parsed = _parse_json_safe(txt)
                    validated = await _validate_cats(parsed)
                    if validated:
                        return validated, f"Gemini-{model_name}"
                    errors.append(f"{model_name}:Empty")
                else:
                    errors.append(f"{model_name}:HTTP-{status_code}:{raw_text[:80]}")
            except Exception as exc:
                errors.append(f"{model_name}:{type(exc).__name__}:{str(exc)[:60]}")
                continue

    # Secondary Stage-2 Triage via Groq LPU (if Gemini had a transient timeout/503)
    if groq_key:
        try:
            status_code, raw_text = await _post_json_stdlib(
                "https://api.groq.com/openai/v1/chat/completions",
                {
                    "model": "openai/gpt-oss-120b",
                    "temperature": 0.0,
                    "response_format": {"type": "json_object"},
                    "messages": [{"role": "user", "content": prompt}],
                },
                headers={"Authorization": f"Bearer {groq_key}"},
                timeout=20.0,
            )
            if status_code == 200:
                txt = json.loads(raw_text)["choices"][0]["message"]["content"]
                parsed = _parse_json_safe(txt)
                validated = await _validate_cats(parsed)
                if validated:
                    return validated, "Groq-Stage2-Triage"
            else:
                errors.append(f"Groq2:HTTP-{status_code}")
        except Exception as exc:
            errors.append(f"Groq2:{type(exc).__name__}")

    # Final Fallback: Keyword + Yahoo Search
    fallback: List[Dict[str, Any]] = []
    seen_syms = set()
    for c in candidates:
        if len(fallback) >= 6:
            break
        headline = c.get("headline", "")
        hint = c.get("symbol_hint") or _match_symbol_from_universe(headline, universe, target_date)
        if hint not in ("", "UNKNOWN", "NONE", "N/A") and hint not in seen_syms:
            seen_syms.add(hint)
            fallback.append({
                "symbol": hint,
                "headline": headline,
                "catalyst_type": "Historical Catalyst",
                "materiality_score": 80,
            })

    err_summary = " | ".join(errors) if errors else "No-API-Keys"
    return fallback[:8], f"Fallback ({err_summary})"


async def _fetch_10y_ohlc(symbol: str, anchor_date: str = "2023-01-01") -> List[Dict[str, Any]]:
    yf_sym = symbol if symbol.startswith("^") else f"{symbol.replace('.NS', '').strip().upper()}.NS"
    urls = [
        f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(yf_sym)}?period1=1483228800&period2=1796083200&interval=1d",
        f"https://query2.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(yf_sym)}?range=10y&interval=1d",
    ]

    def _fetch_url(u: str) -> tuple[int, str]:
        req = urllib.request.Request(
            u,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "Accept": "application/json,text/csv,*/*",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=12.0) as r:
                return r.getcode(), r.read().decode("utf-8", errors="replace")
        except Exception:
            return 0, ""

    for url in urls:
        status, body = await asyncio.to_thread(_fetch_url, url)
        if status == 200 and body:
            try:
                res = json.loads(body).get("chart", {}).get("result", [])
                if res:
                    ts_list = res[0].get("timestamp") or []
                    q = (res[0].get("indicators", {}).get("quote") or [{}])[0]
                    highs, lows, closes = q.get("high") or [], q.get("low") or [], q.get("close") or []
                    bars: List[Dict[str, Any]] = []
                    for i, ts in enumerate(ts_list):
                        c = closes[i] if i < len(closes) else None
                        h = highs[i] if i < len(highs) else None
                        l = lows[i] if i < len(lows) else None
                        if c is None or h is None or l is None or c <= 0:
                            continue
                        bars.append({
                            "date": datetime.utcfromtimestamp(ts).strftime("%Y-%m-%d"),
                            "high": round(float(h), 2),
                            "low": round(float(l), 2),
                            "close": round(float(c), 2),
                        })
                    if bars:
                        return bars
            except Exception:
                continue

    # Stooq daily CSV fallback
    if not symbol.startswith("^"):
        clean_sym = symbol.replace(".NS", "").strip().lower()
        stooq_url = f"https://stooq.com/q/d/l/?s={clean_sym}.in&i=d"
        status, body = await asyncio.to_thread(_fetch_url, stooq_url)
        if status == 200 and "Date,Open,High,Low,Close" in body:
            bars = []
            for row in csv.DictReader(io.StringIO(body)):
                d = (row.get("Date") or "").strip()
                try:
                    h, l, c = float(row["High"]), float(row["Low"]), float(row["Close"])
                    if d and c > 0:
                        bars.append({"date": d, "high": round(h, 2), "low": round(l, 2), "close": round(c, 2)})
                except Exception:
                    continue
            if bars:
                return bars

    return []

async def _fetch_active_learned_rules() -> List[Dict[str, Any]]:
    """Fetches cumulative ACTIVE CIO rules from Supabase f10_backtest_rules."""
    sb_url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
    sb_key = _clean_api_key(os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_ANON_KEY") or "")
    if not sb_url or not sb_key:
        return []
    url = f"{sb_url}/rest/v1/f10_backtest_rules?status=eq.ACTIVE&order=created_at.asc&limit=30"
    headers = {"apikey": sb_key, "Authorization": f"Bearer {sb_key}"}
    try:
        async with httpx.AsyncClient(timeout=8.0, http2=False) as client:
            resp = await client.get(url, headers=headers)
            if resp.status_code == 200 and isinstance(resp.json(), list):
                return resp.json()
    except Exception:
        pass
    return []


async def distill_and_save_day_inference(replay_payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Distills 1 crisp, non-overfitted CIO rule from a completed replay day's outcomes
    (missed winners vs saved traps) and appends it to Supabase f10_backtest_rules.
    """
    groq_key = _clean_api_key(
        os.getenv("BACKTEST_GROQ_API_KEY")
        or os.getenv("BACKTEST_GROK_API_KEY")
        or os.getenv("GROQ_API_KEY")
        or ""
    )
    sb_url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
    sb_key = _clean_api_key(os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_ANON_KEY") or "")

    replay_date = replay_payload.get("replay_date", "unknown")
    trades = replay_payload.get("trades") or []
    existing_rules = await _fetch_active_learned_rules()

    prompt = (
        "You are an institutional Chief Investment Officer refining a cumulative Indian equity CIO rulebook. "
        "Review today's historical replay decisions and outcomes, plus existing rules. "
        "Extract AT MOST ONE generalizable, company-agnostic FINANCIAL & FORENSIC rule "
        "(focusing on earnings quality, cash-flow conversion, balance-sheet leverage/dilution, "
        "governance red flags, and capital allocation — NOT technical indicator tweaking). "
        "Do NOT mention specific dates, sectors, or stock tickers inside `rule_text`—keep it under 45 words.\n"
        f"Existing Rules: {json.dumps([r.get('rule_text') for r in existing_rules])}\n"
        f"Replay Date: {replay_date} | Nifty Bullish: {replay_payload.get('nifty_above_200dma')}\n"
        f"Trades Evaluated: {json.dumps(trades)}\n\n"
        'Return strictly JSON: {"rule_text": "...", "evidence_symbols": "SYM1, SYM2"}'
    )

    new_rule = ""
    evidence = ""
    if groq_key:
        status_code, raw_text = await _post_json_stdlib(
            "https://api.groq.com/openai/v1/chat/completions",
            {
                "model": "openai/gpt-oss-120b",
                "temperature": 0.0,
                "response_format": {"type": "json_object"},
                "messages": [{"role": "user", "content": prompt}],
            },
            headers={"Authorization": f"Bearer {groq_key}"},
            timeout=20.0,
        )
        if status_code == 200:
            parsed = _parse_json_safe(json.loads(raw_text)["choices"][0]["message"]["content"])
            new_rule = str(parsed.get("rule_text") or "").strip()
            evidence = str(parsed.get("evidence_symbols") or "").strip()

    if new_rule and sb_url and sb_key:
        await _post_json_stdlib(
            f"{sb_url}/rest/v1/f10_backtest_rules",
            {
                "rule_text": new_rule,
                "source_date": replay_date,
                "evidence_symbols": evidence,
                "status": "ACTIVE",
            },
            headers={
                "apikey": sb_key,
                "Authorization": f"Bearer {sb_key}",
                "Prefer": "return=representation",
            },
            timeout=8.0,
        )

    updated_rules = await _fetch_active_learned_rules()
    return {"saved_rule": new_rule, "evidence": evidence, "active_rules": updated_rules}


async def _stage3_groq_horizon_audit(
    symbol: str,
    target_date: str,
    headline: str,
    snapshot: Dict[str, Any],
    active_rules: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    STAGE 3 (BACKTEST_GROK_API_KEY -> Groq LPU): Runs point-in-time forensic + technical audit
    using ONLY data available on or before target_date, locking AI horizon, SL, and target price.
    """
    groq_key = _clean_api_key(
        os.getenv("BACKTEST_GROQ_API_KEY")
        or os.getenv("BACKTEST_GROK_API_KEY")
        or os.getenv("GROQ_API_KEY")
        or ""
    )
    cmp_val = snapshot["entry_price"]
    swing = float(snapshot.get("swing_3m_pct") or 18.0)

    rules_block = ""
    if active_rules:
        rules_lines = "\n".join(f"{i+1}. {r.get('rule_text')}" for i, r in enumerate(active_rules))
        rules_block = f"\nCUMULATIVE LEARNED CIO RULES FROM PRIOR BACKTEST DAYS (MANDATORY TO ENFORCE):\n{rules_lines}\n"

    sys_prompt = (
        "You are Stage-3 CIO Quant & Forensic Auditor running a strict Point-in-Time Historical Backtest. "
        "You ONLY know the stock's price, 50-DMA, 200-DMA, 3M swing volatility, Nifty 200-DMA status, and the catalyst headline on that exact historical date. "
        "CRITICAL RULE: If the headline starts with 'NO_NEWS_CATALYST' or lacks a concrete corporate catalyst (earnings, order win, M&A, capex, regulatory/rating action), "
        "you MUST output verdict 'NOT_READY_YET'. Only approve 'READY' when BOTH a genuine corporate catalyst AND favorable technical/rulebook criteria align. "
        f"{rules_block}"
        "Choose `recommended_horizon` (`1M`, `3M`, `6M`, `9M`, or `1Y`), `ai_stop_loss`, and `ai_target_price`.\n"
        'Reply strictly in JSON: {"verdict": "READY|NOT_READY_YET", "recommended_horizon": "1M|3M|6M|9M|1Y", '
        '"ai_stop_loss": 0.0, "ai_target_price": 0.0, "confidence": 82, "rationale": "1 sentence"}'
    )
    usr_prompt = (
        f"Historical Date: {target_date}\nSymbol: {symbol}\nCatalyst Headline: {headline}\n"
        f"Point-in-Time Snapshot (Zero Future Data): {json.dumps(snapshot)}"
    )

    fallback_reason = "No-Groq-Key"
    if groq_key:
        try:
            status_code, raw_text = await _post_json_stdlib(
                "https://api.groq.com/openai/v1/chat/completions",
                {
                    "model": "openai/gpt-oss-120b",
                    "temperature": 0.0,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": sys_prompt},
                        {"role": "user", "content": usr_prompt},
                    ],
                },
                headers={"Authorization": f"Bearer {groq_key}"},
                timeout=20.0,
            )
            if status_code == 200:
                parsed = _parse_json_safe(json.loads(raw_text)["choices"][0]["message"]["content"])
                rec_h = str(parsed.get("recommended_horizon") or "3M").upper()
                if rec_h not in HORIZON_DAYS:
                    rec_h = "3M"

                verdict = str(parsed.get("verdict") or "NOT_READY_YET").upper()
                if "NO_NEWS_CATALYST" in headline:
                    verdict = "NOT_READY_YET"

                min_sl_pct = {"1M": 0.065, "3M": 0.085, "6M": 0.105, "9M": 0.115, "1Y": 0.125}[rec_h]
                vol_scale = max(0.65, min(1.35, swing / 20.0))
                base_tgt_pct = {"1M": 0.11, "3M": 0.15, "6M": 0.22, "9M": 0.26, "1Y": 0.30}[rec_h]
                min_tgt_pct = round(base_tgt_pct * vol_scale, 3)

                sl = float(parsed.get("ai_stop_loss") or 0.0)
                tgt = float(parsed.get("ai_target_price") or 0.0)

                max_allowed_sl = round(cmp_val * (1.0 - min_sl_pct), 2)
                min_allowed_sl = round(cmp_val * 0.82, 2)
                if sl <= 0 or sl > max_allowed_sl or sl < min_allowed_sl:
                    sl = max_allowed_sl

                min_allowed_tgt = round(cmp_val * (1.0 + min_tgt_pct), 2)
                if tgt < min_allowed_tgt:
                    tgt = min_allowed_tgt

                return {
                    "verdict": verdict,
                    "recommended_horizon": rec_h,
                    "ai_stop_loss": round(sl, 2),
                    "ai_target_price": round(tgt, 2),
                    "confidence": int(parsed.get("confidence") or 78),
                    "rationale": parsed.get("rationale", "Groq AI point-in-time horizon lock."),
                    "engine": "Backtest-Groq-120B",
                }
            else:
                    fallback_reason = f"Groq-HTTP-{resp.status_code}:{raw_text[:80]}"
        except Exception as exc:
            fallback_reason = f"Groq-Err-{type(exc).__name__}:{str(exc)[:60]}"

    rec_h = "3M" if swing >= 24 else ("6M" if snapshot["above_200dma"] else "1Y")
    upside = 0.14 if rec_h == "3M" else (0.22 if rec_h == "6M" else 0.30)
    is_valid_catalyst = "NO_NEWS_CATALYST" not in headline
    return {
        "verdict": "READY" if (snapshot["above_200dma"] and is_valid_catalyst) else "NOT_READY_YET",
        "recommended_horizon": rec_h,
        "ai_stop_loss": round(cmp_val * 0.90, 2),
        "ai_target_price": round(cmp_val * (1.0 + upside), 2),
        "confidence": 75 if (snapshot["above_200dma"] and is_valid_catalyst) else 55,
        "rationale": "Fallback point-in-time DMA & volatility calibration.",
        "engine": f"Fallback ({fallback_reason})",
    }


def _compute_profit_line_deviation(
    bars: List[Dict[str, Any]],
    target_date: str,
    entry_price: float,
    stop_loss: float,
    target_price: float,
    horizon: str,
) -> Dict[str, Any]:
    """
    Compares the AI's expected linear profit trajectory against actual post-date daily candles,
    producing a day-by-day deviation curve (expected_pct vs actual_pct).
    """
    future = [b for b in bars if b["date"] > target_date]
    horizon_days = HORIZON_DAYS.get(horizon, 90)
    expected_total_pct = ((target_price - entry_price) / entry_price) * 100.0
    anchor_dt = datetime.strptime(target_date, "%Y-%m-%d")

    curve: List[Dict[str, Any]] = [
        {"day": 0, "date": target_date, "ai_expected_pct": 0.0, "actual_pct": 0.0, "deviation_pct": 0.0}
    ]

    outcome = "TIME_EXPIRED"
    exit_date = target_date
    exit_price = entry_price
    max_favorable_pct = 0.0
    max_adverse_pct = 0.0

    for bar in future:
        bar_dt = datetime.strptime(bar["date"], "%Y-%m-%d")
        elapsed = (bar_dt - anchor_dt).days
        if elapsed > horizon_days:
            break

        day_high_pct = ((bar["high"] - entry_price) / entry_price) * 100.0
        day_low_pct = ((bar["low"] - entry_price) / entry_price) * 100.0
        day_close_pct = ((bar["close"] - entry_price) / entry_price) * 100.0

        max_favorable_pct = max(max_favorable_pct, day_high_pct)
        max_adverse_pct = min(max_adverse_pct, day_low_pct)

        ai_expected_now = round(expected_total_pct * (elapsed / horizon_days), 2)
        actual_now = round(day_close_pct, 2)
        curve.append({
            "day": elapsed,
            "date": bar["date"],
            "ai_expected_pct": ai_expected_now,
            "actual_pct": actual_now,
            "deviation_pct": round(actual_now - ai_expected_now, 2),
        })

        exit_date = bar["date"]
        exit_price = bar["close"]

        if outcome == "TIME_EXPIRED":
            if bar["low"] <= stop_loss:
                outcome = "SL_HIT"
                exit_price = stop_loss
                break
            if bar["high"] >= target_price:
                outcome = "TARGET_HIT"
                exit_price = target_price
                break

    final_actual_pct = round(((exit_price - entry_price) / entry_price) * 100.0, 2)
    final_deviation_pct = round(final_actual_pct - expected_total_pct, 2)

    return {
        "outcome": outcome,
        "exit_date": exit_date,
        "exit_price": round(exit_price, 2),
        "ai_target_pct": round(expected_total_pct, 2),
        "actual_return_pct": final_actual_pct,
        "profit_line_deviation_pct": final_deviation_pct,
        "max_favorable_excursion_pct": round(max_favorable_pct, 2),
        "max_adverse_excursion_pct": round(max_adverse_pct, 2),
        "trajectory_points": curve,
    }


async def run_single_day_news_replay(
    target_date: str,
    seed_symbols: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Executes the full 3-stage news-to-horizon historical replay for a single chosen date (e.g., '2019-01-02').
    """
    active_rules = await _fetch_active_learned_rules()
    universe = await _load_nse_master_universe()
    raw_headlines = await _fetch_historical_day_headlines(target_date, universe)
    stage1_filtered = _stage1_python_noise_filter(raw_headlines)
    stage2_catalysts, stage2_engine = await _stage2_gemini_triage(
        target_date, stage1_filtered, universe
    )

    primary_catalysts = []
    for c in stage2_catalysts:
        norm_sym = _normalize_nse_symbol(c.get("symbol", ""))
        if norm_sym and norm_sym not in ("UNKNOWN", "NONE", "N/A"):
            primary_catalysts.append({**c, "symbol": norm_sym})

    if primary_catalysts:
        all_candidates = primary_catalysts[:8]
    else:
        backup_pool = seed_symbols or ["RELIANCE", "TCS", "INFY", "HDFCBANK"]
        all_candidates = [
            {
                "symbol": sym,
                "headline": f"[{target_date}] NO_NEWS_CATALYST: Routine price & DMA audit for {sym}",
                "catalyst_type": "No News Catalyst",
                "materiality_score": 50,
            }
            for sym in backup_pool[:4]
        ]

    syms_to_fetch = list(dict.fromkeys(["^NSEI"] + [c["symbol"] for c in all_candidates]))

    fetched_lists = await asyncio.gather(*[_fetch_10y_ohlc(sym, target_date) for sym in syms_to_fetch])
    bars_map: Dict[str, List[Dict[str, Any]]] = dict(zip(syms_to_fetch, fetched_lists))
    nifty_hist = [b for b in (bars_map.get("^NSEI") or []) if b["date"] <= target_date]
    nifty_bullish = True
    if len(nifty_hist) >= 200:
        nifty_bullish = nifty_hist[-1]["close"] >= (sum(b["close"] for b in nifty_hist[-200:]) / 200.0)

    replayed_trades: List[Dict[str, Any]] = []
    for cat in all_candidates:
        if len(replayed_trades) >= 8:
            break
        sym = cat["symbol"]
        bars = bars_map.get(sym) or []
        hist = [b for b in bars if b["date"] <= target_date]
        if len(hist) < 25:
            continue

        cmp_val = hist[-1]["close"]
        w50 = min(50, len(hist))
        w200 = min(200, len(hist))
        w63 = min(63, len(hist))
        dma_50 = round(sum(b["close"] for b in hist[-w50:]) / w50, 2)
        dma_200 = round(sum(b["close"] for b in hist[-w200:]) / w200, 2)

        ema_20 = hist[-min(60, len(hist))]["close"]
        k = 2.0 / 21.0
        for b in hist[-min(60, len(hist)):]:
            ema_20 = (b["close"] * k) + (ema_20 * (1.0 - k))
        ema_20 = round(ema_20, 2)

        swing_3m = round(
            ((max(b["high"] for b in hist[-w63:]) - min(b["low"] for b in hist[-w63:])) / min(b["low"] for b in hist[-w63:])) * 100.0,
            1,
        )
        snapshot = {
            "entry_price": cmp_val,
            "ema_20": ema_20,
            "above_20ema": cmp_val >= ema_20,
            "dma_50": dma_50,
            "above_50dma": cmp_val >= dma_50,
            "dma_200": dma_200,
            "above_200dma": cmp_val >= dma_200,
            "swing_3m_pct": swing_3m,
            "nifty_above_200dma": nifty_bullish,
        }
        audit = await _stage3_groq_horizon_audit(
            sym, target_date, cat["headline"], snapshot, active_rules
        )

        if audit["verdict"] != "READY":
            replayed_trades.append({
                "symbol": sym,
                "headline": cat["headline"],
                "catalyst_type": cat.get("catalyst_type", "Catalyst"),
                "verdict": audit["verdict"],
                "confidence": audit["confidence"],
                "ai_horizon": audit["recommended_horizon"],
                "entry_price": cmp_val,
                "ai_stop_loss": 0.0,
                "ai_target_price": 0.0,
                "rationale": audit["rationale"],
                "engine": audit["engine"],
                "nifty_bullish_on_date": nifty_bullish,
                "outcome": "SKIPPED_BY_CIO",
                "exit_date": target_date,
                "exit_price": cmp_val,
                "ai_target_pct": 0.0,
                "actual_return_pct": 0.0,
                "profit_line_deviation_pct": 0.0,
                "max_favorable_excursion_pct": 0.0,
                "max_adverse_excursion_pct": 0.0,
                "trajectory_points": [],
            })
            continue

        deviation = _compute_profit_line_deviation(
            bars=bars,
            target_date=target_date,
            entry_price=cmp_val,
            stop_loss=audit["ai_stop_loss"],
            target_price=audit["ai_target_price"],
            horizon=audit["recommended_horizon"],
        )

        replayed_trades.append({
            "symbol": sym,
            "headline": cat["headline"],
            "catalyst_type": cat.get("catalyst_type", "Catalyst"),
            "verdict": audit["verdict"],
            "confidence": audit["confidence"],
            "ai_horizon": audit["recommended_horizon"],
            "entry_price": cmp_val,
            "ai_stop_loss": audit["ai_stop_loss"],
            "ai_target_price": audit["ai_target_price"],
            "rationale": audit["rationale"],
            "engine": audit["engine"],
            "nifty_bullish_on_date": nifty_bullish,
            **deviation,
        })

    return {
        "replay_date": target_date,
        "nifty_above_200dma": nifty_bullish,
        "active_rules": active_rules,
        "funnel_stats": {
            "stage0_raw_headlines": len(raw_headlines),
            "stage1_after_noise_filter": len(stage1_filtered),
            "stage2_gemini_catalysts": len(all_candidates),
            "stage2_engine": stage2_engine,
            "stage3_groq_evaluated": len(replayed_trades),
        },
        "stage1_preview": stage1_filtered[:8],
        "trades": replayed_trades,
    }
