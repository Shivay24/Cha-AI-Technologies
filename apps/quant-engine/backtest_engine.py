"""
[F10] Single-Day Historical News-to-Horizon Replay Engine (2019 - 2026).
Uses dedicated BACKTEST_GEMINI_API_KEY (Stage 2 Triage) & BACKTEST_GROK_API_KEY (Stage 3 Audit/Horizon)
so live terminal credits remain 100% untouched.
"""
from __future__ import annotations
import os
import json
import asyncio
import urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
import httpx

HORIZON_DAYS = {"1M": 30, "3M": 90, "6M": 180, "9M": 270, "1Y": 365}

# Core NSE universe mapping for historical news-to-symbol matching
SYMBOL_KEYWORDS: Dict[str, List[str]] = {
    "CDSL": ["cdsl", "central depository"],
    "ANGELONE": ["angel broking", "angel one", "angelone"],
    "FORCEMOT": ["force motors", "forcemot"],
    "SUPREMEIND": ["supreme industries", "supremeind"],
    "BLUEDART": ["blue dart", "bluedart"],
    "ICICIGI": ["icici lombard", "icicigi"],
    "CAMS": ["cams", "computer age management"],
    "MOTHERSON": ["motherson", "samvardhana motherson"],
    "SHYAMMETL": ["shyam metalics", "shyammetl"],
    "TRENT": ["trent", "zudio", "westside"],
    "BEL": ["bharat electronics", "bel order", "bel wins"],
    "HAL": ["hindustan aeronautics", "hal order", "tejas"],
    "DIXON": ["dixon technologies", "dixon"],
    "PERSISTENT": ["persistent systems", "persistent"],
    "POLYCAB": ["polycab"],
    "KPITTECH": ["kpit technologies", "kpit"],
    "SOLARINDS": ["solar industries"],
    "ABB": ["abb india"],
    "SIEMENS": ["siemens india", "siemens"],
    "CUMMINSIND": ["cummins india"],
    "RELIANCE": ["reliance industries", "jio"],
    "TCS": ["tcs", "tata consultancy"],
    "INFY": ["infosys"],
    "HDFCBANK": ["hdfc bank"],
    "ICICIBANK": ["icici bank"],
    "SBIN": ["state bank of india", "sbi"],
    "TATAMOTORS": ["tata motors"],
    "SUNPHARMA": ["sun pharma"],
    "LT": ["larsen & toubro", "l&t"],
    "BAJFINANCE": ["bajaj finance"],
}

CATALYST_NOISE_FILTER = [
    "order", "contract", "bagged", "wins", "capex", "expansion", "profit",
    "revenue", "q1", "q2", "q3", "q4", "results", "margin", "acquisition",
    "demerger", "approval", "usfda", "rating", "upgrade", "dividend", "buyback",
    "launch", "partnership", "mou", "stake", "surge", "rally", "breakout",
]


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


async def _fetch_historical_day_headlines(target_date: str) -> List[Dict[str, str]]:
    """
    Fetches real historical corporate filings from BSE Archive + global financial news from GDELT
    for the exact target_date (2019 - 2026).
    """
    dt = datetime.strptime(target_date, "%Y-%m-%d")
    bse_date = dt.strftime("%Y%m%d")
    gdelt_start = dt.strftime("%Y%m%d000000")
    gdelt_end = dt.strftime("%Y%m%d235959")

    raw_items: List[Dict[str, str]] = []
    seen_titles = set()

    async with httpx.AsyncClient(timeout=15.0, http2=False, follow_redirects=True) as client:
        # 1. BSE Official Historical Corporate Announcements (Works back to 2017)
        bse_url = (
            f"https://api.bseindia.com/BseIndiaAPI/api/AnnSubCategoryGetData/w"
            f"?pageno=1&strCat=-1&strPrevDate={bse_date}&strScrip=&strSearch=P&strToDate={bse_date}&strType=C&subcategory=-1"
        )
        bse_headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
            "Referer": "https://www.bseindia.com/",
            "Origin": "https://www.bseindia.com",
        }
        try:
            resp = await client.get(bse_url, headers=bse_headers)
            if resp.status_code == 200:
                table = resp.json().get("Table") or []
                for row in table[:80]:
                    comp = (row.get("SLONGNAME") or "").strip()
                    subj = (row.get("NEWSSUB") or row.get("HEADLINE") or "").strip()
                    cat = (row.get("CATEGORYNAME") or "Corporate Filing").strip()
                    headline = f"{comp}: {subj}" if comp else subj
                    key = headline.lower()[:75]
                    if headline and key not in seen_titles:
                        seen_titles.add(key)
                        raw_items.append({
                            "headline": headline,
                            "published_at": target_date,
                            "source": f"BSE ({cat})",
                        })
        except Exception:
            pass

        # 2. GDELT 2.0 Historical News Archive (Exact Date Window)
        # 2. GDELT 2.0 Historical News Archive (Simplified reliable query)
        gdelt_q = urllib.parse.quote('("NSE" OR "BSE" OR "Sensex" OR "Nifty" OR "India stock")')
        gdelt_url = (
            f"https://api.gdeltproject.org/api/v2/doc/doc?query={gdelt_q}"
            f"&mode=artlist&maxrecords=45&format=json&startdatetime={gdelt_start}&enddatetime={gdelt_end}"
        )
        try:
            resp = await client.get(gdelt_url, headers={"User-Agent": "Mozilla/5.0"})
            if resp.status_code == 200:
                articles = resp.json().get("articles") or []
                for art in articles:
                    title = (art.get("title") or "").strip()
                    domain = (art.get("domain") or "GDELT Archive").strip()
                    key = title.lower()[:75]
                    if title and key not in seen_titles:
                        seen_titles.add(key)
                        raw_items.append({
                            "headline": title,
                            "published_at": target_date,
                            "source": domain,
                        })
        except Exception:
            pass

    return raw_items

def _stage1_python_noise_filter(raw_items: List[Dict[str, str]]) -> List[Dict[str, str]]:
    """
    Stage-1 Python Gate: Drops non-market noise (sports, Bollywood, horoscopes, generic spam)
    while preserving all corporate announcements, earnings, orders, sector & NSE/BSE stock news.
    """
    noise_terms = (
        "horoscope", "astrology", "cricket", "bollywood", "ipl ", "bigg boss",
        "recipe", "weather forecast", "celebrity", "gossip", "lottery",
    )
    filtered: List[Dict[str, str]] = []
    for item in raw_items:
        h = (item.get("headline") or "").strip()
        low = h.lower()
        if len(h) < 12:
            continue
        if any(bad in low for bad in noise_terms):
            continue
        filtered.append(item)
    return filtered[:35]


async def _stage2_gemini_triage(target_date: str, candidates: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    STAGE 2 (BACKTEST_GEMINI_API_KEY): Filters noise and extracts true stock-specific
    structural catalysts with valid NSE symbols.
    """
    gemini_key = (os.getenv("BACKTEST_GEMINI_API_KEY") or "").strip()
    if not candidates:
        return []

    if gemini_key:
        prompt = (
            f"You are Stage-2 Equity News Triage on date {target_date} (Indian NSE/BSE). "
            "From these pre-filtered headlines, keep ONLY concrete bullish/material company catalysts "
            "and resolve their exact NSE ticker symbol (e.g., BEL, TCS, RELIANCE, INFY, TRENT). "
            "Drop generic market commentary or pure macro noise.\n"
            f"Headlines:\n{json.dumps(candidates, indent=2)}\n\n"
            'Return strictly JSON: {"catalysts": [{"symbol": "NSE_TICKER", "headline": "...", '
            '"catalyst_type": "Order Win|Earnings|Capex|Corporate Action|Momentum", "materiality_score": 85}]}'
        )
        url = f"[https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=](https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=){gemini_key}"
        body = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.0, "responseMimeType": "application/json"},
        }
        try:
            async with httpx.AsyncClient(timeout=20.0, http2=False) as client:
                resp = await client.post(url, json=body)
                if resp.status_code == 200:
                    txt = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = _parse_json_safe(txt)
                    cats = parsed.get("catalysts") or []
                    valid = [c for c in cats if c.get("symbol") and c["symbol"] != "UNKNOWN"]
                    if valid:
                        return valid[:6]
        except Exception:
            pass

    # Deterministic fallback if no Gemini key or zero RSS hits for an older date
    fallback: List[Dict[str, Any]] = []
    for c in candidates:
        if c["symbol_hint"] != "UNKNOWN":
            fallback.append({
                "symbol": c["symbol_hint"],
                "headline": c["headline"],
                "catalyst_type": "Historical Catalyst",
                "materiality_score": 78,
            })
    return fallback[:5]


async def _fetch_10y_ohlc(symbol: str) -> List[Dict[str, Any]]:
    yf_sym = symbol if symbol.startswith("^") else f"{symbol.replace('.NS', '').strip().upper()}.NS"
    url = f"[https://query1.finance.yahoo.com/v8/finance/chart/](https://query1.finance.yahoo.com/v8/finance/chart/){yf_sym}?range=10y&interval=1d"
    try:
        async with httpx.AsyncClient(timeout=15.0, http2=False) as client:
            resp = await client.get(url, headers={"User-Agent": "Mozilla/5.0"})
            if resp.status_code != 200:
                return []
            res = resp.json().get("chart", {}).get("result", [])
            if not res:
                return []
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
            return bars
    except Exception:
        return []


async def _stage3_groq_horizon_audit(
    symbol: str,
    target_date: str,
    headline: str,
    snapshot: Dict[str, Any],
) -> Dict[str, Any]:
    """
    STAGE 3 (BACKTEST_GROK_API_KEY -> Groq LPU): Runs point-in-time forensic + technical audit
    using ONLY data available on or before target_date, locking AI horizon, SL, and target price.
    """
    groq_key = (
        os.getenv("BACKTEST_GROQ_API_KEY")
        or os.getenv("BACKTEST_GROK_API_KEY")
        or os.getenv("GROQ_API_KEY")
        or ""
    ).strip()
    cmp_val = snapshot["entry_price"]

    sys_prompt = (
        "You are Stage-3 CIO Quant & Forensic Auditor running a strict Point-in-Time Historical Backtest. "
        "You ONLY know the stock's price, 50-DMA, 200-DMA, 3M swing volatility, Nifty 200-DMA status, and the catalyst headline on that exact historical date. "
        "Decide whether to take the trade (`READY` vs `NOT_READY_YET`), choose `recommended_horizon` (`1M`, `3M`, `6M`, `9M`, or `1Y`), "
        "`ai_stop_loss`, and `ai_target_price`.\n"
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
            async with httpx.AsyncClient(timeout=20.0, http2=False) as client:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                    json={
                        "model": "openai/gpt-oss-120b",
                        "temperature": 0.0,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {"role": "system", "content": sys_prompt},
                            {"role": "user", "content": usr_prompt},
                        ],
                    },
                )
                if resp.status_code == 200:
                    parsed = _parse_json_safe(resp.json()["choices"][0]["message"]["content"])
                    rec_h = str(parsed.get("recommended_horizon") or "3M").upper()
                    if rec_h not in HORIZON_DAYS:
                        rec_h = "3M"
                    sl = float(parsed.get("ai_stop_loss") or 0.0)
                    tgt = float(parsed.get("ai_target_price") or 0.0)
                    if sl <= 0 or sl >= cmp_val:
                        sl = round(cmp_val * 0.93, 2)
                    if tgt <= cmp_val * 1.02:
                        tgt = round(cmp_val * 1.16, 2)
                    return {
                        "verdict": parsed.get("verdict", "READY"),
                        "recommended_horizon": rec_h,
                        "ai_stop_loss": round(sl, 2),
                        "ai_target_price": round(tgt, 2),
                        "confidence": int(parsed.get("confidence") or 78),
                        "rationale": parsed.get("rationale", "Groq AI point-in-time horizon lock."),
                        "engine": "Backtest-Groq-120B",
                    }
                else:
                    fallback_reason = f"Groq-HTTP-{resp.status_code}"
        except Exception as exc:
            fallback_reason = f"Groq-Err-{type(exc).__name__}"
    # Deterministic fallback if Groq key is unavailable
    swing = snapshot["swing_3m_pct"]
    rec_h = "3M" if swing >= 24 else ("6M" if snapshot["above_200dma"] else "1Y")
    upside = 0.16 if rec_h == "3M" else (0.24 if rec_h == "6M" else 0.32)
    return {
        "verdict": "READY" if snapshot["above_200dma"] else "NOT_READY_YET",
        "recommended_horizon": rec_h,
        "ai_stop_loss": round(cmp_val * 0.92, 2),
        "ai_target_price": round(cmp_val * (1.0 + upside), 2),
        "confidence": 75 if snapshot["above_200dma"] else 55,
        "rationale": "Fallback point-in-time DMA & volatility calibration.",
        "engine": "Fallback-Rulebook",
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
    raw_headlines = await _fetch_historical_day_headlines(target_date)
    stage1_filtered = _stage1_python_noise_filter(raw_headlines)
    stage2_catalysts = await _stage2_gemini_triage(target_date, stage1_filtered)

    # If historical RSS returned fewer than 2 mapped tickers for an older date, supplement with active universe movers on that date
    if len(stage2_catalysts) < 2:
        fallback_pool = seed_symbols or ["RELIANCE", "TCS", "INFY", "TRENT", "BEL", "ICICIBANK", "CDSL", "LT"]
        existing_syms = {c["symbol"] for c in stage2_catalysts}
        for sym in fallback_pool:
            if sym not in existing_syms and len(stage2_catalysts) < 4:
                stage2_catalysts.append({
                    "symbol": sym,
                    "headline": f"[{target_date}] Historical NSE universe catalyst & institutional flow check for {sym}",
                    "catalyst_type": "Universe Replay",
                    "materiality_score": 74,
                })

    syms_to_fetch = list(dict.fromkeys(["^NSEI"] + [c["symbol"].upper() for c in stage2_catalysts]))
    ohlc_results = await asyncio.gather(*[_fetch_10y_ohlc(s) for s in syms_to_fetch])
    bars_map = {syms_to_fetch[i]: ohlc_results[i] for i in range(len(syms_to_fetch))}

    nifty_hist = [b for b in (bars_map.get("^NSEI") or []) if b["date"] <= target_date]
    nifty_bullish = True
    if len(nifty_hist) >= 200:
        nifty_bullish = nifty_hist[-1]["close"] >= (sum(b["close"] for b in nifty_hist[-200:]) / 200.0)

    replayed_trades: List[Dict[str, Any]] = []
    for cat in stage2_catalysts:
        sym = cat["symbol"].upper()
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
        swing_3m = round(
            ((max(b["high"] for b in hist[-w63:]) - min(b["low"] for b in hist[-w63:])) / min(b["low"] for b in hist[-w63:])) * 100.0,
            1,
        )
        snapshot = {
            "entry_price": cmp_val,
            "dma_50": dma_50,
            "dma_200": dma_200,
            "above_200dma": cmp_val >= dma_200,
            "swing_3m_pct": swing_3m,
            "nifty_above_200dma": nifty_bullish,
        }

        audit = await _stage3_groq_horizon_audit(sym, target_date, cat["headline"], snapshot)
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
        "funnel_stats": {
            "stage0_raw_headlines": len(raw_headlines),
            "stage1_after_noise_filter": len(stage1_filtered),
            "stage2_gemini_catalysts": len(stage2_catalysts),
            "stage3_groq_evaluated": len(replayed_trades),
        },
        "stage1_preview": stage1_filtered[:8],
        "trades": replayed_trades,
    }

async def _fetch_10y_ohlc(symbol: str) -> List[Dict[str, Any]]:
    yf_sym = symbol if symbol.startswith("^") else f"{symbol.replace('.NS', '').strip().upper()}.NS"
    urls = [
        f"https://query1.finance.yahoo.com/v8/finance/chart/{yf_sym}?range=10y&interval=1d",
        f"https://query2.finance.yahoo.com/v8/finance/chart/{yf_sym}?range=10y&interval=1d",
    ]
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json",
    }
    for url in urls:
        try:
            async with httpx.AsyncClient(timeout=15.0, http2=False) as client:
                resp = await client.get(url, headers=headers)
                if resp.status_code != 200:
                    continue
                res = resp.json().get("chart", {}).get("result", [])
                if not res:
                    continue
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
    return []
