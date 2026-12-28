import socket
import urllib.request
import urllib.parse
import urllib.error
import asyncio
import re
import hmac
import hashlib
import httpx
import pyotp
from bs4 import BeautifulSoup
from fastapi import FastAPI, HTTPException, Header, BackgroundTasks, Request, Body, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta
import os
import json
import pandas as pd

try:
    from pywebpush import webpush, WebPushException
except Exception:
    webpush = None
    WebPushException = Exception

try:
    import firebase_admin
    from firebase_admin import credentials, messaging as fcm_messaging
    _fb_json = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
    if _fb_json and not firebase_admin._apps:
        firebase_admin.initialize_app(credentials.Certificate(json.loads(_fb_json)))
except Exception:
    firebase_admin = None
    fcm_messaging = None

from config import get_settings
from forensic_screener import ScreenerParams, apply_master_forensic_screen, post_merger_turnaround_bucket
from news_aggregator import aggregate_and_store
from grok_research_bot import triage_news, deep_forensic_audit, store_dossier
from auto_news_engine import execute_auto_news_pulse
from notification_service import send_cha_alert, is_fcm_ready
from alert_enricher import enrich_alert_context, DEVILS_ADVOCATE_PROMPT_SUFFIX
settings = get_settings()

app = FastAPI(title="Cha-AI PMS Tech Engine", version="3.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://cha-ai-technologies.pages.dev",
        "http://localhost:3000",
        "https://localhost",
        "capacitor://localhost",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

SYNC_TTL_SECONDS = 900  # Exact 15 Minutes Global Sync Window
IST = timezone(timedelta(hours=5, minutes=30))
_raw_totp = re.sub(r"[^A-Z2-7]", "", os.getenv("ADMIN_TOTP_SECRET", "CHAAIPMS2326DESKCHAAIPMS2326DESK").upper())
ADMIN_TOTP_SECRET = _raw_totp if len(_raw_totp) >= 24 else "CHAAIPMS2326DESKCHAAIPMS2326DESK"
# Full 21-Stock Core Compounder Watchlist
NSE_UNIVERSE = [
    "BLSIN", "KEI", "POLYCAB", "SUPREMEIND", "ASTRAL", "CAMS",
    "CDSL", "DEEPAKNTR", "AFFLE",
    "TATATECH", "SOLARINDS", "ALKYLAMINE", "ASTERDM"
]

SECTOR_INDICES = {
    "NIFTY IT": "^CNXIT",
    "NIFTY PHARMA": "^CNXPHARMA",
    "NIFTY AUTO": "^CNXAUTO",
    "NIFTY METAL": "^CNXMETAL",
    "NIFTY FMCG": "^CNXFMCG",
    "NIFTY ENERGY": "^CNXENERGY",
    "NIFTY BANK": "^NSEBANK",
    "NIFTY PSU BANK": "^CNXPSUBANK",
    "NIFTY REALTY": "^CNXREALTY",
}

# In-memory Daily API Burn Telemetry (Visible only in /admin)
API_BURN_STATS: Dict[str, Any] = {
    "date": datetime.now(IST).strftime("%Y-%m-%d"),
    "gemini_calls": 0,
    "gemini_tokens_est": 0,
    "grok_calls": 0,
    "grok_tokens_est": 0,
    "fcm_pushes": 0,
    "scans_run": 0,
    "last_scan_at": "Not yet run",
}


def track_api_burn(provider: str, tokens: int = 0):
    today = datetime.now(IST).strftime("%Y-%m-%d")
    if API_BURN_STATS["date"] != today:
        API_BURN_STATS.update({
            "date": today,
            "gemini_calls": 0,
            "gemini_tokens_est": 0,
            "grok_calls": 0,
            "grok_tokens_est": 0,
            "fcm_pushes": 0,
            "scans_run": 0,
        })
    if provider == "gemini":
        API_BURN_STATS["gemini_calls"] += 1
        API_BURN_STATS["gemini_tokens_est"] += tokens
    elif provider == "grok":
        API_BURN_STATS["grok_calls"] += 1
        API_BURN_STATS["grok_tokens_est"] += tokens
    elif provider == "fcm":
        API_BURN_STATS["fcm_pushes"] += 1
    elif provider == "scan":
        API_BURN_STATS["scans_run"] += 1
        API_BURN_STATS["last_scan_at"] = datetime.now(IST).strftime("%I:%M:%S %p IST")


def _num(val: str, default: float = 0.0) -> float:
    if not val:
        return default
    cleaned = re.sub(r"[^0-9.\-]", "", val.replace(",", ""))
    try:
        return float(cleaned)
    except ValueError:
        return default


def _is_similar_thesis(existing_bullets_text: str, new_thesis: str) -> bool:
    stop_words = {
        "the", "and", "for", "with", "are", "driving", "from", "that", "this",
        "into", "over", "will", "has", "have", "its", "multi", "quarter", "growth",
        "company", "limited", "strong", "clear", "visibility", "support", "upgrade"
    }

    def _tokens(txt: str) -> set:
        clean = re.sub(r"\[[^\]]+\]", " ", txt.lower())
        words = re.findall(r"[a-z0-9]{3,}", clean)
        return {w for w in words if w not in stop_words}

    new_toks = _tokens(new_thesis)
    if not new_toks:
        return True

    for line in existing_bullets_text.splitlines():
        old_toks = _tokens(line)
        if not old_toks:
            continue
        overlap = len(new_toks & old_toks) / max(1, min(len(new_toks), len(old_toks)))
        if overlap >= 0.45:
            return True
    return False


def _parse_top_ratios(soup: BeautifulSoup) -> Dict[str, float]:
    ratios: Dict[str, float] = {}
    for li in soup.select("#top-ratios li"):
        name_el = li.select_one(".name")
        val_el = li.select_one(".number")
        if name_el and val_el:
            raw_num = val_el.get_text(strip=True)
            if raw_num:
                ratios[name_el.get_text(strip=True)] = _num(raw_num)
    return ratios


def _sync_sb_request(
    method: str,
    path: str,
    params: Optional[Dict[str, str]] = None,
    json_body: Optional[Dict[str, Any]] = None,
    prefer: str = "return=representation",
) -> Any:
    clean_url = (settings.SUPABASE_URL or "").strip().rstrip("/")
    clean_key = (settings.SUPABASE_SERVICE_ROLE_KEY or "").strip()

    base_url = f"{clean_url}/rest/v1/{path}"
    if params:
        base_url = f"{base_url}?{urllib.parse.urlencode(params)}"

    headers = {
        "apikey": clean_key,
        "Authorization": f"Bearer {clean_key}",
        "Content-Type": "application/json",
        "Prefer": prefer,
    }
    body_bytes = json.dumps(json_body).encode("utf-8") if json_body is not None else None
    req = urllib.request.Request(base_url, data=body_bytes, headers=headers, method=method)

    orig_getaddrinfo = socket.getaddrinfo

    def _ipv4_only(host, port, family=0, type=0, proto=0, flags=0):
        return orig_getaddrinfo(host, port, socket.AF_INET, type, proto, flags)

    socket.getaddrinfo = _ipv4_only
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else []
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="ignore")
        raise Exception(f"HTTP {e.code}: {err_body}")
    except Exception as ex:
        raise Exception(f"URL=[{clean_url}] ERR=[{repr(ex)}]")
    finally:
        socket.getaddrinfo = orig_getaddrinfo


async def _sb_request(
    method: str,
    path: str,
    params: Optional[Dict[str, str]] = None,
    json_body: Optional[Dict[str, Any]] = None,
    prefer: str = "return=representation",
) -> Any:
    return await asyncio.to_thread(_sync_sb_request, method, path, params, json_body, prefer)


async def _broadcast_urgent_push(
    alert_title: str,
    alert_body: str,
    tab: str = "F7",
    focus_id: str = "",
    error_log: Optional[List[str]] = None,
) -> int:
    return await send_cha_alert(
        title=alert_title,
        body=alert_body,
        tab=tab,
        focus_id=focus_id,
        sb_async_fn=_sb_request,
        sb_sync_fn=_sync_sb_request,
        burn_tracker_fn=track_api_burn,
        diagnostics=error_log,
    )
async def fetch_single_stock(client: httpx.AsyncClient, raw_sym: str) -> Optional[Dict[str, Any]]:
    sym = raw_sym.replace(".NS", "").strip().upper()
    try:
        y_url = f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}.NS?range=1y&interval=1d"
        yr = await client.get(y_url)
        if yr.status_code != 200:
            return None
        res = yr.json()["chart"]["result"][0]
        closes = [c for c in res["indicators"]["quote"][0]["close"] if c is not None]
        highs = [h for h in res["indicators"]["quote"][0]["high"] if h is not None]
        if not closes:
            return None

        curr_price = float(closes[-1])
        high_52w = float(max(highs)) if highs else curr_price
        dma_200 = float(sum(closes[-200:]) / len(closes[-200:]))
        dma_50 = float(sum(closes[-50:]) / len(closes[-50:]))

        sr = None
        soup = None
        ratios: Dict[str, float] = {}
        try:
            sr = await client.get(f"https://www.screener.in/company/{sym}/consolidated/")
            if sr.status_code == 200:
                soup = BeautifulSoup(sr.text, "html.parser")
                ratios = _parse_top_ratios(soup)
        except Exception:
            pass

        if ratios.get("Market Cap", 0.0) <= 0.0:
            try:
                sr_standalone = await client.get(f"https://www.screener.in/company/{sym}/")
                if sr_standalone.status_code == 200:
                    soup = BeautifulSoup(sr_standalone.text, "html.parser")
                    ratios = _parse_top_ratios(soup)
            except Exception:
                pass

        # Agar Screener.in rate-limit/timeout de, tab bhi stock DROP mat karo — Yahoo data ke saath return karo
        # Agar Screener.in rate-limit/block ho, to Yahoo Finance se fundamentals pull karo
        if not soup:
            mcap_cr = 0.0
            pe = 0.0
            roce = 0.0
            de_ratio = 0.0
            opm = 0.0
            cfo = 0.0
            pat = 0.0
            sales_g = 0.0
            prof_g = 0.0
            peg = 9.9
            promoter_pct = 0.0
            about_text = f"{sym} (Live data via Yahoo Finance)"

            try:
                import yfinance as yf
                info = await asyncio.to_thread(lambda: yf.Ticker(f"{sym}.NS").info or {})
                mcap_cr = round((info.get("marketCap") or 0) / 1e7, 2)
                pe = round(float(info.get("trailingPE") or info.get("forwardPE") or 0), 2)
                # Yahoo mein ROE milta hai (ROCE approx ke liye use kar rahe hain jab Screener down ho)
                roce = round(float(info.get("returnOnEquity") or 0) * 100, 2)
                de_ratio = round(float(info.get("debtToEquity") or 0) / 100, 2)
                opm = round(float(info.get("operatingMargins") or 0) * 100, 2)
                cfo = round(float(info.get("operatingCashflow") or 0) / 1e7, 2)
                pat = round(float(info.get("netIncomeToCommon") or 0) / 1e7, 2)
                sales_g = round(float(info.get("revenueGrowth") or 0) * 100, 2)
                prof_g = round(float(info.get("earningsGrowth") or 0) * 100, 2)
                promoter_pct = round(float(info.get("heldPercentInsiders") or 0) * 100, 2)
                peg_raw = info.get("pegRatio")
                peg = round(float(peg_raw), 2) if peg_raw else (round(pe / prof_g, 2) if (pe > 0 and prof_g > 0) else 9.9)
                if info.get("longBusinessSummary"):
                    about_text = str(info.get("longBusinessSummary"))[:450]
            except Exception as yf_err:
                about_text = f"{sym} | YF_ERR: {repr(yf_err)}"

            return {
                "symbol": sym,
                "market_cap_cr": mcap_cr,
                "roce": roce,
                "roce_3y_avg": roce,
                "debt_to_equity": de_ratio,
                "promoter_pledge_pct": 0.0,
                "promoter_holding_pct": promoter_pct,
                "yoy_sales_growth": sales_g,
                "yoy_profit_growth": prof_g,
                "opm": opm,
                "cfo_last_year": cfo,
                "pat_last_year": pat,
                "other_income": 0.0,
                "pbt": 1.0,
                "pe": pe,
                "peg": peg,
                "current_price": round(curr_price, 2),
                "high_52w": round(high_52w, 2),
                "dma_200": round(dma_200, 2),
                "dma_50": round(dma_50, 2),
                "about": about_text,
            }

        about_el = soup.select_one(".company-profile .about p") or soup.select_one("#company-profile p")
        about_text = re.sub(r"\s+", " ", about_el.get_text(" ", strip=True)).strip() if about_el else ""

        mcap_cr = ratios.get("Market Cap", 0.0)
        pe = ratios.get("Stock P/E", 0.0)
        roce = ratios.get("ROCE", 0.0)
        direct_peg = ratios.get("PEG Ratio", 0.0)
        de_ratio = ratios.get("Debt to equity", 0.0)

        sales_g, prof_g, opm, cfo, pat, other_inc, pbt, promoter_pct, pledge_pct = (
            0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0
        )

        for tbl in soup.select("table.ranges-table"):
            heading = tbl.find("th").get_text(strip=True) if tbl.find("th") else ""
            rows_map = {}
            for tr in tbl.select("tr"):
                tds = [td.get_text(strip=True) for td in tr.select("td")]
                if len(tds) == 2:
                    rows_map[tds[0].upper()] = _num(tds[1])
            picked = next((v for k, v in rows_map.items() if "TTM" in k or "TRAILING" in k), None)
            if picked is None:
                picked = next((v for k, v in rows_map.items() if "3 YEAR" in k), 0.0)
            if "Sales Growth" in heading:
                sales_g = picked
            elif "Profit Growth" in heading:
                prof_g = picked
        for sec_id, target in [("profit-loss", "pl"), ("cash-flow", "cf"), ("shareholding", "sh")]:
            sec = soup.select_one(f"section#{sec_id} table")
            if not sec:
                continue
            for tr in sec.select("tbody tr"):
                cells = [c.get_text(strip=True) for c in tr.select("td")]
                if len(cells) < 2:
                    continue
                label = cells[0].lower()
                non_empty = [c for c in cells[1:] if c.strip()]
                last_val = _num(non_empty[-1]) if non_empty else 0.0

                if target == "pl":
                    if "opm %" in label or "financing margin %" in label:
                        opm = last_val
                    elif "other income" in label:
                        other_inc = last_val
                    elif "profit before tax" in label:
                        pbt = last_val
                    elif "net profit" in label:
                        pat = last_val
                elif target == "cf" and "cash from operating activity" in label:
                    cfo = last_val
                elif target == "sh":
                    if "promoters" in label:
                        promoter_pct = last_val
                    elif "pledged" in label:
                        pledge_pct = last_val

        peg = round(direct_peg, 2) if direct_peg > 0 else (round(pe / prof_g, 2) if (pe > 0 and prof_g > 0) else 9.9)

        return {
            "symbol": sym,
            "market_cap_cr": mcap_cr,
            "roce": roce,
            "roce_3y_avg": roce,
            "debt_to_equity": de_ratio,
            "promoter_pledge_pct": pledge_pct,
            "promoter_holding_pct": promoter_pct,
            "yoy_sales_growth": sales_g,
            "yoy_profit_growth": prof_g,
            "opm": opm,
            "cfo_last_year": cfo,
            "pat_last_year": pat,
            "other_income": other_inc,
            "pbt": pbt if pbt != 0 else 1.0,
            "pe": pe,
            "peg": peg,
            "current_price": round(curr_price, 2),
            "high_52w": round(high_52w, 2),
            "dma_200": round(dma_200, 2),
            "dma_50": round(dma_50, 2),
            "about": about_text[:450],
        }
    except Exception:
        return None


async def fetch_live_nse_universe(symbols: List[str]) -> List[Dict[str, Any]]:
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
    }
    sem = asyncio.Semaphore(1)

    async def _bounded_fetch(client: httpx.AsyncClient, s: str):
        async with sem:
            res = await fetch_single_stock(client, s)
            await asyncio.sleep(1.2)
            return res

    async with httpx.AsyncClient(timeout=15.0, headers=headers, follow_redirects=True, http2=False) as client:
        tasks = [_bounded_fetch(client, s) for s in symbols]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        return [r for r in results if isinstance(r, dict)]


async def _get_live_stock_snapshot(symbol: str) -> Dict[str, Any]:
    try:
        rows = await fetch_live_nse_universe([symbol])
        if not rows:
            return {}
        stock = rows[0]
        base_audit = evaluate_context_aware_stock(stock)
        full_audit = await run_tier3_gemini_context_audit(stock, base_audit)
        stock["context_audit"] = full_audit
        stock["tier3_passed"] = full_audit.get("passed", False)
        stock["tier3_score"] = full_audit.get("score", 0)
        stock["tier3_reason"] = full_audit.get("tier3_reason") or "; ".join(full_audit.get("exceptions") or [])
        return stock
    except Exception:
        return {}

# ==========================================
# PHASE 2: 3-TIER CONTEXT-AWARE SCORING ENGINE
# ==========================================
def evaluate_context_aware_stock(row: Dict[str, Any]) -> Dict[str, Any]:
    mcap = float(row.get("market_cap_cr") or 0)
    roce = float(row.get("roce") or 0)
    de = float(row.get("debt_to_equity") or 0)
    pledge = float(row.get("promoter_pledge_pct") or 0)
    sales_g = float(row.get("yoy_sales_growth") or 0)
    prof_g = float(row.get("yoy_profit_growth") or 0)
    opm = float(row.get("opm") or 0)
    cfo = float(row.get("cfo_last_year") or 0)
    pat = float(row.get("pat_last_year") or 0)
    pe = float(row.get("pe") or 0)
    peg = float(row.get("peg") or 9.9)
    cmp = float(row.get("current_price") or 0)
    dma200 = float(row.get("dma_200") or 0)
    dma50 = float(row.get("dma_50") or 0)

    # Tier 1 Knockouts (Calibrated for Base-Building Compounders)
    if mcap < 2000:
        return {"passed": False, "score": 0, "reason": "Micro-cap < ₹2,000 Cr"}
    if sales_g < 10 and prof_g < 10:
        return {"passed": False, "score": 0, "reason": "Kinetic Momentum < 10%"}

    above_200 = cmp >= dma200
    turnaround_200 = (dma200 > 0) and (cmp >= dma200 * 0.85) and (cmp >= dma50 * 0.96)
    if not (above_200 or turnaround_200):
        return {"passed": False, "score": 0, "reason": "Deep Downtrend (>15% below 200-DMA)"}
    # Tier 2 Weighted Scorecard (100 Points)
    score = 0
    exceptions: List[str] = []

    # 1. Market Cap (Up to ₹1,00,000 Cr if high growth)
    if 5000 <= mcap <= 35000:
        score += 15
    elif 35000 < mcap <= 100000 and prof_g >= 25:
        score += 12
        exceptions.append(f"Large-Compounder Exception (MCap ₹{int(mcap)} Cr backed by {prof_g}% PAT growth)")
    elif 2500 <= mcap < 5000:
        score += 10

    # 2. ROCE & OPM (20 pts)
    if roce >= 20 and opm >= 12:
        score += 20
    elif roce >= 16:
        score += 12

    # 3. Promoter Pledge (15 pts — Contextual flag if 0.1% - 15%)
    if pledge == 0:
        score += 15
    elif 0 < pledge <= 15:
        score += 6
        exceptions.append(f"Promoter Pledge {pled}% — Requires Gemini Capex/Collateral Reason Audit")

    # 4. Cash Conversion CFO/PAT (15 pts)
    cfo_pat = (cfo / pat) if pat > 0 else 0
    if cfo_pat >= 0.70:
        score += 15
    elif cfo_pat >= 0.45 and sales_g >= 20:
        score += 7
        exceptions.append(f"CFO/PAT {round(cfo_pat, 2)} — Working Capital Expansion on {sales_g}% Sales Growth")

    # 5. Valuation P/E & PEG (20 pts)
    if 0 < pe <= 38 and peg <= 1.5:
        score += 20
    elif peg <= 1.6:
        score += 13
    elif 0 < pe <= 45:
        score += 8

    # 6. Balance Sheet D/E (15 pts)
    if de <= 0.5:
        score += 15
    elif de <= 0.9:
        score += 8

    if turnaround_200 and not above_200:
        exceptions.append("50-DMA Turnaround Breakout within 7% of 200-DMA")

    return {
        "passed": score >= 60,
        "score": score,
        "exceptions": exceptions,
        "cfo_pat_ratio": round(cfo_pat, 2),
    }

async def run_tier3_gemini_context_audit(row: Dict[str, Any], base_audit: Dict[str, Any]) -> Dict[str, Any]:
    """Tier-3 AI Reason Audit: Evaluates Promoter Pledge & CFO/PAT exceptions via SambaNova / Groq."""
    exceptions = base_audit.get("exceptions") or []
    has_ai_key = bool((os.getenv("SAMBANOVA_API_KEY") or os.getenv("GROQ_API_KEY") or "").strip())
    if not exceptions or not has_ai_key:
        return {**base_audit, "tier3_verdict": "SKIPPED_CLEAN" if not exceptions else "NO_API_KEY"}
    prompt = (
        f"You are an Indian Equity Forensic Auditor. Stock: {row.get('symbol')}, "
        f"MCap: ₹{row.get('market_cap_cr')} Cr, ROCE: {row.get('roce')}%, "
        f"Sales Growth: {row.get('yoy_sales_growth')}%, Profit Growth: {row.get('yoy_profit_growth')}%, "
        f"Pledge: {row.get('promoter_pledge_pct')}%, CFO/PAT: {base_audit.get('cfo_pat_ratio')}. "
        f"Flagged Exceptions: {'; '.join(exceptions)}. "
        "Decide if these exceptions are benign growth/working-capital/capex-backed (PASS) or forensic red flags (FAIL). "
        'Reply ONLY in strict JSON: {"verdict":"PASS" or "FAIL","bonus_pts":0 to 10,"reason":"one crisp line"}'
    )
    try:
        track_api_burn("gemini", 450)
        res_obj = await triage_news(f"Forensic Audit: {row.get('symbol')}", prompt)
        raw_txt = json.dumps(res_obj) if isinstance(res_obj, dict) else str(res_obj)
        is_fail = "FAIL" in raw_txt.upper() and "PASS" not in raw_txt.upper()
        verdict = "FAIL" if is_fail else "PASS"
        bonus = -10 if is_fail else 6
        new_score = max(0, min(100, base_audit["score"] + bonus))
        reason_line = (res_obj.get("reason") or res_obj.get("summary") or res_obj.get("impact") or "Verified growth/working-capital context") if isinstance(res_obj, dict) else raw_txt[:120]
        return {
            **base_audit,
            "score": new_score,
            "passed": new_score >= 60 and verdict == "PASS",
            "tier3_verdict": verdict,
            "tier3_reason": str(reason_line)[:140],
        }
    except Exception as e:
        return {**base_audit, "tier3_verdict": "FALLBACK", "tier3_reason": str(e)}


# ==========================================
# PHASE 3: INDIA VIX, FII/DII & SECTOR ROTATION ENGINE
# ==========================================
async def fetch_market_regime_and_sectors() -> Dict[str, Any]:
    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36"}
    vix_data = {"value": 0.0, "change_pct": 0.0, "regime": "NORMAL", "panic_buy_signal": False}
    sector_matrix: List[Dict[str, Any]] = []

    async with httpx.AsyncClient(timeout=8.0, headers=headers, follow_redirects=True, http2=False) as client:
        # 1. India VIX
        try:
            vr = await client.get("https://query1.finance.yahoo.com/v8/finance/chart/%5EINDIAVIX?range=5d&interval=1d")
            if vr.status_code == 200:
                v_closes = [c for c in vr.json()["chart"]["result"][0]["indicators"]["quote"][0]["close"] if c is not None]
                if len(v_closes) >= 2:
                    curr_vix = float(v_closes[-1])
                    prev_vix = float(v_closes[-2])
                    chg = ((curr_vix - prev_vix) / prev_vix * 100.0) if prev_vix > 0 else 0.0
                    is_panic = curr_vix >= 18.0 or chg >= 12.0
                    vix_data = {
                        "value": round(curr_vix, 2),
                        "change_pct": round(chg, 2),
                        "regime": "PANIC_OPPORTUNITY" if is_panic else ("ELEVATED" if curr_vix >= 15.0 else "CALM_TRENDING"),
                        "panic_buy_signal": is_panic,
                    }
        except Exception:
            pass

        # 2. 7-Timeframe Sector Rotation Matrix (1D, 1W, 1M, 3M, 6M, 1Y, 3Y)
        async def _fetch_sector(name: str, ticker: str):
            try:
                encoded = urllib.parse.quote(ticker)
                sr = await client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{encoded}?range=3y&interval=1d")
                if sr.status_code != 200:
                    return None
                closes = [c for c in sr.json()["chart"]["result"][0]["indicators"]["quote"][0]["close"] if c is not None]
                if len(closes) < 10:
                    return None
                curr = float(closes[-1])

                def _ret(days_back: int) -> float:
                    idx = max(0, len(closes) - 1 - days_back)
                    base = float(closes[idx])
                    return round(((curr - base) / base * 100.0), 2) if base > 0 else 0.0

                return {
                    "sector": name,
                    "cmp": round(curr, 2),
                    "1D": _ret(1),
                    "1W": _ret(5),
                    "1M": _ret(21),
                    "3M": _ret(63),
                    "6M": _ret(126),
                    "1Y": _ret(252),
                    "3Y": _ret(750),
                }
            except Exception:
                return None

        sec_results = await asyncio.gather(*[_fetch_sector(k, v) for k, v in SECTOR_INDICES.items()])
        sector_matrix = [s for s in sec_results if s is not None]

    # 3. Auto-fetch EOD FII/DII Cash Flow (NSE Official API -> Supabase Latest Valid Trading Day)
    fii_dii_latest = {
        "flow_date": "",
        "date": "",
        "fii_net_cr": 0.0,
        "dii_net_cr": 0.0,
        "source": "Awaiting NSE EOD",
    }

    # Tier A: NSE India Official API (strictly uses exact date from NSE payload)
    try:
        nse_headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "en-US,en;q=0.9",
            "Referer": "https://www.nseindia.com/reports/fii-dii",
        }
        async with httpx.AsyncClient(timeout=8.0, headers=nse_headers, follow_redirects=True) as nse_cli:
            await nse_cli.get("https://www.nseindia.com")
            fr = await nse_cli.get("https://www.nseindia.com/api/fiidiiTradeReact")
            if fr.status_code == 200 and fr.text.strip().startswith("["):
                items = fr.json()
                fii_val, dii_val, raw_date = 0.0, 0.0, ""
                for row in items:
                    cat = str(row.get("category") or "").upper()
                    net = _num(str(row.get("netValue") or "0"))
                    if not raw_date and row.get("date"):
                        raw_date = str(row.get("date")).strip()
                    if "FII" in cat or "FPI" in cat:
                        fii_val = net
                    elif "DII" in cat:
                        dii_val = net

                if raw_date and (fii_val != 0.0 or dii_val != 0.0):
                    parsed_dt = datetime.strptime(raw_date, "%d-%b-%Y").strftime("%Y-%m-%d")
                    fii_dii_latest = {
                        "flow_date": parsed_dt,
                        "date": parsed_dt,
                        "fii_net_cr": round(fii_val, 2),
                        "dii_net_cr": round(dii_val, 2),
                        "source": "NSE_OFFICIAL",
                    }
    except Exception:
        pass

    # Persist ONLY official NSE data (with its exact trading date), else load last valid trading day from Supabase
    if fii_dii_latest["source"] == "NSE_OFFICIAL" and fii_dii_latest["date"]:
        try:
            await _sb_request(
                "POST",
                "institutional_flows",
                params={"on_conflict": "flow_date"},
                json_body={
                    "flow_date": fii_dii_latest["date"],
                    "fii_net_cr": fii_dii_latest["fii_net_cr"],
                    "dii_net_cr": fii_dii_latest["dii_net_cr"],
                },
                prefer="resolution=merge-duplicates,return=minimal",
            )
        except Exception:
            pass
    else:
        try:
            rows = await _sb_request(
                "GET",
                "institutional_flows",
                params={
                    "select": "*",
                    "or": "(fii_net_cr.neq.0,dii_net_cr.neq.0)",
                    "order": "flow_date.desc",
                    "limit": "1",
                },
            )
            if rows:
                fii_dii_latest = {
                    **rows[0],
                    "date": rows[0].get("flow_date"),
                    "source": "LAST_TRADING_DAY_DB",
                }
        except Exception:
            pass

    return {
        "india_vix": vix_data,
        "fii_dii": fii_dii_latest,
        "sector_matrix": sector_matrix,
        "updated_at_ist": datetime.now(IST).strftime("%d %b %Y, %I:%M %p IST"),
    }
# ==========================================
# PHASE 1: GOOGLE AUTHENTICATOR (/admin) CONTROL PANEL
# ==========================================
def _make_session_token() -> str:
    day_bucket = datetime.now(IST).strftime("%Y-%m-%d")
    return hmac.new(ADMIN_TOTP_SECRET.encode(), day_bucket.encode(), hashlib.sha256).hexdigest()


def _is_admin_authenticated(request: Request) -> bool:
    cookie_val = request.cookies.get("cha_admin_session", "")
    return hmac.compare_digest(cookie_val, _make_session_token())


@app.get("/admin", response_class=HTMLResponse)
@app.get("/api/admin", response_class=HTMLResponse)
async def quant_admin_panel(request: Request, err: str = ""):
    if not _is_admin_authenticated(request):
        error_html = f'<div style="color:#f87171;margin-bottom:12px;font-size:13px;">⚠ {err}</div>' if err else ""
        return f"""
        <!DOCTYPE html>
        <html>
        <head>
          <title>Cha-AI Quant Engine | Admin Lock</title>
          <meta name="viewport" content="width=device-width, initial-scale=1" />
        </head>
        <body style="background:#05080f;color:#e2e8f0;font-family:monospace;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
          <form method="post" action="/admin/auth" style="background:#0b1120;border:1px solid #1e293b;padding:28px;border-radius:12px;width:320px;box-shadow:0 10px 30px rgba(0,0,0,0.6);">
            <div style="color:#10b981;font-weight:700;letter-spacing:1px;font-size:14px;">CHA-AI QUANT ENGINE</div>
            <div style="color:#64748b;font-size:11px;margin-bottom:18px;">GOOGLE AUTHENTICATOR (TOTP) GATE</div>
            {error_html}
            <input type="text" name="code" inputmode="numeric" pattern="[0-9]{{6}}" maxlength="6" placeholder="000000" required autofocus
              style="width:100%;box-sizing:border-box;padding:12px;font-size:22px;letter-spacing:8px;text-align:center;background:#05080f;border:1px solid #334155;color:#10b981;border-radius:8px;margin-bottom:14px;" />
            <button type="submit" style="width:100%;padding:11px;background:#10b981;color:#05080f;font-weight:800;border:none;border-radius:8px;cursor:pointer;letter-spacing:1px;">
              UNLOCK COMMAND CENTER
            </button>
          </form>
        </body>
        </html>
        """

    est_cost_inr = round((API_BURN_STATS["gemini_tokens_est"] * 0.000008) + (API_BURN_STATS["grok_tokens_est"] * 0.00004), 2)
    fcm_count = 0
    alerts_count = 0
    portfolio_rows_html = "<tr><td colspan='4' style='color:#64748b;'>No open positions in pms_positions</td></tr>"

    try:
        tok_rows = await _sb_request("GET", "fcm_tokens", params={"select": "token"})
        fcm_count = len(tok_rows or [])
        al_rows = await _sb_request("GET", "cio_alerts", params={"select": "id"})
        alerts_count = len(al_rows or [])
        pf_rows = await _sb_request("GET", "pms_positions", params={"select": "*", "status": "eq.OPEN"})
        if pf_rows:
            portfolio_rows_html = "".join([
                f"<tr><td><b>{r.get('symbol','-')}</b></td><td>{r.get('quantity','-')}</td><td>₹{r.get('avg_buy_price','-')}</td><td>SL: ₹{r.get('stop_loss','-')} | TGT: ₹{r.get('target_price','-')}</td></tr>"
                for r in pf_rows
            ])
    except Exception as e:
        portfolio_rows_html = f"<tr><td colspan='4' style='color:#f87171;'>DB Read Error: {str(e)}</td></tr>"

    return f"""
    <!DOCTYPE html>
    <html>
    <head>
      <title>Cha-AI Quant Engine | Command Center</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <style>
        body {{ background:#05080f; color:#e2e8f0; font-family:monospace; margin:0; padding:16px; }}
        .grid {{ display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:12px; margin-bottom:18px; }}
        .card {{ background:#0b1120; border:1px solid #1e293b; border-radius:10px; padding:14px; }}
        .label {{ color:#64748b; font-size:11px; text-transform:uppercase; }}
        .val {{ color:#10b981; font-size:22px; font-weight:700; margin-top:4px; }}
        table {{ width:100%; border-collapse:collapse; font-size:12px; }}
        th, td {{ text-align:left; padding:8px; border-bottom:1px solid #1e293b; }}
        th {{ color:#94a3b8; }}
        .btn {{ background:#1e293b; color:#e2e8f0; border:1px solid #334155; padding:8px 12px; border-radius:6px; cursor:pointer; font-family:monospace; font-size:12px; }}
        .btn-green {{ background:#10b981; color:#05080f; font-weight:700; border:none; }}
      </style>
    </head>
    <body>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
        <div>
          <div style="color:#10b981;font-size:16px;font-weight:800;">CHA-AI QUANT ENGINE // ADMIN TELEMETRY</div>
          <div style="color:#64748b;font-size:11px;">PRIVATE DESK MONITOR • DATE: {API_BURN_STATS['date']} • LAST SCAN: {API_BURN_STATS['last_scan_at']}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-green" onclick="triggerEndpoint('/admin/test-push/f7', 'POST')">🔔 TEST [F7] CIO ALERT</button>
          <button class="btn btn-green" onclick="triggerEndpoint('/admin/test-push/f8-vix', 'POST')">🌅 TEST [F8] VIX/SECTOR</button>
          <button class="btn btn-green" onclick="triggerEndpoint('/admin/test-push/f8-fiidii', 'POST')">📊 TEST [F8] FII/DII</button>
          <button class="btn" onclick="triggerEndpoint('/news/auto-pulse?force=true', 'POST')">⚡ FORCE PULSE</button>
          <button class="btn" onclick="location.reload()">↻ REFRESH</button>
          <a href="/admin/logout" class="btn" style="text-decoration:none;">🔒 LOCK</a>
        </div>
      </div>

      <div id="action-msg" style="color:#38bdf8;font-size:12px;margin-bottom:10px;"></div>

      <div class="grid">
        <div class="card">
          <div class="label">SambaNova Stage-1 Calls</div>
          <div class="val">{API_BURN_STATS['gemini_calls']} <span style="font-size:12px;color:#94a3b8;">({API_BURN_STATS['gemini_tokens_est']} tok)</span></div>
        </div>
        <div class="card">
          <div class="label">Groq Stage-2 CIO Calls</div>
          <div class="val">{API_BURN_STATS['grok_calls']} <span style="font-size:12px;color:#94a3b8;">({API_BURN_STATS['grok_tokens_est']} tok)</span></div>
        </div>
        <div class="card">
          <div class="label">Est. Daily AI Burn</div>
          <div class="val">₹{est_cost_inr}</div>
        </div>
        <div class="card">
          <div class="label">FCM Push / Registered Devices</div>
          <div class="val">{API_BURN_STATS['fcm_pushes']} <span style="font-size:12px;color:#94a3b8;">/ {fcm_count} dev</span></div>
        </div>
      </div>

      <div class="card" style="margin-bottom:18px;">
        <div class="label" style="margin-bottom:8px;">ALL CONNECTED APIs & INFRASTRUCTURE INVENTORY (11 SERVICES)</div>
        <table>
          <thead>
            <tr>
              <th>API / SERVICE</th>
              <th>CATEGORY & ROLE</th>
              <th>VERCEL ENV KEY</th>
              <th>STATUS</th>
              <th>DAILY LIMIT / TELEMETRY</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><b>SambaNova Llama-3.3-70B</b></td>
              <td>AI • Stage-1 Forensic & News Triage</td>
              <td><code>SAMBANOVA_API_KEY</code></td>
              <td><span style="color:{'#10b981' if os.getenv('SAMBANOVA_API_KEY') else '#f87171'};">{'LOADED' if os.getenv('SAMBANOVA_API_KEY') else 'MISSING'}</span></td>
              <td>{API_BURN_STATS['gemini_calls']} calls ({API_BURN_STATS['gemini_tokens_est']} tok)</td>
            </tr>
            <tr>
              <td><b>Groq Cloud (Llama/CIO)</b></td>
              <td>AI • Fast Stage-2 CIO Triage</td>
              <td><code>GROQ_API_KEY</code></td>
              <td><span style="color:{'#10b981' if os.getenv('GROQ_API_KEY') else '#f87171'};">{'LOADED' if os.getenv('GROQ_API_KEY') else 'MISSING'}</span></td>
              <td>{API_BURN_STATS['grok_calls']} calls ({API_BURN_STATS['grok_tokens_est']} tok)</td>
            </tr>
            <tr>
              <td><b>xAI Grok</b></td>
              <td>AI • Deep Verdict & Target Sizing</td>
              <td><code>XAI_API_KEY</code></td>
              <td><span style="color:{'#10b981' if os.getenv('XAI_API_KEY') else '#f87171'};">{'LOADED' if os.getenv('XAI_API_KEY') else 'MISSING'}</span></td>
              <td>Paired with CIO Engine</td>
            </tr>
            <tr>
              <td><b>NewsData.io API</b></td>
              <td>News • Live Indian Business Headlines</td>
              <td><code>NEWSDATA_API_KEY</code></td>
              <td><span style="color:{'#10b981' if os.getenv('NEWSDATA_API_KEY') else '#f87171'};">{'LOADED' if os.getenv('NEWSDATA_API_KEY') else 'MISSING'}</span></td>
              <td>200 credits/day free tier • {API_BURN_STATS['scans_run']} pulses</td>
            </tr>
            <tr>
              <td><b>GNews API</b></td>
              <td>News • Global & NSE/BSE Feed</td>
              <td><code>GNEWS_API_KEY</code></td>
              <td><span style="color:{'#10b981' if (os.getenv('GNEWS_API_KEY') and len(os.getenv('GNEWS_API_KEY', '').strip()) >= 16) else '#f59e0b'};">{'LOADED' if (os.getenv('GNEWS_API_KEY') and len(os.getenv('GNEWS_API_KEY', '').strip()) >= 16) else 'CHECK KEY'}</span></td>
              <td>100 req/day free tier • {API_BURN_STATS['scans_run']} pulses</td>
            </tr>
            <tr>
              <td><b>Marketaux API</b></td>
              <td>News • Entity & Sentiment Feed</td>
              <td><code>MARKETAUX_API_KEY</code></td>
              <td><span style="color:{'#10b981' if os.getenv('MARKETAUX_API_KEY') else '#f87171'};">{'LOADED' if os.getenv('MARKETAUX_API_KEY') else 'MISSING'}</span></td>
              <td>100 req/day free tier • {API_BURN_STATS['scans_run']} pulses</td>
            </tr>
            <tr>
              <td><b>Firebase FCM Admin</b></td>
              <td>Push • Android Lock-Screen Urgent Alert</td>
              <td><code>FIREBASE_SERVICE_ACCOUNT_JSON</code></td>
              <td><span style="color:{'#10b981' if fcm_messaging else '#f87171'};">{'ARMED' if fcm_messaging else 'MISSING'}</span></td>
              <td>Unlimited Free • {API_BURN_STATS['fcm_pushes']} sent ({fcm_count} dev)</td>
            </tr>
            <tr>
              <td><b>Web Push (VAPID)</b></td>
              <td>Push • Browser / PWA Notifications</td>
              <td><code>VAPID_PUBLIC / PRIVATE_KEY</code></td>
              <td><span style="color:{'#10b981' if os.getenv('VAPID_PUBLIC_KEY') else '#f87171'};">{'LOADED' if os.getenv('VAPID_PUBLIC_KEY') else 'MISSING'}</span></td>
              <td>Unlimited Free • Synced</td>
            </tr>
            <tr>
              <td><b>Supabase Database</b></td>
              <td>DB • PMS Ledger, Alerts & Sync State</td>
              <td><code>SUPABASE_URL & SERVICE_ROLE</code></td>
              <td><span style="color:{'#10b981' if settings.SUPABASE_SERVICE_ROLE_KEY else '#f87171'};">{'CONNECTED' if settings.SUPABASE_SERVICE_ROLE_KEY else 'MISSING'}</span></td>
              <td>{alerts_count} unread alerts</td>
            </tr>
            <tr>
              <td><b>Yahoo Finance & Screener</b></td>
              <td>Quant • Live CMP, 200-DMA, VIX, Sectors</td>
              <td>Public Endpoints (No Key)</td>
              <td><span style="color:#10b981;">ACTIVE (FREE)</span></td>
              <td>Real-time on demand</td>
            </tr>
            <tr>
              <td><b>Cron & TOTP Security</b></td>
              <td>Security • Background Cron & 2FA Gate</td>
              <td><code>CRON_SECRET / ADMIN_TOTP_SECRET</code></td>
              <td><span style="color:{'#10b981' if os.getenv('CRON_SECRET') else '#f59e0b'};">{'SECURED' if os.getenv('CRON_SECRET') else 'PARTIAL'}</span></td>
              <td>Last scan: {API_BURN_STATS['last_scan_at']}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="card">
        <div class="label" style="margin-bottom:8px;">/portfolio — Active PMS Ledger</div>
        <table>
          <thead><tr><th>SYMBOL</th><th>QTY</th><th>AVG ENTRY</th><th>RISK LEVELS</th></tr></thead>
          <tbody>{portfolio_rows_html}</tbody>
        </table>
      </div>

      <script>
        async function triggerEndpoint(path, method) {{
          const box = document.getElementById('action-msg');
          box.innerText = 'Executing ' + path + '...';
          try {{
            const res = await fetch(path, {{ method }});
            const txt = await res.text();
            box.innerText = 'Response (' + res.status + '): ' + txt.slice(0, 140);
          }} catch (e) {{
            box.innerText = 'Error: ' + e.message;
          }}
        }}
      </script>
    </body>
    </html>
    """


@app.post("/admin/auth")
@app.post("/api/admin/auth")
async def quant_admin_auth(request: Request):
    try:
        raw_body = (await request.body()).decode("utf-8", errors="ignore")
        parsed = urllib.parse.parse_qs(raw_body)
        code = (parsed.get("code", [""])[0] or "").strip()
        if not code and raw_body.startswith("{"):
            code = str(json.loads(raw_body).get("code", "")).strip()

        totp = pyotp.TOTP(ADMIN_TOTP_SECRET)
        if code and totp.verify(code, valid_window=2):
            resp = HTMLResponse(status_code=303, headers={"Location": "/admin"})
            resp.set_cookie(
                key="cha_admin_session",
                value=_make_session_token(),
                httponly=True,
                secure=True,
                samesite="lax",
                max_age=43200,
            )
            return resp
        return HTMLResponse(status_code=303, headers={"Location": "/admin?err=Invalid+or+expired+6-digit+code"})
    except Exception as ex:
        err_msg = urllib.parse.quote_plus(f"Auth Error: {str(ex)}")
        return HTMLResponse(status_code=303, headers={"Location": f"/admin?err={err_msg}"})



@app.get("/admin/logout")
@app.get("/api/admin/logout")
async def quant_admin_logout():
    resp = HTMLResponse(status_code=303, headers={"Location": "/admin"})
    resp.delete_cookie("cha_admin_session")
    return resp

import time
import requests

_REL_PERF_CACHE = {"ts": 0.0, "data": {}}

@app.post("/portfolio/relative-performance")
def portfolio_relative_performance(payload: dict):
    symbols = [str(s).strip().upper() for s in payload.get("symbols", []) if str(s).strip()]
    benchmarks = {"NIFTY_50": "^NSEI", "SENSEX": "^BSESN"}
    periods = {
        "1W": 5, "1M": 21, "3M": 63, "6M": 126,
        "1Y": 252, "3Y": 756, "5Y": 1260,
    }
    debug = {}
    now = time.time()
    session = requests.Session()
    session.headers.update({
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "application/json",
    })

    def fetch_closes(ticker_sym: str):
        cached = _REL_PERF_CACHE["data"].get(ticker_sym)
        if cached and (now - cached["ts"] < 43200):  # 12h cache
            return cached["closes"]

        try:
            url = f"https://query1.finance.yahoo.com/v8/finance/chart/{ticker_sym}?range=5y&interval=1d"
            r = session.get(url, timeout=10)
            if r.status_code != 200:
                debug[ticker_sym] = f"http_{r.status_code}"
                return []
            res = r.json().get("chart", {}).get("result", [])
            if not res:
                debug[ticker_sym] = "no_result"
                return []
            raw_closes = res[0].get("indicators", {}).get("quote", [{}])[0].get("close", [])
            closes = [float(c) for c in raw_closes if c is not None]
            if closes:
                _REL_PERF_CACHE["data"][ticker_sym] = {"ts": now, "closes": closes}
            else:
                debug[ticker_sym] = "empty_closes"
            return closes
        except Exception as e:
            debug[ticker_sym] = str(e)
            return []

    def calc_returns(ticker_sym: str):
        closes = fetch_closes(ticker_sym)
        if not closes:
            return {}
        last = closes[-1]
        out = {}
        for label, bars in periods.items():
            if len(closes) > bars:
                prev = closes[-(bars + 1)]
                out[label] = round(((last - prev) / prev) * 100, 2) if prev > 0 else 0.0
            else:
                out[label] = None
        return out

    bench_data = {name: calc_returns(tk) for name, tk in benchmarks.items()}
    stock_rows = []
    for sym in symbols:
        yf_sym = sym if sym.endswith(".NS") or sym.endswith(".BO") else f"{sym}.NS"
        stock_rows.append({"symbol": sym, "returns": calc_returns(yf_sym)})

    return {"benchmarks": bench_data, "stocks": stock_rows, "debug": debug}
@app.get("/watchlist")
@app.get("/api/watchlist")
async def get_user_watchlist(owner_id: str = "00000000-0000-0000-0000-000000000001"):
    try:
        rows = await _sb_request(
            "GET",
            "user_watchlist",
            params={"select": "symbols,updated_at", "owner_id": f"eq.{owner_id}", "limit": "1"},
        ) or []
        if rows and isinstance(rows[0].get("symbols"), list):
            return {"symbols": rows[0]["symbols"], "updated_at": rows[0].get("updated_at")}
        return {"symbols": None, "updated_at": None}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Watchlist fetch failed: {e}")


@app.post("/watchlist")
@app.post("/api/watchlist")
async def save_user_watchlist(payload: dict = Body(...)):
    try:
        owner_id = str(payload.get("owner_id") or "00000000-0000-0000-0000-000000000001")
        raw_symbols = payload.get("symbols")
        if not isinstance(raw_symbols, list):
            raise HTTPException(status_code=400, detail="symbols must be a list")

        cleaned = []
        seen = set()
        for s in raw_symbols:
            sym = str(s).replace(".NS", "").strip().upper()
            if sym and sym not in seen:
                seen.add(sym)
                cleaned.append(sym)

        await _sb_request(
            "POST",
            "user_watchlist",
            params={"on_conflict": "owner_id"},
            json_body={
                "owner_id": owner_id,
                "symbols": cleaned,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            prefer="resolution=merge-duplicates,return=minimal",
        )
        return {"ok": True, "symbols": cleaned, "count": len(cleaned)}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Watchlist save failed: {e}")

@app.post("/push/test")
@app.post("/api/push/test")
@app.post("/admin/test-push/{mode}")
@app.post("/api/admin/test-push/{mode}")
async def fire_admin_test_push(mode: str = "f7"):
    clean_mode = (mode or "f7").strip().lower()
    errors: List[str] = []

    if clean_mode == "f8-vix":
        regime = await fetch_market_regime_and_sectors()
        vix = regime.get("india_vix") or {}
        flow = regime.get("fii_dii") or {}
        fii_net = float(flow.get("fii_net_cr") or 0.0)
        dii_net = float(flow.get("dii_net_cr") or 0.0)
        title = f"Cha-AI Morning FII/DII & VIX Brief ({vix.get('value', 17.7)})"
        body = (
            f"FII: ₹{fii_net:,.0f} Cr | DII: ₹{dii_net:,.0f} Cr | "
            f"VIX {vix.get('value', 17.7)} ({vix.get('regime', 'ELEVATED')}) • Tap for [F8]."
        )
        tab, focus_id = "F8", "FIIDII-CARD"
    elif clean_mode == "f8-fiidii":
        regime = await fetch_market_regime_and_sectors()
        flow = regime.get("fii_dii") or {}
        fii_net = float(flow.get("fii_net_cr") or 0.0)
        dii_net = float(flow.get("dii_net_cr") or 0.0)
        title = f"Cha-AI Evening FII/DII Flow ({flow.get('flow_date') or flow.get('date') or 'EOD'})"
        body = f"FII Cash: ₹{fii_net:,.0f} Cr | DII Cash: ₹{dii_net:,.0f} Cr • Tap to open [F8]."
        tab, focus_id = "F8", "FIIDII-CARD"
    else:
        target_sym = "CDSL"
        try:
            alerts = await _sb_request("GET", "cio_alerts", params={"select": "symbol", "order": "created_at.desc", "limit": "1"})
            if alerts and alerts[0].get("symbol"):
                target_sym = str(alerts[0]["symbol"]).upper()
        except Exception:
            pass
        title = f"Cha-AI CIO Alert: {target_sym} (TEST)"
        body = f"{target_sym} (STRONG BUY | >30% 1Y) • Tap to scroll directly to {target_sym} card in [F7]."
        tab, focus_id = "F7", target_sym

    sent = await _broadcast_urgent_push(
        title,
        body,
        tab=tab,
        focus_id=focus_id,
        error_log=errors,
    )
    return {
        "status": "sent" if sent > 0 else "failed",
        "mode": clean_mode,
        "devices_notified": sent,
        "target_tab": tab,
        "focus_id": focus_id,
        "diagnostics": errors,
    }
# ==========================================
# CORE ENDPOINTS (HEALTH, SCREENERS, RESEARCH, INSTITUTIONAL)
# ==========================================
class ScreenRequest(BaseModel):
    params: Optional[Dict[str, Any]] = None
    data: Optional[List[Dict[str, Any]]] = None
    symbols: Optional[List[str]] = None


class ResearchRequest(BaseModel):
    symbol: str
    financials: Dict[str, Any]
    extra_context: Optional[str] = None
    owner_id: str


class NewsTriageRequest(BaseModel):
    headline: str
    summary: str


class PositionCreateRequest(BaseModel):
    owner_id: str = "00000000-0000-0000-0000-000000000001"
    symbol: str
    quantity: int
    avg_buy_price: float
    stop_loss: float = 0.0
    target_price: float = 0.0
    thesis_note: str = ""
    trade_date: Optional[str] = None


class PositionUpdateRequest(BaseModel):
    quantity: Optional[int] = None
    avg_buy_price: Optional[float] = None
    stop_loss: Optional[float] = None
    target_price: Optional[float] = None
    thesis_note: Optional[str] = None


class CorpusUpdateRequest(BaseModel):
    owner_id: str = "00000000-0000-0000-0000-000000000001"
    total_corpus_inr: float
    max_stock_weight_pct: float = 10.0
    risk_per_trade_pct: float = 1.5


@app.get("/")
@app.get("/health")
@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "runtime": "vercel-python-async",
        "version": "3.1.0",
        "watchlist_count": len(NSE_UNIVERSE),
        "ts": datetime.now(timezone.utc).isoformat()
    }


async def _fetch_recent_ipo_listings() -> List[Dict[str, Any]]:
    ipos: List[Dict[str, Any]] = []
    try:
        headers = {"User-Agent": "Mozilla/5.0"}
        async with httpx.AsyncClient(timeout=6.0, headers=headers, follow_redirects=True) as client:
            rss = await client.get("https://news.google.com/rss/search?q=NSE+BSE+IPO+listing+gain+share+price+when:7d&hl=en-IN&gl=IN&ceid=IN:en")
            if rss.status_code == 200:
                soup = BeautifulSoup(rss.text, "xml")
                for item in soup.select("item")[:6]:
                    title = item.title.get_text(strip=True) if item.title else ""
                    pub = item.pubDate.get_text(strip=True) if item.pubDate else ""
                    if title:
                        ipos.append({"headline": title, "published": pub[:16]})
    except Exception:
        pass
    return ipos


@app.get("/institutional/overview")
@app.get("/api/institutional/overview")
async def get_institutional_overview():
    base = await fetch_market_regime_and_sectors()
    base["recent_ipos"] = await _fetch_recent_ipo_listings()
    return base


@app.get("/institutional/morning-sector-push")
@app.post("/institutional/morning-sector-push")
@app.get("/api/institutional/morning-sector-push")
@app.post("/api/institutional/morning-sector-push")
async def push_morning_sector_alert(payload: Optional[dict] = Body(default=None)):
    payload = payload or {}
    enabled_tfs = payload.get("timeframes") or ["1D", "1W", "1M", "1Y"]
    data = await fetch_market_regime_and_sectors()
    matrix = data.get("sector_matrix") or []
    vix = data.get("india_vix") or {}

    lines = []
    for tf in enabled_tfs:
        valid = [s for s in matrix if tf in s]
        if valid:
            top = max(valid, key=lambda x: x[tf])
            sign = "+" if top[tf] >= 0 else ""
            lines.append(f"{tf}: {top['sector']} ({sign}{top[tf]}%)")

    flow = data.get("fii_dii") or {}
    fii_net = float(flow.get("fii_net_cr") or 0.0)
    dii_net = float(flow.get("dii_net_cr") or 0.0)
    f_sign = "+" if fii_net >= 0 else ""
    d_sign = "+" if dii_net >= 0 else ""
    vix_val = vix.get("value", 0)
    vix_tag = f"VIX {vix_val} ({vix.get('regime', 'NORMAL')})"
    sector_str = (" • ".join(lines[:3]) if lines else "NSE Sector Matrix Synced")
    body = f"FII: {f_sign}₹{fii_net:,.0f} Cr | DII: {d_sign}₹{dii_net:,.0f} Cr | {vix_tag} | {sector_str}"

    errors: List[str] = []
    sent = await _broadcast_urgent_push(
        f"Cha-AI Morning FII/DII & VIX Brief ({vix_val})",
        body,
        tab="F8",
        focus_id="FIIDII-CARD",
        error_log=errors,
    )
    return {"status": "sent" if sent > 0 else "failed", "devices": sent, "summary": body, "errors": errors[:2]}


@app.post("/institutional/fii-dii")
@app.post("/api/institutional/fii-dii")
async def record_and_push_fii_dii(payload: dict = Body(...)):
    fii_net = float(payload.get("fii_net_cr", 0.0))
    dii_net = float(payload.get("dii_net_cr", 0.0))
    flow_date = str(payload.get("flow_date") or datetime.now(IST).strftime("%Y-%m-%d"))
    try:
        await _sb_request(
            "POST",
            "institutional_flows",
            params={"on_conflict": "flow_date"},
            json_body={"flow_date": flow_date, "fii_net_cr": fii_net, "dii_net_cr": dii_net},
            prefer="resolution=merge-duplicates,return=minimal",
        )
    except Exception:
        pass
    fii_sign = "+" if fii_net >= 0 else ""
    dii_sign = "+" if dii_net >= 0 else ""
    errors: List[str] = []
    sent = await _broadcast_urgent_push(
        f"Cha-AI Evening FII/DII Flow ({flow_date})",
        f"FII Cash: {fii_sign}₹{fii_net:,.0f} Cr | DII Cash: {dii_sign}₹{dii_net:,.0f} Cr",
        tab="F8",
        focus_id="FIIDII-CARD",
        error_log=errors,
    )
    return {"status": "ok", "devices_notified": sent, "flow_date": flow_date, "fii_net_cr": fii_net, "dii_net_cr": dii_net}
@app.get("/stock/single/{symbol}")
@app.get("/api/stock/single/{symbol}")
async def fetch_any_nse_stock(symbol: str):
    sym = symbol.replace(".NS", "").strip().upper()
    rows = await fetch_live_nse_universe([sym])
    if not rows:
        raise HTTPException(status_code=404, detail=f"Unable to fetch live NSE data for {sym}")
    base_audit = evaluate_context_aware_stock(rows[0])
    rows[0]["context_audit"] = await run_tier3_gemini_context_audit(rows[0], base_audit)
    return rows[0]


@app.post("/screen/master")
@app.post("/api/screen/master")
async def run_master_screen(req: Optional[ScreenRequest] = None, force: bool = False):
    try:
        now_utc = datetime.now(timezone.utc)
        req_syms = sorted([s.strip().upper() for s in (req.symbols or []) if s.strip()]) if req else []
        default_syms = sorted(NSE_UNIVERSE)
        is_cacheable_universe = not (req and req.data) and (not req_syms or req_syms == default_syms)

        if not force and is_cacheable_universe:
            try:
                cached = await _sb_request("GET", "pulse_sync_state", params={"select": "*", "id": "eq.2"})
                if cached and isinstance(cached, list) and cached[0].get("last_scanned_at"):
                    last_dt = datetime.fromisoformat(str(cached[0]["last_scanned_at"]).replace("Z", "+00:00"))
                    if (now_utc - last_dt).total_seconds() < SYNC_TTL_SECONDS and cached[0].get("payload"):
                        return cached[0]["payload"]
            except Exception:
                pass

        raw_data = req.data if (req and req.data) else await fetch_live_nse_universe(
            (req.symbols if (req and req.symbols) else NSE_UNIVERSE)
        )
        if not raw_data:
            return {"passed": [], "context_passed": [], "turnaround_bucket": [], "universe_scanned": [], "count": 0, "scanned_count": 0}

        df = pd.DataFrame(raw_data)
        params = ScreenerParams(**((req.params if req else None) or {}))
        result = apply_master_forensic_screen(df.copy(), params)
        turnaround = post_merger_turnaround_bucket(df.copy())

        audits = await asyncio.gather(*[
            run_tier3_gemini_context_audit(r, evaluate_context_aware_stock(r)) for r in raw_data
        ])
        context_passed = [{**r, **a} for r, a in zip(raw_data, audits) if a["passed"]]

        payload = {
            "passed": result.fillna(0).to_dict(orient="records"),
            "context_passed": context_passed,
            "turnaround_bucket": turnaround.fillna(0).to_dict(orient="records"),
            "universe_scanned": df.fillna(0).to_dict(orient="records"),
            "count": len(result),
            "context_count": len(context_passed),
            "scanned_count": len(df),
            "timestamp": now_utc.isoformat(),
        }

        if is_cacheable_universe:
            try:
                await _sb_request(
                    "POST",
                    "pulse_sync_state",
                    params={"on_conflict": "id"},
                    json_body={
                        "id": 2,
                        "last_scanned_at": now_utc.isoformat(),
                        "payload": payload,
                    },
                    prefer="resolution=merge-duplicates,return=minimal",
                )
            except Exception:
                pass

        return payload
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Screener Runtime Error: {str(e)}")
@app.post("/research/deep")
@app.post("/api/research/deep")
async def deep_research(req: ResearchRequest, background_tasks: BackgroundTasks):
    track_api_burn("gemini", 1200)
    dossier = await deep_forensic_audit(symbol=req.symbol, financials=req.financials, extra_context=req.extra_context or "")
    background_tasks.add_task(store_dossier, req.owner_id, req.symbol, dossier, json.dumps(dossier))
    return dossier


@app.post("/news/triage")
@app.post("/api/news/triage")
async def news_triage(req: NewsTriageRequest):
    track_api_burn("gemini", 650)
    return await triage_news(req.headline, req.summary)


@app.get("/pulse/auto")
@app.get("/news/auto-pulse")
@app.post("/news/auto-pulse")
@app.get("/api/news/auto-pulse")
@app.post("/api/news/auto-pulse")
async def run_auto_news_pulse(request: Request, force: bool = False):
    now_utc = datetime.now(timezone.utc)
    global_auto_poll = True
    try:
        cached_rows = []
        try:
            cached_rows = await _sb_request(
                "GET",
                "pulse_sync_state",
                params={"select": "*", "id": "eq.1"},
            )
            if cached_rows and cached_rows[0].get("auto_poll_enabled") is not None:
                global_auto_poll = bool(cached_rows[0]["auto_poll_enabled"])
        except Exception:
            pass

        if not force:
            if not global_auto_poll:
                cached_payload = (cached_rows[0]["payload"] if cached_rows else {}) or {}
                last_str = cached_rows[0]["last_scanned_at"] if cached_rows else now_utc.isoformat()
                cached_payload["sync_meta"] = {
                    "source": "AUTO_POLL_PAUSED_UNIVERSALLY",
                    "last_scanned_at": last_str,
                    "next_scan_in_seconds": 0,
                    "auto_poll_enabled": False,
                }
                return cached_payload

            if cached_rows:
                last_str = cached_rows[0]["last_scanned_at"]
                last_dt = datetime.fromisoformat(last_str.replace("Z", "+00:00"))
                elapsed = (now_utc - last_dt).total_seconds()
                if elapsed < SYNC_TTL_SECONDS:
                    if request.query_params.get("cron") == "1" or request.headers.get("User-Agent", "").lower().startswith("cron-job"):
                        return {
                            "status": "ok",
                            "source": "SYNCED_CACHE",
                            "next_scan_in_seconds": int(SYNC_TTL_SECONDS - elapsed),
                        }
                    cached_payload = cached_rows[0]["payload"]
                    cached_payload["sync_meta"] = {
                        "source": "SYNCED_CACHE",
                        "last_scanned_at": last_str,
                        "next_scan_in_seconds": int(SYNC_TTL_SECONDS - elapsed),
                        "auto_poll_enabled": global_auto_poll,
                    }
                    return cached_payload

        open_syms: List[str] = []
        try:
            rows = await _sb_request("GET", "pms_positions", params={"select": "symbol", "status": "eq.OPEN"})
            open_syms = list({r["symbol"] for r in rows if r.get("symbol")})
        except Exception:
            pass

        track_api_burn("scan", 0)
        result = await execute_auto_news_pulse(fundamentals_fetcher=_get_live_stock_snapshot)
        s1_count = len(result.get("stage1_candidates") or [])
        s2_count = len(result.get("approved_setups") or [])
        if s1_count > 0:
            track_api_burn("gemini", s1_count * 750)
        if s2_count > 0:
            track_api_burn("grok", s2_count * 650)

        result["open_portfolio_symbols"] = open_syms
        scanned_iso = now_utc.isoformat()
        result["sync_meta"] = {
            "source": "FRESH_LIVE_SCAN",
            "last_scanned_at": scanned_iso,
            "next_scan_in_seconds": SYNC_TTL_SECONDS,
            "auto_poll_enabled": global_auto_poll,
        }

        try:
            await _sb_request(
                "POST",
                "pulse_sync_state",
                params={"on_conflict": "id"},
                json_body={
                    "id": 1,
                    "last_scanned_at": scanned_iso,
                    "payload": result,
                    "auto_poll_enabled": global_auto_poll,
                },
                prefer="resolution=merge-duplicates,return=minimal",
            )
        except Exception:
            pass

        approved = list(result.get("approved_setups", []))
        approved_syms = {str(x.get("symbol", "")).strip().upper() for x in approved}
        watchlist_set = set(NSE_UNIVERSE)
        market_wide_audit_log: List[Dict[str, Any]] = []

        # Extract up to 6 non-watchlist NSE stocks directly from raw_headlines via Gemini
        # Extract up to 8 non-watchlist NSE stocks across ALL news feeds (NewsData, GNews, Marketaux, Google, NSE, BSE)
        # Extract up to 6 non-watchlist NSE stocks directly from raw_headlines via fast parallel Yahoo NSE lookup
        extra_news_candidates: List[Dict[str, Any]] = []
        raw_items = result.get("raw_headlines") or []
        if raw_items:
            priority_sources = ("NSE_ANNOUNCEMENTS", "NEWSDATA", "GNEWS", "MARKETAUX", "GOOGLE_NEWS_IN")
            mixed_feed = (
                [h for h in raw_items if h.get("source") in priority_sources][:20]
                + [h for h in raw_items if h.get("source") not in priority_sources][:20]
            )
            seen_names = set()
            queries_to_resolve = []
            for h in mixed_feed:
                raw_title = str(h.get("title") or "").split("(")[0].split(" - ")[0].strip()
                clean_name = re.sub(r"\b(Limited|Ltd|Pvt|Private|India)\b\.?", "", raw_title, flags=re.I).strip(" -.$")
                full_news_blob = f"{h.get('title', '').strip()} — {str(h.get('summary', '')).strip()}".strip(" —")
                if len(clean_name) >= 4 and clean_name.lower() not in seen_names:
                    seen_names.add(clean_name.lower())
                    queries_to_resolve.append((clean_name, full_news_blob))
                if len(queries_to_resolve) >= 14:
                    break

            async def _resolve_ns(client: httpx.AsyncClient, q_name: str, h_line: str):
                try:
                    r = await client.get(
                        "https://query2.finance.yahoo.com/v1/finance/search",
                        params={"q": q_name, "quotesCount": 2, "newsCount": 0},
                        headers={"User-Agent": "Mozilla/5.0"},
                    )
                    if r.status_code == 200:
                        for q in r.json().get("quotes", []):
                            s = str(q.get("symbol") or "")
                            if s.endswith(".NS"):
                                return {"symbol": s.replace(".NS", "").upper(), "headline": h_line[:450]}
                except Exception:
                    pass
                return None
            async with httpx.AsyncClient(timeout=6.0) as y_cli:
                resolved_list = await asyncio.gather(*[_resolve_ns(y_cli, qn, hl) for qn, hl in queries_to_resolve])

            seen_ext_syms = set()
            for item in resolved_list:
                if item and item["symbol"] not in watchlist_set and item["symbol"] not in seen_ext_syms:
                    seen_ext_syms.add(item["symbol"])
                    extra_news_candidates.append(item)
                if len(extra_news_candidates) >= 6:
                    break
        all_candidates = list(result.get("stage1_candidates") or []) + extra_news_candidates

        # Market-wide 3-Tier Bridge: Any NSE stock in news passing 3-Tier enters Alerts Tab
        NOISE_KEYWORDS = (
            "machine readable", "in machine-readable", "newspaper publication",
            "trading window", "corrigendum", "postal ballot", "scrutinizer",
            "intimation of board meeting", "loss of share certificate", "schedule of analyst",
            "regulation 57", "reg. 57", "interest payment", "record date for payment of interest"
        )
        # Market-wide 3-Tier Bridge: Any NSE stock in news passing 3-Tier enters Alerts Tab
        snap_cache: Dict[str, Dict[str, Any]] = {}

        # Market-wide 3-Tier Bridge: Any NSE stock in news passing 3-Tier enters Alerts Tab
        for cand in all_candidates:
            c_sym = str(cand.get("symbol") or cand.get("ticker") or "").replace(".NS", "").strip().upper()
            if not c_sym:
                continue
            cand_text = f"{cand.get('headline', '')} {cand.get('catalyst', '')}".lower()
            if any(k in cand_text for k in NOISE_KEYWORDS):
                continue
            is_outside_watchlist = c_sym not in watchlist_set
            snap = await _get_live_stock_snapshot(c_sym)
            if snap:
                snap_cache[c_sym] = snap
            audit_obj = (snap or {}).get("context_audit") or {}
            if is_outside_watchlist:
                market_wide_audit_log.append({
                    "symbol": c_sym,
                    "source": "OUTSIDE_WATCHLIST_NEWS",
                    "headline": str(cand.get("headline") or cand.get("catalyst") or "")[:100],
                    "tier3_passed": bool((snap or {}).get("tier3_passed")),
                    "score": audit_obj.get("score", 0),
                    "reason": "Ticker not found on NSE/Screener" if not snap else (audit_obj.get("reason") or audit_obj.get("tier3_reason") or "Evaluated"),
                })
            if c_sym not in approved_syms and snap and snap.get("tier3_passed"):
                cmp_val = float(snap.get("current_price") or 0)
                t3_score = int(snap.get("tier3_score") or 75)
                t3_note = snap.get("tier3_reason") or "Passed 3-Tier Context & Forensic Audit"
                headline_txt = str(cand.get("headline") or cand.get("catalyst") or "Breaking Catalyst Detected")
                ai_news_summary = headline_txt
                try:
                    triage_res = await triage_news(
                        f"{c_sym} Catalyst Summary",
                        f"Summarize the exact business impact of this news for {c_sym} in 1-2 crisp sentences (no cutoffs): {headline_txt}",
                    )
                    if isinstance(triage_res, dict):
                        ai_news_summary = str(
                            triage_res.get("summary")
                            or triage_res.get("catalyst")
                            or triage_res.get("impact")
                            or headline_txt
                        ).strip()
                except Exception:
                    pass
                approved.append({
                    "symbol": c_sym,
                    "company_name": str(cand.get("company_name") or c_sym),
                    "verdict": "STRONG BUY (3-TIER)",
                    "conviction_score": max(82, t3_score),
                    "cmp": cmp_val,
                    "buy_zone": f"₹{round(cmp_val * 0.98, 1)} - ₹{round(cmp_val * 1.02, 1)}",
                    "hard_stop_loss": f"₹{round(cmp_val * 0.88, 1)} (-12%)",
                    "target_1y": f"₹{round(cmp_val * 1.35, 1)} (+35%)",
                    "expected_upside_pct": 35.0,
                    "risk_reward": "1 : 2.9",
                    "forensic_badge": f"3-TIER PASS ({t3_score}/100)",
                    "catalyst_thesis": f"{ai_news_summary} ({t3_note})",
                    "invalidation_trigger": f"Close below ₹{round(cmp_val * 0.88, 1)} or thesis breakdown",
                })
                approved_syms.add(c_sym)
        # Load user's live self-calibrated feedback memory (no daily cap, purely quality-adaptive)
        rejected_patterns: List[str] = []
        try:
            fb_rows = await _sb_request(
                "GET",
                "cio_feedback_memory",
                params={"select": "symbol,catalyst_summary,action", "order": "created_at.desc", "limit": "30"},
            ) or []
            rejected_patterns = [
                str(r.get("catalyst_summary") or "").strip()
                for r in fb_rows
                if r.get("action") == "REJECTED" and r.get("catalyst_summary")
            ]
        except Exception:
            pass

        newly_inserted_msgs: List[str] = []
        ist_now = now_utc + timedelta(hours=5, minutes=30)
        time_tag = ist_now.strftime("%I:%M %p")
        for item in approved:
            sym = str(item.get("symbol", "")).strip().upper()
            raw_thesis = str(item.get("catalyst_thesis", "")).strip()
            if not sym or not raw_thesis:
                continue
            if any(k in raw_thesis.lower() for k in NOISE_KEYWORDS):
                continue
            if any(_is_similar_thesis(rej, raw_thesis) for rej in rejected_patterns):
                continue
            try:
                existing = await _sb_request(
                    "GET",
                    "cio_alerts",
                    params={"select": "*", "symbol": f"eq.{sym}"},
                )
                saved_to_alerts = False
                if not existing:
                    stock_info = snap_cache.get(sym) or await _get_live_stock_snapshot(sym)
                    about_short = str((stock_info or {}).get("about") or "").strip()
                    enriched_name = (
                        f"{item.get('company_name', sym)} — {about_short[:75]}..."
                        if about_short
                        else str(item.get("company_name", sym))
                    )

                    # MVG, Cap Tier, 3M/6M/1Y Alpha vs Nifty 50 & Sensex, 2Y Crisis Resilience
                    enrich = await enrich_alert_context(sym, snap=stock_info)
                    mvg = enrich.get("mvg") or {}
                    styles = mvg.get("styles") or []
                    tier = mvg.get("conviction_tier", "SINGLE_1X")
                    style_tag = "+".join(styles) if styles else "FUNDAMENTAL"
                    an = enrich.get("alpha_vs_nifty") or {}
                    asx = enrich.get("alpha_vs_sensex") or {}
                    crisis = enrich.get("crisis_2y") or {}

                    # Optional Devil's Advocate pre-mortem via existing triage_news
                    da_note = ""
                    try:
                        da_res = await triage_news(
                            f"Devil's Advocate: {sym}",
                            f"Stock: {sym}. Thesis: {raw_thesis}\n\n{DEVILS_ADVOCATE_PROMPT_SUFFIX}",
                        )
                        if isinstance(da_res, dict):
                            risks = da_res.get("bear_case_pre_mortem") or []
                            exec_r = da_res.get("execution_and_approval_risk") or ""
                            disconf = da_res.get("disconfirming_trigger") or ""
                            parts = []
                            if exec_r:
                                parts.append(f"Risk: {exec_r}")
                            if risks:
                                parts.append(f"Bear: {'; '.join(str(x) for x in risks[:2])}")
                            if disconf:
                                parts.append(f"Exit Trigger: {disconf}")
                            da_note = " | ".join(parts)
                    except Exception:
                        pass

                    alpha_line = (
                        f"Alpha vs Nifty 50 — 3M: {an.get('3M')}% | 6M: {an.get('6M')}% | 1Y: {an.get('1Y')}%"
                        f" • Sensex 1Y: {asx.get('1Y')}%"
                    )
                    crisis_line = (
                        f"2Y Crisis: {crisis.get('resilience', 'UNKNOWN')} "
                        f"(Max DD {crisis.get('stock_max_dd_pct')}% vs Nifty {crisis.get('nifty_max_dd_pct')}%)"
                    )
                    badge = (
                        f"{enrich.get('cap_tier', 'NSE')} | {style_tag} ({tier}) | "
                        f"{enrich.get('market_regime', 'NORMAL')}"
                    )
                    bullet_thesis = (
                        f"• [{time_tag}] {raw_thesis}\n"
                        f"• {alpha_line}\n"
                        f"• {crisis_line}"
                        + (f"\n• Devil's Advocate: {da_note}" if da_note else "")
                    )

                    ins_resp = await _sb_request(
                        "POST",
                        "cio_alerts",
                        json_body={
                            "dedupe_key": sym,
                            "symbol": sym,
                            "company_name": enriched_name,
                            "verdict": str(item.get("verdict", "BUY")),
                            "conviction_score": int(item.get("conviction_score") or 85),
                            "cmp": float(item.get("cmp") or 0),
                            "buy_zone": str(item.get("buy_zone", "")),
                            "hard_stop_loss": str(item.get("hard_stop_loss", "")),
                            "target_1y": str(item.get("target_1y", "")),
                            "expected_upside_pct": float(item.get("expected_upside_pct") or 32.0),
                            "risk_reward": str(item.get("risk_reward", "1 : 3.0")),
                            "forensic_badge": badge[:140],
                            "catalyst_thesis": bullet_thesis[:1900],
                            "invalidation_trigger": str(item.get("invalidation_trigger", "200-DMA breakdown")),
                        },
                    )
                    saved_to_alerts = bool(ins_resp is not None)
                else:
                    old_thesis = str(existing[0].get("catalyst_thesis") or "")
                    # Duplicate check: agar 45%+ words match karte hain to skip karo (sirf CMP update karo)
                    if _is_similar_thesis(old_thesis, raw_thesis):
                        await _sb_request(
                            "PATCH",
                            f"cio_alerts?id=eq.{existing[0]['id']}",
                            json_body={
                                "cmp": float(item.get("cmp") or existing[0].get("cmp") or 0),
                            },
                        )
                        continue

                    merged_thesis = f"• [{time_tag}] {raw_thesis}\n{old_thesis}"[:1800]
                    upd_resp = await _sb_request(
                        "PATCH",
                        f"cio_alerts?id=eq.{existing[0]['id']}",
                        json_body={
                            "cmp": float(item.get("cmp") or existing[0].get("cmp") or 0),
                            "catalyst_thesis": merged_thesis,
                        },
                    )
                    saved_to_alerts = bool(upd_resp is not None)
                if saved_to_alerts:
                    newly_inserted_msgs.append(
                        f"{sym} ({item.get('verdict', 'BUY')} | +{item.get('expected_upside_pct', 30)}% 1Y)"
                    )
                    await _broadcast_urgent_push(
                        alert_title=f"Cha-AI CIO Alert: {sym} ({item.get('verdict', 'BUY')})",
                        alert_body=f"CMP ₹{item.get('cmp')} | Buy {item.get('buy_zone')} | SL {item.get('hard_stop_loss')} | Target {item.get('target_1y')} (+{item.get('expected_upside_pct')}%)",
                        tab="F7",
                        focus_id=sym,
                    )
            except Exception:
                pass

        # SCENARIO 2: [F7] Alerts Push with Deep-Link to exact symbol card
        if newly_inserted_msgs:
            for item_msg in newly_inserted_msgs[:5]:
                sym_clean = item_msg.split()[0].strip().upper()
                await _broadcast_urgent_push(
                    f"Cha-AI CIO Alert: {sym_clean}",
                    f"{item_msg} • Tap to scroll directly to {sym_clean} card in [F7].",
                    tab="F7",
                    focus_id=sym_clean,
                )
        elif approved:
            for setup_item in approved[:3]:
                sym_clean = str(setup_item.get("symbol", "")).strip().upper()
                if not sym_clean:
                    continue
                verdict_txt = setup_item.get("verdict", "STRONG BUY")
                cmp_txt = setup_item.get("cmp", "")
                upside_txt = setup_item.get("expected_upside_pct", ">30")
                await _broadcast_urgent_push(
                    f"Cha-AI CIO Alert: {sym_clean}",
                    f"{sym_clean} ({verdict_txt} @ ₹{cmp_txt} | +{upside_txt}% 1Y) • Tap to open in [F7].",
                    tab="F7",
                    focus_id=sym_clean,
                )
        # SCENARIO 1: PMS Open Positions Target / Stop-Loss Breach Monitor
        try:
            pf_summary = await get_pms_summary()
            for h in pf_summary.get("holdings") or []:
                flag = h.get("risk_flag")
                sym = str(h.get("symbol", "")).upper()
                cmp_v = h.get("cmp", 0)
                if flag == "TARGET_HIT":
                    await _broadcast_urgent_push(
                        f"🎯 PMS TARGET HIT: {sym} @ ₹{cmp_v}",
                        f"{sym} crossed target ₹{h.get('target_price')} (Unrealized P&L: +{h.get('pnl_pct')}%). Tap to review position.",
                        tab="PMS",
                        focus_id=sym,
                    )
                elif flag == "SL_BREACHED":
                    await _broadcast_urgent_push(
                        f"🚨 PMS STOP-LOSS BREACHED: {sym} @ ₹{cmp_v}",
                        f"{sym} broke SL ₹{h.get('stop_loss')} (P&L: {h.get('pnl_pct')}%). Tap for immediate risk action.",
                        tab="PMS",
                        focus_id=sym,
                    )
        except Exception:
            pass

        # SCENARIO 3: [F8] India VIX Morning 9:00 AM / Sudden Spike & Evening FII/DII Check
        # SCENARIO 3: [F8] Unified Morning FII/DII + VIX Brief & Evening EOD FII/DII Check
        try:
            regime = await fetch_market_regime_and_sectors()
            vix = regime.get("india_vix") or {}
            vix_val = float(vix.get("value") or 0.0)
            vix_chg = float(vix.get("change_pct") or 0.0)
            vix_regime = vix.get("regime", "NORMAL")

            fii_dii = regime.get("fii_dii") or {}
            today_str = ist_now.strftime("%Y-%m-%d")
            flow_date = fii_dii.get("flow_date") or fii_dii.get("date") or "PREV SESSION"
            fii_net = float(fii_dii.get("fii_net_cr") or 0.0)
            dii_net = float(fii_dii.get("dii_net_cr") or 0.0)
            f_sign = "+" if fii_net >= 0 else ""
            d_sign = "+" if dii_net >= 0 else ""
            ist_hm = ist_now.strftime("%H:%M")

            # Morning 08:55-09:15 IST Unified FII/DII + India VIX Brief (with daily dedupe) OR Sudden VIX Spike (>= 6%)
            is_morning_window = "08:55" <= ist_hm <= "09:15"
            is_vix_spike = vix_val > 0 and abs(vix_chg) >= 6.0
            if vix_val > 0 and (is_morning_window or is_vix_spike):
                should_send_morning = True
                if is_morning_window and not is_vix_spike:
                    morn_dedupe = await _sb_request(
                        "GET",
                        "cio_alerts",
                        params={"select": "id", "dedupe_key": f"eq.MORNING_BRIEF_{today_str}"},
                    )
                    if morn_dedupe:
                        should_send_morning = False
                    else:
                        await _sb_request(
                            "POST",
                            "cio_alerts",
                            json_body={
                                "dedupe_key": f"MORNING_BRIEF_{today_str}",
                                "symbol": "FII-VIX",
                                "company_name": "Morning Institutional & VIX Brief",
                                "verdict": vix_regime,
                                "conviction_score": 90,
                                "cmp": vix_val,
                                "catalyst_thesis": f"FII ({flow_date}): {f_sign}₹{fii_net:,.0f} Cr | DII: {d_sign}₹{dii_net:,.0f} Cr | VIX: {vix_val}",
                            },
                            prefer="return=minimal",
                        )

                if should_send_morning:
                    v_sign = "+" if vix_chg >= 0 else ""
                    prefix = "Cha-AI VIX Spike & FII/DII" if is_vix_spike else "Cha-AI Morning FII/DII & VIX Brief"
                    await _broadcast_urgent_push(
                        f"{prefix} ({vix_val})",
                        f"FII: {f_sign}₹{fii_net:,.0f} Cr | DII: {d_sign}₹{dii_net:,.0f} Cr | VIX {vix_val} ({v_sign}{vix_chg}%) • Tap for [F8].",
                        tab="F8",
                        focus_id="FIIDII-CARD",
                    )

            # Evening EOD FII/DII Auto-Broadcast (after 18:15 IST once NSE publishes today's data)
            if fii_dii.get("date") == today_str and (fii_net != 0.0 or dii_net != 0.0) and ist_hm >= "18:15":
                dedupe_flow = await _sb_request(
                    "GET",
                    "cio_alerts",
                    params={"select": "id", "dedupe_key": f"eq.FIIDII_{today_str}"},
                )
                if not dedupe_flow:
                    await _sb_request(
                        "POST",
                        "cio_alerts",
                        json_body={
                            "dedupe_key": f"FIIDII_{today_str}",
                            "symbol": "FII-DII",
                            "company_name": "NSE Institutional Cash Flow",
                            "verdict": "EOD FLOW",
                            "conviction_score": 90,
                            "cmp": fii_net,
                            "catalyst_thesis": f"FII Net: {f_sign}₹{fii_net:,.0f} Cr | DII Net: {d_sign}₹{dii_net:,.0f} Cr",
                        },
                        prefer="return=minimal",
                    )
                    await _broadcast_urgent_push(
                        f"Cha-AI Evening FII/DII Flow ({today_str})",
                        f"FII Cash: {f_sign}₹{fii_net:,.0f} Cr | DII Cash: {d_sign}₹{dii_net:,.0f} Cr • Tap to open [F8].",
                        tab="F8",
                        focus_id="FIIDII-CARD",
                    )
        except Exception:
            pass

        result["market_wide_3tier_audit"] = market_wide_audit_log
        if request.query_params.get("cron") == "1" or request.headers.get("User-Agent", "").lower().startswith("cron-job"):
            return {
                "status": "ok",
                "approved_count": len(approved),
                "new_alerts": len(newly_inserted_msgs),
                "timestamp": now_utc.isoformat(),
            }
        return result
    except Exception as e:
        return {
            "status": "ERROR_CAUGHT",
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
            "feed_telemetry": {"total_raw_items": 0, "deduplicated_items": 0, "sources": {}},
            "market_pulse_summary": f"Backend Runtime Warning: {repr(e)}",
            "cio_regime_note": "",
            "approved_setups": [],
            "stage1_candidates": [],
            "rejected_tickers": [],
            "raw_headlines": [],
            "diagnostics": {"stage1_error": repr(e), "stage2_error": None},
        }


@app.get("/news/sync-status")
@app.get("/api/news/sync-status")
async def get_lightweight_sync_status():
    now_utc = datetime.now(timezone.utc)
    auto_enabled = True
    last_scanned_at = None
    next_scan_in = SYNC_TTL_SECONDS
    unread_alerts = 0
    try:
        rows = await _sb_request("GET", "pulse_sync_state", params={"select": "last_scanned_at,auto_poll_enabled", "id": "eq.1"})
        if rows:
            if rows[0].get("auto_poll_enabled") is not None:
                auto_enabled = bool(rows[0]["auto_poll_enabled"])
            last_scanned_at = rows[0].get("last_scanned_at")
            if last_scanned_at:
                last_dt = datetime.fromisoformat(last_scanned_at.replace("Z", "+00:00"))
                elapsed = (now_utc - last_dt).total_seconds()
                next_scan_in = max(0, int(SYNC_TTL_SECONDS - elapsed))
        alert_rows = await _sb_request("GET", "cio_alerts", params={"select": "id"})
        unread_alerts = len(alert_rows or [])
    except Exception:
        pass
    return {
        "auto_poll_enabled": auto_enabled,
        "last_scanned_at": last_scanned_at,
        "next_scan_in_seconds": next_scan_in,
        "unread_alerts_count": unread_alerts,
    }


@app.post("/push/fcm-register")
@app.post("/api/push/fcm-register")
async def register_android_fcm_token(payload: dict = Body(...)):
    token = str(payload.get("token", "")).strip()
    if not token:
        raise HTTPException(status_code=400, detail="Missing FCM token")
    await _sb_request(
        "POST",
        "fcm_tokens",
        params={"on_conflict": "token"},
        json_body={"token": token, "platform": "android"},
        prefer="resolution=merge-duplicates,return=minimal",
    )
    return {"status": "fcm_registered"}


@app.post("/news/auto-poll-toggle")
@app.post("/api/news/auto-poll-toggle")
async def toggle_universal_auto_poll(payload: dict = Body(...)):
    enabled = bool(payload.get("enabled", True))
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        existing = await _sb_request("GET", "pulse_sync_state", params={"select": "id", "id": "eq.1"})
        if existing:
            await _sb_request(
                "PATCH",
                "pulse_sync_state",
                params={"id": "eq.1"},
                json_body={"auto_poll_enabled": enabled},
                prefer="return=minimal",
            )
        else:
            await _sb_request(
                "POST",
                "pulse_sync_state",
                json_body={"id": 1, "last_scanned_at": now_iso, "payload": {}, "auto_poll_enabled": enabled},
                prefer="return=minimal",
            )
        return {"status": "ok", "auto_poll_enabled": enabled}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Universal Toggle Error: {str(e)}")


@app.get("/alerts")
@app.get("/api/alerts")
async def get_cio_alerts(hours: Optional[float] = None):
    try:
        params: Dict[str, str] = {
            "select": "*",
            "order": "created_at.asc",
        }
        if hours is not None and hours > 0:
            cutoff = (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat()
            params["created_at"] = f"gte.{cutoff}"
        rows = await _sb_request("GET", "cio_alerts", params=params)
        return {"alerts": rows or []}
    except Exception as e:
        return {"alerts": [], "error": str(e)}


@app.delete("/alerts/{alert_id}")
@app.delete("/api/alerts/{alert_id}")
async def mark_alert_read_and_delete(alert_id: str):
    try:
        await _sb_request(
            "DELETE",
            "cio_alerts",
            params={"id": f"eq.{alert_id}"},
            prefer="return=minimal",
        )
        return {"status": "deleted", "id": alert_id}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Delete Alert Error: {str(e)}")


@app.post("/alerts/feedback")
@app.post("/api/alerts/feedback")
async def save_cio_feedback(payload: dict):
    try:
        await _sb_request(
            "POST",
            "cio_feedback_memory",
            json_body={
                "symbol": str(payload.get("symbol", "")).upper(),
                "catalyst_summary": str(payload.get("catalyst_summary", ""))[:200],
                "action": payload.get("action", "REJECTED"),
            },
            prefer="return=minimal",
        )
        return {"status": "calibrated"}
    except Exception as e:
        return {"status": "ignored", "detail": str(e)}


async def get_live_cio_calibration_memory() -> str:
    try:
        rows = await _sb_request(
            "GET",
            "cio_feedback_memory",
            params={
                "select": "symbol,catalyst_summary,action",
                "order": "created_at.desc",
                "limit": "20",
            },
        )
        if not rows or not isinstance(rows, list):
            return ""
        accepted = [f"{r['symbol']} ({str(r.get('catalyst_summary', ''))[:70]})" for r in rows if r.get("action") == "ACCEPTED"][:8]
        rejected = [f"{r['symbol']} ({str(r.get('catalyst_summary', ''))[:70]})" for r in rows if r.get("action") == "REJECTED"][:8]
        return (
            "\n\nSELF-CALIBRATED USER PREFERENCE MEMORY (Learn from user's past decisions — no daily quota cap, judge strictly on quality):\n"
            f"- RECENTLY ACCEPTED HIGH-CONVICTION SETUPS: {', '.join(accepted) if accepted else 'None yet'}\n"
            f"- RECENTLY REJECTED / DISMISSED SETUPS: {', '.join(rejected) if rejected else 'None yet'}\n"
            "INSTRUCTION: Approve ALL setups that match the quality and concrete earnings/order-win catalyst depth of ACCEPTED setups (whether 0 or 10 today). Reject setups resembling REJECTED noise.\n"
        )
    except Exception:
        return ""

@app.get("/push/vapid-public-key")
@app.get("/api/push/vapid-public-key")
async def get_vapid_public_key():
    return {"publicKey": os.getenv("VAPID_PUBLIC_KEY", "").strip()}


@app.post("/push/subscribe")
@app.post("/api/push/subscribe")
async def save_push_subscription(sub: dict = Body(...)):
    keys = sub.get("keys", {})
    if sub.get("endpoint") and keys.get("p256dh") and keys.get("auth"):
        try:
            await _sb_request(
                "POST",
                "push_subscriptions",
                params={"on_conflict": "endpoint"},
                json_body={
                    "endpoint": sub["endpoint"],
                    "p256dh": keys["p256dh"],
                    "auth": keys["auth"],
                },
                prefer="resolution=merge-duplicates,return=minimal",
            )
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Push Subscribe Error: {str(e)}")
    return {"status": "subscribed"}


@app.post("/portfolio/config")
@app.post("/api/portfolio/config")
async def update_pms_config(req: CorpusUpdateRequest):
    try:
        data = await _sb_request(
            "POST",
            "pms_capital_config",
            params={"on_conflict": "owner_id"},
            json_body={
                "owner_id": req.owner_id,
                "total_corpus_inr": req.total_corpus_inr,
                "max_stock_weight_pct": req.max_stock_weight_pct,
                "risk_per_trade_pct": req.risk_per_trade_pct,
                "updated_at": datetime.now(timezone.utc).isoformat()
            },
            prefer="resolution=merge-duplicates,return=representation"
        )
        return {"status": "ok", "config": data[0] if data else {}}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Supabase Config Error: {str(e)}")


@app.post("/portfolio/add")
@app.post("/api/portfolio/add")
async def add_pms_position(req: PositionCreateRequest):
    try:
        sym = req.symbol.replace(".NS", "").strip().upper()
        t_date = (req.trade_date or datetime.now(IST).strftime("%Y-%m-%d")).strip()

        target_owner = req.owner_id
        existing_pf = await _sb_request(
            "GET",
            "pms_positions",
            params={"select": "owner_id", "status": "eq.OPEN", "limit": "1"},
        ) or []
        if existing_pf and existing_pf[0].get("owner_id"):
            target_owner = existing_pf[0]["owner_id"]

        # Check if an OPEN position already exists for this symbol (Pyramid / Add More)
        open_same = await _sb_request(
            "GET",
            "pms_positions",
            params={"select": "*", "owner_id": f"eq.{target_owner}", "symbol": f"eq.{sym}", "status": "eq.OPEN"},
        ) or []

        if open_same:
            pos = open_same[0]
            old_qty = int(pos.get("quantity") or 0)
            old_avg = float(pos.get("avg_buy_price") or 0.0)
            new_total_qty = old_qty + req.quantity
            new_wavg = round(((old_qty * old_avg) + (req.quantity * req.avg_buy_price)) / new_total_qty, 2)

            patch_data: Dict[str, Any] = {
                "quantity": new_total_qty,
                "avg_buy_price": new_wavg,
            }
            if req.stop_loss > 0:
                patch_data["stop_loss"] = req.stop_loss
            if req.target_price > 0:
                patch_data["target_price"] = req.target_price
            if req.thesis_note.strip():
                patch_data["thesis_note"] = req.thesis_note.strip()

            updated = await _sb_request(
                "PATCH",
                "pms_positions",
                params={"id": f"eq.{pos['id']}"},
                json_body=patch_data,
            )

            await _sb_request(
                "POST",
                "pms_trade_history",
                json_body={
                    "owner_id": target_owner,
                    "position_id": pos["id"],
                    "symbol": sym,
                    "action": "ADD_MORE",
                    "trade_type": "ADD_MORE",
                    "qty_sold": req.quantity,
                    "avg_buy_price": req.avg_buy_price,
                    "sell_price": req.avg_buy_price,
                    "realized_pnl": 0.0,
                    "trade_date": t_date,
                    "note": req.thesis_note or f"Added {req.quantity} shares @ ₹{req.avg_buy_price} (New Avg ₹{new_wavg})",
                },
                prefer="return=minimal",
            )
            return {"status": "ok", "mode": "ADDED_TO_EXISTING_LOT", "position": updated[0] if updated else {}}

        data = await _sb_request(
            "POST",
            "pms_positions",
            json_body={
                "owner_id": target_owner,
                "symbol": sym,
                "quantity": req.quantity,
                "avg_buy_price": req.avg_buy_price,
                "stop_loss": req.stop_loss,
                "target_price": req.target_price,
                "thesis_note": req.thesis_note,
                "opened_at": f"{t_date}T09:15:00+05:30",
                "status": "OPEN",
            },
        )
        created = data[0] if data else {}
        if created.get("id"):
            await _sb_request(
                "POST",
                "pms_trade_history",
                json_body={
                    "owner_id": target_owner,
                    "position_id": created["id"],
                    "symbol": sym,
                    "action": "INITIAL_BUY",
                    "trade_type": "INITIAL_BUY",
                    "qty_sold": req.quantity,
                    "avg_buy_price": req.avg_buy_price,
                    "sell_price": req.avg_buy_price,
                    "realized_pnl": 0.0,
                    "trade_date": t_date,
                    "note": req.thesis_note or f"Initial buy of {req.quantity} shares @ ₹{req.avg_buy_price}",
                },
                prefer="return=minimal",
            )
        return {"status": "ok", "mode": "NEW_POSITION", "position": created}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Supabase Insert Error: {str(e)}")


@app.patch("/portfolio/update/{position_id}")
@app.patch("/api/portfolio/update/{position_id}")
async def update_pms_position(position_id: str, req: PositionUpdateRequest):
    payload: Dict[str, Any] = {}
    if req.quantity is not None:
        payload["quantity"] = req.quantity
    if req.avg_buy_price is not None:
        payload["avg_buy_price"] = req.avg_buy_price
    if req.stop_loss is not None:
        payload["stop_loss"] = req.stop_loss
    if req.target_price is not None:
        payload["target_price"] = req.target_price
    if req.thesis_note is not None:
        payload["thesis_note"] = req.thesis_note

    if not payload:
        return {"status": "no_changes"}

    try:
        data = await _sb_request(
            "PATCH",
            "pms_positions",
            params={"id": f"eq.{position_id}"},
            json_body=payload
        )
        return {"status": "ok", "position": data[0] if data else {}}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Supabase Update Error: {str(e)}")


@app.delete("/portfolio/close/{position_id}")
@app.delete("/api/portfolio/close/{position_id}")
async def close_pms_position(position_id: str, exit_price: float = 0.0):
    try:
        rows = await _sb_request("GET", "pms_positions", params={"select": "*", "id": f"eq.{position_id}"}) or []
        pos = rows[0] if rows else {}
        curr_qty = int(pos.get("quantity") or 0)
        avg_buy = float(pos.get("avg_buy_price") or 0.0)
        prev_realized = float(pos.get("realized_pnl") or 0.0)
        prev_sold_qty = int(pos.get("sold_qty") or 0)
        booked_pnl = round((exit_price - avg_buy) * curr_qty, 2) if (exit_price > 0 and curr_qty > 0) else 0.0
        t_date = datetime.now(IST).strftime("%Y-%m-%d")

        data = await _sb_request(
            "PATCH",
            "pms_positions",
            params={"id": f"eq.{position_id}"},
            json_body={
                "status": "CLOSED",
                "exit_price": exit_price,
                "realized_pnl": round(prev_realized + booked_pnl, 2),
                "sold_qty": prev_sold_qty + curr_qty,
                "closed_at": datetime.now(timezone.utc).isoformat()
            }
        )
        if pos and curr_qty > 0:
            await _sb_request(
                "POST",
                "pms_trade_history",
                json_body={
                    "owner_id": pos.get("owner_id") or "00000000-0000-0000-0000-000000000001",
                    "position_id": position_id,
                    "symbol": pos.get("symbol", ""),
                    "action": "FULL_EXIT",
                    "trade_type": "FULL_EXIT",
                    "qty_sold": curr_qty,
                    "avg_buy_price": avg_buy,
                    "sell_price": exit_price,
                    "realized_pnl": booked_pnl,
                    "trade_date": t_date,
                    "note": f"FULL_EXIT: {curr_qty} qty @ ₹{exit_price} (Avg ₹{avg_buy})",
                },
                prefer="return=minimal",
            )
        return {"status": "ok", "booked_realized_pnl": booked_pnl, "closed": data[0] if data else {}}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Supabase Close Error: {str(e)}")


class PartialSellRequest(BaseModel):
    sell_qty: int
    sell_price: float
    trade_date: Optional[str] = None
    note: str = ""

@app.post("/portfolio/partial-sell/{position_id}")
@app.post("/api/portfolio/partial-sell/{position_id}")
async def partial_sell_pms_position(position_id: str, req: PartialSellRequest):
    if req.sell_qty <= 0 or req.sell_price <= 0:
        raise HTTPException(status_code=400, detail="sell_qty and sell_price must be positive")

    rows = await _sb_request("GET", "pms_positions", params={"select": "*", "id": f"eq.{position_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="Position not found")

    pos = rows[0]
    curr_qty = int(pos.get("quantity") or 0)
    if req.sell_qty > curr_qty:
        raise HTTPException(status_code=400, detail=f"Cannot sell {req.sell_qty}; only {curr_qty} shares held")

    avg_buy = float(pos.get("avg_buy_price") or 0.0)
    prev_realized = float(pos.get("realized_pnl") or 0.0)
    prev_sold_qty = int(pos.get("sold_qty") or 0)

    booked_pnl = round((req.sell_price - avg_buy) * req.sell_qty, 2)
    remaining_qty = curr_qty - req.sell_qty
    action_type = "FULL_EXIT" if remaining_qty == 0 else "PARTIAL_SELL"

    patch_body: Dict[str, Any] = {
        "quantity": remaining_qty,
        "sold_qty": prev_sold_qty + req.sell_qty,
        "realized_pnl": round(prev_realized + booked_pnl, 2),
    }
    if remaining_qty == 0:
        patch_body["status"] = "CLOSED"
        patch_body["exit_price"] = req.sell_price
        patch_body["closed_at"] = datetime.now(timezone.utc).isoformat()

    updated = await _sb_request(
        "PATCH",
        "pms_positions",
        params={"id": f"eq.{position_id}"},
        json_body=patch_body,
    )

    try:
        await _sb_request(
            "POST",
            "pms_trade_history",
            json_body={
                "owner_id": pos.get("owner_id") or "00000000-0000-0000-0000-000000000001",
                "position_id": position_id,
                "symbol": pos["symbol"],
                "action": action_type,
                "qty_sold": req.sell_qty,
                "avg_buy_price": avg_buy,
                "sell_price": req.sell_price,
                "realized_pnl": booked_pnl,
                "note": req.note or f"{action_type} of {req.sell_qty} shares @ ₹{req.sell_price}",
            },
            prefer="return=minimal",
        )
    except Exception:
        pass

    return {
        "status": "ok",
        "action": action_type,
        "symbol": pos["symbol"],
        "qty_sold": req.sell_qty,
        "remaining_qty": remaining_qty,
        "booked_realized_pnl": booked_pnl,
        "total_position_realized_pnl": round(prev_realized + booked_pnl, 2),
        "position": updated[0] if updated else {},
    }
@app.get("/portfolio/summary")
@app.get("/api/portfolio/summary")
@app.get("/portfolio/summary")
@app.get("/api/portfolio/summary")
async def get_pms_summary(owner_id: str = "00000000-0000-0000-0000-000000000001"):
    try:
        cfg_rows = await _sb_request(
            "GET",
            "pms_capital_config",
            params={"select": "*", "owner_id": f"eq.{owner_id}"}
        )
        cfg = cfg_rows[0] if cfg_rows else {
            "total_corpus_inr": 1000000.0,
            "max_stock_weight_pct": 10.0,
            "risk_per_trade_pct": 1.5
        }
        positions = await _sb_request(
            "GET",
            "pms_positions",
            params={
                "select": "*",
                "owner_id": f"eq.{owner_id}",
                "status": "eq.OPEN",
                "order": "opened_at.desc"
            }
        )
        all_pos_rows = await _sb_request(
            "GET",
            "pms_positions",
            params={"select": "realized_pnl", "owner_id": f"eq.{owner_id}"}
        ) or []
        total_realized_pnl = round(sum(float(r.get("realized_pnl") or 0.0) for r in all_pos_rows), 2)

        trade_logs = await _sb_request(
            "GET",
            "pms_trade_history",
            params={"select": "*", "owner_id": f"eq.{owner_id}", "order": "trade_date.desc,executed_at.desc", "limit": "200"}
        ) or []
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Supabase Summary Error: {str(e)}")

    total_corpus = float(cfg["total_corpus_inr"])

    if not positions:
        return {
            "config": cfg,
            "summary": {
                "total_corpus": round(total_corpus, 2),
                "invested_value": 0.0,
                "current_value": 0.0,
                "cash_available": round(total_corpus + total_realized_pnl, 2),
                "unrealized_pnl": 0.0,
                "unrealized_pnl_pct": 0.0,
                "realized_pnl": total_realized_pnl,
                "net_total_pnl": total_realized_pnl,
                "day_pnl": 0.0,
                "day_pnl_pct": 0.0,
                "open_positions": 0
            },
            "holdings": [],
            "trade_history": trade_logs
        }

    unique_syms = list({p["symbol"] for p in positions})
    headers = {"User-Agent": "Mozilla/5.0"}
    live_prices: Dict[str, float] = {}
    prev_closes: Dict[str, float] = {}

    async def _fetch_cmp(client: httpx.AsyncClient, s: str):
        try:
            r = await client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{s}.NS?range=5d&interval=1d")
            if r.status_code == 200:
                res = r.json()["chart"]["result"][0]
                meta = res.get("meta") or {}
                closes = [c for c in res["indicators"]["quote"][0]["close"] if c is not None]

                # 1. Real-time market price ko priority do (subah market open par sabse accurate)
                curr = float(meta.get("regularMarketPrice") or (closes[-1] if closes else 0.0))
                if curr <= 0:
                    return
                live_prices[s] = curr

                # 2. Previous close: meta.previousClose -> warna 2nd last candle
                prev_c = float(
                    meta.get("previousClose")
                    or (closes[-2] if len(closes) >= 2 else curr)
                )
                prev_closes[s] = prev_c if prev_c > 0 else curr
        except Exception:
            pass

    async with httpx.AsyncClient(timeout=5.0, headers=headers, http2=False) as client:
        await asyncio.gather(*[_fetch_cmp(client, s) for s in unique_syms])

    max_wt = float(cfg["max_stock_weight_pct"])
    total_invested = 0.0
    total_current = 0.0
    total_prev_value = 0.0
    total_day_pnl = 0.0
    enriched_holdings = []

    for p in positions:
        sym = p["symbol"]
        qty = int(p["quantity"])
        buy = float(p["avg_buy_price"])
        sl = float(p.get("stop_loss") or 0.0)
        tgt = float(p.get("target_price") or 0.0)
        cmp = live_prices.get(sym, buy)
        prev_c = prev_closes.get(sym, cmp)

        invested = qty * buy
        current = qty * cmp
        prev_val = qty * prev_c
        pnl = current - invested
        pnl_pct = ((cmp - buy) / buy * 100.0) if buy > 0 else 0.0
        day_pnl = (cmp - prev_c) * qty
        day_pnl_pct = ((cmp - prev_c) / prev_c * 100.0) if prev_c > 0 else 0.0
        weight_pct = (current / total_corpus * 100.0) if total_corpus > 0 else 0.0
        sl_dist_pct = ((cmp - sl) / cmp * 100.0) if (sl > 0 and cmp > 0) else None

        risk_flag = None
        if sl > 0 and cmp <= sl:
            risk_flag = "SL_BREACHED"
        elif weight_pct > max_wt:
            risk_flag = "OVERWEIGHT"
        elif tgt > 0 and cmp >= tgt:
            risk_flag = "TARGET_HIT"

        total_invested += invested
        total_current += current
        total_prev_value += prev_val
        total_day_pnl += day_pnl

        stock_txns = [
            t for t in trade_logs
            if str(t.get("symbol") or "").upper() == sym
        ]

        enriched_holdings.append({
            **p,
            "cmp": round(cmp, 2),
            "prev_close": round(prev_c, 2),
            "invested_value": round(invested, 2),
            "current_value": round(current, 2),
            "pnl": round(pnl, 2),
            "pnl_pct": round(pnl_pct, 2),
            "day_pnl": round(day_pnl, 2),
            "day_pnl_pct": round(day_pnl_pct, 2),
            "weight_pct": round(weight_pct, 2),
            "sl_dist_pct": round(sl_dist_pct, 2) if sl_dist_pct is not None else None,
            "risk_flag": risk_flag,
            "realized_pnl": round(float(p.get("realized_pnl") or 0.0), 2),
            "sold_qty": int(p.get("sold_qty") or 0),
            "transactions": stock_txns,
        })

    total_pnl = total_current - total_invested
    total_pnl_pct = (total_pnl / total_invested * 100.0) if total_invested > 0 else 0.0
    total_day_pnl_pct = (total_day_pnl / total_prev_value * 100.0) if total_prev_value > 0 else 0.0
    return {
        "config": cfg,
        "summary": {
            "total_corpus": round(total_corpus, 2),
            "invested_value": round(total_invested, 2),
            "current_value": round(total_current, 2),
            "cash_available": round(total_corpus - total_invested + total_realized_pnl, 2),
            "unrealized_pnl": round(total_pnl, 2),
            "unrealized_pnl_pct": round(total_pnl_pct, 2),
            "realized_pnl": total_realized_pnl,
            "net_total_pnl": round(total_pnl + total_realized_pnl, 2),
            "day_pnl": round(total_day_pnl, 2),
            "day_pnl_pct": round(total_day_pnl_pct, 2),
            "open_positions": len(enriched_holdings)
        },
        "holdings": enriched_holdings,
        "trade_history": trade_logs
    }
@app.post("/api/cron/run-scan")
async def run_cron_scan(authorization: Optional[str] = Header(None)):
    cron_secret = os.getenv("CRON_SECRET")
    if not cron_secret or authorization != f"Bearer {cron_secret}":
        raise HTTPException(status_code=401, detail="Invalid or missing CRON_SECRET")
    inserted = await aggregate_and_store(settings.OWNER_UUID, NSE_UNIVERSE[:8])
    count = len(inserted) if isinstance(inserted, (list, tuple, set, dict)) else inserted
    return {
        "status": "ok",
        "news_inserted": count,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }






















HORIZON_DAYS_MAP = {
    "1M": 30,
    "3M": 90,
    "6M": 180,
    "9M": 270,
    "1Y": 365,
}


class HorizonStressTestRequest(BaseModel):
    symbol: str
    recommended_horizon: str = "3M"
    chosen_horizon: str = "1Y"
    catalyst: str = ""


class ResearchLockRequest(BaseModel):
    symbol: str
    company_name: str = ""
    recommended_horizon: str = "1Y"
    selected_horizon: str = "1Y"
    entry_price: float
    stop_loss: float
    target_price: float
    verdict: str = "READY"
    thesis_summary: str = ""
    observed_facts: List[str] = []
    assumptions_to_verify: List[str] = []
    invalidation_condition: str = ""
    horizon_override_warning: str = ""


class ResearchDebriefRequest(BaseModel):
    exit_price: Optional[float] = None
    status: str = "CLOSED"  # CLOSED | SL_HIT | TARGET_HIT | HORIZON_EXPIRED
    debrief_note: str


@app.post("/research/horizon-stress-test")
async def run_horizon_stress_test(req: HorizonStressTestRequest):
    """
    Audits the risk of overriding the AI's recommended holding horizon
    (e.g., AI recommended 2M-3M momentum, but user wants to hold 1Y).
    """
    sym = req.symbol.replace(".NS", "").strip().upper()
    rec_h = req.recommended_horizon.strip().upper()
    cho_h = req.chosen_horizon.strip().upper()

    st = await _get_live_stock_snapshot(sym)
    if not st:
        raise HTTPException(status_code=404, detail=f"Could not fetch live snapshot for {sym}")

    cmp_val = float(st.get("current_price") or 0.0)
    dma_50 = float(st.get("dma_50") or cmp_val)
    dma_200 = float(st.get("dma_200") or cmp_val)
    roce = float(st.get("roce") or 0.0)
    pe = float(st.get("pe") or 0.0)
    peg = float(st.get("peg") or 0.0)
    cfo = float(st.get("cfo_last_year") or 0.0)
    pat = float(st.get("pat_last_year") or 0.0)
    cfo_pat = round(cfo / pat, 2) if pat > 0 else 0.0

    # Horizon-calibrated SL & Target
    if cho_h in ("1M", "3M"):
        calibrated_sl = round(min(dma_50 * 0.98, cmp_val * 0.93), 2)
        target_mult = 1.14 if cho_h == "1M" else 1.20
    elif cho_h == "6M":
        calibrated_sl = round(cmp_val * 0.90, 2)
        target_mult = 1.26
    else:
        calibrated_sl = round(min(dma_200 * 0.98, cmp_val * 0.89), 2)
        target_mult = 1.35

    calibrated_target = round(cmp_val * target_mult, 2)

    from auto_news_engine import _build_providers, _call_gemini_direct, _call_openai_compat
    providers = _build_providers()

    sys_prompt = (
        "You are an Institutional Risk Judge auditing a Horizon Override on an Indian NSE/BSE stock.\n"
        "The system recommended one holding timeframe, and the portfolio manager wants to hold for a DIFFERENT timeframe.\n"
        "Explain concretely what risks, valuation de-rating, earnings decay, or stop-loss adjustments occur under the manager's chosen horizon.\n"
        "Reply ONLY in strict JSON:\n"
        "{\n"
        '  "override_risk_level": "LOW | MODERATE | HIGH | CRITICAL",\n'
        '  "horizon_fit_verdict": "1-sentence blunt verdict on whether the chosen horizon works",\n'
        '  "key_risks_of_override": ["Specific risk 1 backed by P/E/PEG/ROCE/DMA", "Specific risk 2"],\n'
        '  "required_adjustments": "Exact SL/position-sizing adjustment needed if proceeding"\n'
        "}"
    )
    payload = {
        "symbol": sym,
        "system_recommended_horizon": rec_h,
        "user_chosen_horizon": cho_h,
        "catalyst": req.catalyst,
        "metrics": {
            "cmp": cmp_val,
            "dma_50": dma_50,
            "dma_200": dma_200,
            "roce": roce,
            "pe": pe,
            "peg": peg,
            "cfo_pat": cfo_pat,
        },
        "calibrated_levels_for_chosen_horizon": {
            "stop_loss": calibrated_sl,
            "target": calibrated_target,
        },
    }

    ai_review: Dict[str, Any] = {
        "override_risk_level": "MODERATE" if rec_h != cho_h else "LOW",
        "horizon_fit_verdict": f"Switching from {rec_h} to {cho_h} shifts structural stop-loss to ₹{calibrated_sl} and target to ₹{calibrated_target}.",
        "key_risks_of_override": [
            f"Valuation check: P/E is {pe}x with PEG {peg} and ROCE {roce}%",
            f"CFO/PAT conversion stands at {cfo_pat}x",
        ],
        "required_adjustments": f"Use calibrated SL ₹{calibrated_sl} and cap exposure at 10% of corpus.",
    }

    async with httpx.AsyncClient() as client:
        for prov_name, kind, endpoint, key, model in providers:
            try:
                if kind == "gemini":
                    res = await _call_gemini_direct(client, key, model, sys_prompt, json.dumps(payload), 0.1, 22.0)
                else:
                    res = await _call_openai_compat(client, endpoint, key, model, sys_prompt, json.dumps(payload), 0.1, 22.0)
                if res and "horizon_fit_verdict" in res:
                    ai_review = res
                    break
            except Exception:
                continue

    return {
        "symbol": sym,
        "recommended_horizon": rec_h,
        "chosen_horizon": cho_h,
        "calibrated_sl": calibrated_sl,
        "calibrated_target": calibrated_target,
        "stress_test": ai_review,
    }


@app.post("/research/lock-trade")
async def lock_trade_to_research_sandbox(req: ResearchLockRequest):
    """
    Locks an AI-recommended setup into [F9] RESEARCH sandbox with duplicate active prevention,
    10%-capped sizing, and a Do-Not-Touch hold_until timestamp.
    """
    sym = req.symbol.replace(".NS", "").strip().upper()
    sel_h = req.selected_horizon.strip().upper()
    days = HORIZON_DAYS_MAP.get(sel_h, 365)

    # 0. Prevent duplicate ACTIVE lock for the same company
    existing_active = await _sb_request(
        "GET",
        "research_sandbox_trades",
        params={"select": "id,symbol,selected_horizon", "symbol": f"eq.{sym}", "status": "eq.ACTIVE"},
    ) or []
    if existing_active:
        raise HTTPException(
            status_code=409,
            detail=f"{sym} is already ACTIVE in [F9] Research Sandbox ({existing_active[0].get('selected_horizon')}). Debrief/close it first before re-logging.",
        )

    # 1. Sanity Guardrail (pehle SL aur Target validate karein)
    clean_sl = float(req.stop_loss or 0.0)
    clean_tgt = float(req.target_price or 0.0)
    if clean_sl <= 0 or clean_sl >= req.entry_price:
        clean_sl = round(req.entry_price * (0.93 if sel_h in ("1M", "3M") else 0.89), 2)
    if clean_tgt <= req.entry_price:
        # Time-scaled fallback target if caller omitted a valid target
        sl_risk = max(0.03, (req.entry_price - clean_sl) / req.entry_price)
        rr_mult = 1.5 if days <= 90 else 2.2
        time_upside = max(sl_risk * rr_mult, 0.25 * (days / 365.0))
        clean_tgt = round(req.entry_price * (1.0 + time_upside), 2)

    pms_snap = await get_pms_summary()
    summary = pms_snap.get("summary") or {}
    cfg = pms_snap.get("config") or {}
    corpus = float(summary.get("total_corpus") or 10000000.0)
    max_wt_pct = float(cfg.get("max_stock_weight_pct") or 10.0)
    risk_pct = float(cfg.get("risk_per_trade_pct") or 1.5)

    # 2. Position sizing ab clean_sl ke hisaab se calculate hogi
    slippage = req.entry_price * 0.0025
    unit_risk = abs(req.entry_price - clean_sl) + slippage
    risk_budget = corpus * (risk_pct / 100.0)
    qty_by_risk = int(risk_budget // unit_risk) if unit_risk > 0 else 1
    qty_by_cap = int((corpus * (max_wt_pct / 100.0)) // req.entry_price) if req.entry_price > 0 else 1
    capped_qty = max(1, min(qty_by_risk, qty_by_cap))

    hold_until_dt = datetime.now(timezone.utc) + timedelta(days=days)

    row = {
        "symbol": sym,
        "company_name": req.company_name or sym,
        "recommended_horizon": req.recommended_horizon.upper(),
        "selected_horizon": sel_h,
        "entry_price": req.entry_price,
        "stop_loss": clean_sl,
        "target_price": clean_tgt,
        "recommended_qty": capped_qty,
        "verdict": req.verdict,
        "thesis_summary": req.thesis_summary,
        "observed_facts": req.observed_facts,
        "assumptions_to_verify": req.assumptions_to_verify,
        "invalidation_condition": req.invalidation_condition,
        "horizon_override_warning": req.horizon_override_warning,
        "status": "ACTIVE",
        "hold_until": hold_until_dt.isoformat(),
    }

    inserted = await _sb_request("POST", "research_sandbox_trades", json_body=row)
    return {
        "status": "LOCKED_TO_F9_RESEARCH",
        "trade": inserted[0] if inserted else row,
    }
@app.get("/research/trades")
async def get_research_sandbox_trades():
    """
    Fetches all [F9] RESEARCH sandbox trades, enriches ACTIVE trades with live NSE CMP,
    flags SL_HIT / TARGET_HIT / HORIZON_EXPIRED, and computes AI hit-rate telemetry.
    """
    rows = await _sb_request(
        "GET",
        "research_sandbox_trades",
        params={"select": "*", "order": "locked_at.desc", "limit": "50"},
    ) or []

    learned_rules = await _sb_request(
        "GET",
        "cio_learned_rules",
        params={"select": "*", "order": "created_at.desc", "limit": "20"},
    ) or []

    active_syms = list({r["symbol"] for r in rows if r.get("status") == "ACTIVE"})
    live_prices: Dict[str, float] = {}

    if active_syms:
        async def _fetch_cmp(client: httpx.AsyncClient, s: str):
            try:
                r = await client.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{s}.NS?range=5d&interval=1d")
                if r.status_code == 200:
                    closes = [c for c in r.json()["chart"]["result"][0]["indicators"]["quote"][0]["close"] if c is not None]
                    if closes:
                        live_prices[s] = float(closes[-1])
            except Exception:
                pass

        async with httpx.AsyncClient(timeout=5.0, headers={"User-Agent": "Mozilla/5.0"}, http2=False) as client:
            await asyncio.gather(*[_fetch_cmp(client, s) for s in active_syms])

    now_utc = datetime.now(timezone.utc)
    enriched = []
    wins = 0
    closed_total = 0

    for r in rows:
        sym = r["symbol"]
        entry = float(r.get("entry_price") or 0.0)
        sl = float(r.get("stop_loss") or 0.0)
        tgt = float(r.get("target_price") or 0.0)
        status = r.get("status", "ACTIVE")

        if status == "ACTIVE":
            cmp_val = live_prices.get(sym, entry)
            pnl_pct = round(((cmp_val - entry) / entry) * 100.0, 2) if entry > 0 else 0.0

            alert_trigger = None
            if sl > 0 and cmp_val <= sl:
                alert_trigger = "SL_BREACHED_NEEDS_DEBRIEF"
            elif tgt > 0 and cmp_val >= tgt:
                alert_trigger = "TARGET_HIT_NEEDS_DEBRIEF"
            elif r.get("hold_until"):
                try:
                    hu = datetime.fromisoformat(str(r["hold_until"]).replace("Z", "+00:00"))
                    if now_utc >= hu:
                        alert_trigger = "HORIZON_EXPIRED_NEEDS_DEBRIEF"
                except Exception:
                    pass

            enriched.append({
                **r,
                "live_cmp": round(cmp_val, 2),
                "live_pnl_pct": pnl_pct,
                "alert_trigger": alert_trigger,
            })
        else:
            closed_total += 1
            pnl_val = float(r.get("pnl_pct") or 0.0)
            if pnl_val > 0:
                wins += 1
            enriched.append({
                **r,
                "live_cmp": float(r.get("exit_price") or entry),
                "live_pnl_pct": pnl_val,
                "alert_trigger": None,
            })

    hit_rate = round((wins / closed_total) * 100.0, 1) if closed_total > 0 else 0.0
    return {
        "telemetry": {
            "total_sandbox_trades": len(enriched),
            "active_trades": sum(1 for x in enriched if x["status"] == "ACTIVE"),
            "closed_trades": closed_total,
            "ai_win_rate_pct": hit_rate,
            "learned_rules_count": len(learned_rules),
        },
        "trades": enriched,
        "learned_rules": learned_rules,
    }


@app.post("/research/debrief/{trade_id}")
async def submit_research_post_trade_debrief(trade_id: str, req: ResearchDebriefRequest):
    """
    Logs a post-trade debrief on a [F9] RESEARCH trade, extracts an AI precedent rule,
    and saves it to cio_learned_rules so Stage-2 Judge self-upgrades automatically.
    """
    rows = await _sb_request("GET", "research_sandbox_trades", params={"select": "*", "id": f"eq.{trade_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="Sandbox trade not found")

    tr = rows[0]
    sym = tr["symbol"]
    entry = float(tr.get("entry_price") or 0.0)
    exit_p = float(req.exit_price or entry)
    pnl_pct = round(((exit_p - entry) / entry) * 100.0, 2) if entry > 0 else 0.0

    from auto_news_engine import _build_providers, _call_gemini_direct, _call_openai_compat
    providers = _build_providers()

    sys_prompt = (
        "You are the Chief Investment Officer updating your permanent Rulebook Precedent Memory after a completed trade.\n"
        "Given the original thesis, recommended horizon, actual exit outcome, and the manager's post-trade debrief feedback,\n"
        "extract ONE crisp, actionable rule (max 25 words) so the AI does not repeat horizon or forensic mistakes.\n"
        'Reply strictly in JSON: {"extracted_rule": "..."}'
    )
    user_payload = {
        "symbol": sym,
        "recommended_horizon": tr.get("recommended_horizon"),
        "selected_horizon": tr.get("selected_horizon"),
        "entry_price": entry,
        "exit_price": exit_p,
        "realized_pnl_pct": pnl_pct,
        "original_thesis": tr.get("thesis_summary"),
        "manager_debrief_feedback": req.debrief_note,
    }

    extracted_rule = f"When auditing {sym}-like setups ({tr.get('selected_horizon')}), apply manager lesson: {req.debrief_note[:140]}"
    async with httpx.AsyncClient() as client:
        for prov_name, kind, endpoint, key, model in providers:
            try:
                if kind == "gemini":
                    res = await _call_gemini_direct(client, key, model, sys_prompt, json.dumps(user_payload), 0.1, 20.0)
                else:
                    res = await _call_openai_compat(client, endpoint, key, model, sys_prompt, json.dumps(user_payload), 0.1, 20.0)
                if res and res.get("extracted_rule"):
                    extracted_rule = str(res["extracted_rule"]).strip()
                    break
            except Exception:
                continue

    updated = await _sb_request(
        "PATCH",
        "research_sandbox_trades",
        params={"id": f"eq.{trade_id}"},
        json_body={
            "status": req.status.upper(),
            "exit_price": exit_p,
            "pnl_pct": pnl_pct,
            "debrief_note": req.debrief_note,
            "ai_lesson_extracted": extracted_rule,
            "closed_at": datetime.now(timezone.utc).isoformat(),
        },
    )

    await _sb_request(
        "POST",
        "cio_learned_rules",
        json_body={
            "symbol": sym,
            "horizon_used": tr.get("selected_horizon"),
            "outcome_summary": f"{req.status.upper()} ({pnl_pct:+.1f}%)",
            "extracted_rule": extracted_rule,
        },
        prefer="return=minimal",
    )
    # Check if this debrief warrants proposing a Core Rulebook update (Human Permission Required)
    try:
        existing_rules = await _sb_request(
            "GET",
            "core_trading_rules",
            params={"select": "rule_code,category,rule_title,rule_statement,numeric_threshold", "is_active": "eq.true"},
        ) or []
        prop_prompt = (
            "You are the Chief Quant Architect auditing whether a completed trade debrief requires updating a Core Trading Rule.\n"
            "If the outcome/debrief reveals a systemic edge or flaw in existing rules, propose ONE rule update.\n"
            "If no core rule change is needed, return {\"should_propose\": false}.\n"
            "Otherwise reply strictly in JSON:\n"
            "{\n"
            '  "should_propose": true,\n'
            '  "target_rule_code": "EXISTING_CODE_OR_NULL",\n'
            '  "proposed_category": "FORENSIC | VALUATION | TECHNICAL | RISK | HORIZON",\n'
            '  "proposed_title": "Concise Rule Title",\n'
            '  "proposed_statement": "Exact updated rule wording",\n'
            '  "proposed_threshold": null,\n'
            '  "ai_reasoning": "Why this update prevents future losses or captures edge"\n'
            "}"
        )
        prop_input = {
            "symbol": sym,
            "status": req.status.upper(),
            "pnl_pct": pnl_pct,
            "debrief_note": req.debrief_note,
            "extracted_lesson": extracted_rule,
            "current_core_rules": existing_rules,
        }
        async with httpx.AsyncClient() as client:
            for prov_name, kind, endpoint, key, model in providers:
                try:
                    if kind == "gemini":
                        p_res = await _call_gemini_direct(client, key, model, prop_prompt, json.dumps(prop_input), 0.1, 20.0)
                    else:
                        p_res = await _call_openai_compat(client, endpoint, key, model, prop_prompt, json.dumps(prop_input), 0.1, 20.0)
                    if p_res and p_res.get("should_propose") and p_res.get("proposed_statement"):
                        matched_old = next((r for r in existing_rules if r.get("rule_code") == p_res.get("target_rule_code")), None)
                        await _sb_request(
                            "POST",
                            "rule_update_proposals",
                            json_body={
                                "target_rule_code": p_res.get("target_rule_code"),
                                "proposed_category": str(p_res.get("proposed_category") or "FORENSIC").upper(),
                                "proposed_title": str(p_res.get("proposed_title") or f"{sym} Rule Refinement"),
                                "current_statement": matched_old.get("rule_statement") if matched_old else None,
                                "proposed_statement": str(p_res["proposed_statement"]),
                                "proposed_threshold": p_res.get("proposed_threshold"),
                                "ai_reasoning": str(p_res.get("ai_reasoning") or ""),
                                "trigger_source": f"DEBRIEF:{sym}",
                                "status": "PENDING",
                            },
                            prefer="return=minimal",
                        )
                        await _broadcast_urgent_push(
                            "Cha-AI Rulebook Update Proposal",
                            f"AI proposed updating rule '{p_res.get('proposed_title')}' after {sym} debrief • Open [F9] to Approve/Reject.",
                            tab="F9",
                            focus_id="RULEBOOK-GATE",
                        )
                        break
                except Exception:
                    continue
    except Exception:
        pass

    return {
        "status": "DEBRIEF_LOGGED_AND_RULE_LEARNED",
        "symbol": sym,
        "pnl_pct": pnl_pct,
        "extracted_rule": extracted_rule,
        "trade": updated[0] if updated else {},
    }


class TerminalLoginRequest(BaseModel):
    email: str
    password: str
    device_id: str
    device_label: Optional[str] = "Trusted Device"


class DeviceAutoVerifyRequest(BaseModel):
    email: str
    device_id: str


@app.post("/auth/login")
@app.post("/api/auth/login")
async def terminal_email_login(req: TerminalLoginRequest):
    email_clean = req.email.strip().lower()
    dev_id = req.device_id.strip()
    rows = await _sb_request(
        "GET",
        "profiles",
        params={"select": "*", "email": f"ilike.{email_clean}"},
    ) or []

    if not rows:
        raise HTTPException(status_code=401, detail="Profile not found in profiles table.")

    prof = rows[0]
    if not prof.get("is_active", True):
        raise HTTPException(status_code=403, detail="Access revoked by administrator.")

    if str(prof.get("password_hash") or "") != req.password:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    now_iso = datetime.now(timezone.utc).isoformat()
    existing_devices = prof.get("trusted_devices") or []
    if not isinstance(existing_devices, list):
        existing_devices = []
    filtered_devices = [d for d in existing_devices if isinstance(d, dict) and d.get("device_id") != dev_id]
    if dev_id:
        filtered_devices.append({
            "device_id": dev_id,
            "label": req.device_label or "Trusted Device",
            "bound_at": now_iso,
            "last_seen": now_iso,
        })

    # Bind device_id to both trusted_device_id and trusted_devices list in Supabase
    await _sb_request(
        "PATCH",
        "profiles",
        params={"id": f"eq.{prof['id']}"},
        json_body={
            "trusted_device_id": dev_id,
            "trusted_devices": filtered_devices[-5:],
            "last_login_at": now_iso,
        },
        prefer="return=minimal",
    )

    return {
        "authenticated": True,
        "profile": {
            "id": prof["id"],
            "email": prof["email"],
            "full_name": prof.get("full_name") or prof["email"],
            "role": prof.get("role") or "GUEST",
            "owner_id": prof.get("owner_id") or "00000000-0000-0000-0000-000000000099",
        },
    }


@app.post("/auth/verify-device")
@app.post("/api/auth/verify-device")
async def verify_returning_device(req: DeviceAutoVerifyRequest):
    email_clean = req.email.strip().lower()
    dev_id = req.device_id.strip()
    if not email_clean or not dev_id:
        return {"authenticated": False, "trusted": False}

    rows = await _sb_request(
        "GET",
        "profiles",
        params={"select": "*", "email": f"ilike.{email_clean}"},
    ) or []

    if not rows:
        return {"authenticated": False, "trusted": False, "reason": "Profile deleted"}

    prof = rows[0]
    if not prof.get("is_active", True):
        return {"authenticated": False, "trusted": False, "reason": "Profile deactivated"}

    devices = prof.get("trusted_devices") or []
    in_list = any(isinstance(d, dict) and d.get("device_id") == dev_id for d in devices)
    is_legacy_match = str(prof.get("trusted_device_id") or "") == dev_id

    if not (in_list or is_legacy_match):
        return {"authenticated": False, "trusted": False, "reason": "Unrecognized device"}

    now_iso = datetime.now(timezone.utc).isoformat()
    if in_list:
        updated_devices = [
            {**d, "last_seen": now_iso} if (isinstance(d, dict) and d.get("device_id") == dev_id) else d
            for d in devices
        ]
        await _sb_request(
            "PATCH",
            "profiles",
            params={"id": f"eq.{prof['id']}"},
            json_body={"trusted_devices": updated_devices},
            prefer="return=minimal",
        )

    return {
        "authenticated": True,
        "trusted": True,
        "profile": {
            "id": prof["id"],
            "email": prof["email"],
            "full_name": prof.get("full_name") or prof["email"],
            "role": prof.get("role") or "GUEST",
            "owner_id": prof.get("owner_id") or "00000000-0000-0000-0000-000000000099",
        },
    }


class RuleProposalActionRequest(BaseModel):
    decision: str  # "APPROVED" | "REJECTED"
    edited_statement: Optional[str] = None
    edited_threshold: Optional[float] = None


class ManualRuleProposeRequest(BaseModel):
    target_rule_code: Optional[str] = None
    category: str = "FORENSIC"
    title: str
    feedback_context: str


@app.get("/rules/live")
@app.get("/api/rules/live")
async def get_live_rules_and_proposals():
    rules = await _sb_request(
        "GET",
        "core_trading_rules",
        params={"select": "*", "is_active": "eq.true", "order": "category.asc,rule_code.asc"},
    ) or []
    proposals = await _sb_request(
        "GET",
        "rule_update_proposals",
        params={"select": "*", "status": "eq.PENDING", "order": "created_at.desc", "limit": "20"},
    ) or []
    return {
        "active_rules": rules,
        "pending_proposals": proposals,
        "pending_count": len(proposals),
    }


@app.post("/rules/propose")
@app.post("/api/rules/propose")
async def generate_rule_update_proposal(req: ManualRuleProposeRequest):
    """
    AI analyzes user feedback or trade outcome against existing core_trading_rules
    and creates a PENDING proposal in rule_update_proposals (requires user approval).
    """
    existing_rules = await _sb_request(
        "GET",
        "core_trading_rules",
        params={"select": "rule_code,category,rule_title,rule_statement,numeric_threshold", "is_active": "eq.true"},
    ) or []

    from auto_news_engine import _build_providers, _call_gemini_direct, _call_openai_compat
    providers = _build_providers()

    sys_prompt = (
        "You are the Chief Quant Architect for Cha-AI PMS Tech.\n"
        "Based on the manager's feedback or trade realization and the current live rules, draft ONE precise rule update or new rule proposal.\n"
        "IMPORTANT: You cannot apply this directly; it goes into a human approval queue.\n"
        "Reply ONLY in strict JSON:\n"
        "{\n"
        '  "target_rule_code": "EXISTING_CODE_OR_NULL",\n'
        '  "proposed_category": "FORENSIC | VALUATION | TECHNICAL | RISK | HORIZON",\n'
        '  "proposed_title": "Short Rule Title",\n'
        '  "proposed_statement": "Exact quantitative & actionable rule wording",\n'
        '  "proposed_threshold": null,\n'
        '  "ai_reasoning": "1-2 sentence data-backed explanation of why this improves the system"\n'
        "}"
    )
    user_payload = {
        "requested_target_code": req.target_rule_code,
        "feedback_or_realization": req.feedback_context,
        "current_core_rules": existing_rules,
    }

    draft = {
        "target_rule_code": req.target_rule_code,
        "proposed_category": req.category.upper(),
        "proposed_title": req.title,
        "proposed_statement": req.feedback_context,
        "proposed_threshold": None,
        "ai_reasoning": "Generated from manager feedback for Rulebook v2.x calibration.",
    }

    async with httpx.AsyncClient() as client:
        for prov_name, kind, endpoint, key, model in providers:
            try:
                if kind == "gemini":
                    res = await _call_gemini_direct(client, key, model, sys_prompt, json.dumps(user_payload), 0.1, 22.0)
                else:
                    res = await _call_openai_compat(client, endpoint, key, model, sys_prompt, json.dumps(user_payload), 0.1, 22.0)
                if res and res.get("proposed_statement"):
                    draft = {**draft, **res}
                    break
            except Exception:
                continue

    matched_old = next((r for r in existing_rules if r.get("rule_code") == draft.get("target_rule_code")), None)

    inserted = await _sb_request(
        "POST",
        "rule_update_proposals",
        json_body={
            "target_rule_code": draft.get("target_rule_code"),
            "proposed_category": str(draft.get("proposed_category") or req.category).upper(),
            "proposed_title": str(draft.get("proposed_title") or req.title),
            "current_statement": matched_old.get("rule_statement") if matched_old else None,
            "proposed_statement": str(draft["proposed_statement"]),
            "proposed_threshold": draft.get("proposed_threshold"),
            "ai_reasoning": str(draft.get("ai_reasoning") or ""),
            "trigger_source": "USER_FEEDBACK",
            "status": "PENDING",
        },
    )
    return {"status": "PROPOSAL_QUEUED_FOR_PERMISSION", "proposal": inserted[0] if inserted else draft}


@app.post("/rules/proposals/{proposal_id}/resolve")
@app.post("/api/rules/proposals/{proposal_id}/resolve")
async def resolve_rule_proposal(proposal_id: str, req: RuleProposalActionRequest):
    """
    User grants or denies permission. Only on APPROVED does core_trading_rules update.
    """
    rows = await _sb_request("GET", "rule_update_proposals", params={"select": "*", "id": f"eq.{proposal_id}"}) or []
    if not rows:
        raise HTTPException(status_code=404, detail="Proposal not found")

    prop = rows[0]
    decision = req.decision.strip().upper()
    now_iso = datetime.now(timezone.utc).isoformat()

    if decision != "APPROVED":
        await _sb_request(
            "PATCH",
            "rule_update_proposals",
            params={"id": f"eq.{proposal_id}"},
            json_body={"status": "REJECTED", "reviewed_at": now_iso},
            prefer="return=minimal",
        )
        return {"status": "REJECTED", "proposal_id": proposal_id}

    final_statement = (req.edited_statement or prop.get("proposed_statement") or "").strip()
    final_threshold = req.edited_threshold if req.edited_threshold is not None else prop.get("proposed_threshold")
    target_code = (prop.get("target_rule_code") or "").strip().upper()

    if target_code:
        existing = await _sb_request("GET", "core_trading_rules", params={"select": "*", "rule_code": f"eq.{target_code}"}) or []
        if existing:
            next_ver = int(existing[0].get("version") or 1) + 1
            await _sb_request(
                "PATCH",
                "core_trading_rules",
                params={"rule_code": f"eq.{target_code}"},
                json_body={
                    "rule_title": prop.get("proposed_title") or existing[0].get("rule_title"),
                    "rule_statement": final_statement,
                    "numeric_threshold": final_threshold,
                    "version": next_ver,
                    "updated_at": now_iso,
                },
                prefer="return=minimal",
            )
        else:
            await _sb_request(
                "POST",
                "core_trading_rules",
                json_body={
                    "rule_code": target_code,
                    "category": prop.get("proposed_category") or "FORENSIC",
                    "rule_title": prop.get("proposed_title") or target_code,
                    "rule_statement": final_statement,
                    "numeric_threshold": final_threshold,
                    "version": 1,
                },
                prefer="return=minimal",
            )
    else:
        auto_code = f"CUSTOM_{int(datetime.now(timezone.utc).timestamp())}"
        await _sb_request(
            "POST",
            "core_trading_rules",
            json_body={
                "rule_code": auto_code,
                "category": prop.get("proposed_category") or "FORENSIC",
                "rule_title": prop.get("proposed_title") or "Custom Learned Rule",
                "rule_statement": final_statement,
                "numeric_threshold": final_threshold,
                "version": 1,
            },
            prefer="return=minimal",
        )

    await _sb_request(
        "PATCH",
        "rule_update_proposals",
        params={"id": f"eq.{proposal_id}"},
        json_body={
            "status": "APPROVED",
            "proposed_statement": final_statement,
            "reviewed_at": now_iso,
        },
        prefer="return=minimal",
    )

    return {"status": "APPROVED_AND_APPLIED", "proposal_id": proposal_id}
from super_admin import router as super_admin_router, init_super_admin_deps

init_super_admin_deps(
    sb_request_fn=_sb_request,
    is_admin_auth_fn=_is_admin_authenticated,
    make_session_token_fn=_make_session_token,
    get_pms_summary_fn=get_pms_summary,
    totp_secret=ADMIN_TOTP_SECRET,
    api_burn_stats=API_BURN_STATS,
)
PEER_KEYWORDS: Dict[str, List[str]] = {
    "NUVOCO": ["NUVOCO", "NUVOCO VISTAS"],
    "ACC": ["ACC LIMITED", "ACC LTD", "ACC SHARE"],
    "AMBUJACEM": ["AMBUJA", "AMBUJA CEMENT"],
    "ULTRACEMCO": ["ULTRATECH", "ULTRACEMCO"],
    "DALBHARAT": ["DALMIA", "DALMIA BHARAT"],
    "SHREECEM": ["SHREE CEMENT", "SHREECEM"],
    "PRSMJOHNSN": ["PRISM JOHNSON", "PRSMJOHNSN"],
    "KCP": ["KCP LTD", "KCP LIMITED"],
    "JSWCEMENT": ["JSW CEMENT"],
    "CDSL": ["CDSL", "CENTRAL DEPOSITORY"],
    "CAMS": ["CAMS", "COMPUTER AGE MANAGEMENT"],
    "POLYCAB": ["POLYCAB"],
    "KEI": ["KEI INDUSTRIES", "KEI "],
    "DEEPAKNTR": ["DEEPAK NITRITE", "DEEPAKNTR"],
    "ALKYLAMINE": ["ALKYL AMINES", "ALKYLAMINE"],
    "LUPIN": ["LUPIN"],
    "CIPLA": ["CIPLA"],
    "SUNPHARMA": ["SUN PHARMA", "SUNPHARMA"],
    "DRREDDY": ["DR REDDY", "DRREDDY"],
    "TCS": ["TCS", "TATA CONSULTANCY"],
    "INFY": ["INFOSYS", "INFY"],
}

COMPETITOR_GROUPS: Dict[str, List[str]] = {
    "CEMENT": ["NUVOCO", "ULTRATECH", "AMBUJA", "ACC", "SHREE CEMENT", "DALMIA", "PRISM JOHNSON", "JSW CEMENT", "KCP", "RAMCO", "BIRLA CORP", "INDIA CEMENTS"],
    "PHARMA": ["LUPIN", "CIPLA", "SUN PHARMA", "DR REDDY", "AUROBINDO", "TORRENT PHARMA", "DIVI'S", "ALKEM", "AJANTA"],
    "IT": ["TCS", "INFOSYS", "WIPRO", "HCLTECH", "TECH MAHINDRA", "COFORGE", "PERSISTENT", "LTIM", "KPIT", "TATATECH"],
    "CHEMICAL": ["DEEPAK NITRITE", "ALKYL AMINES", "SRF", "PI INDUSTRIES", "AARTI", "CLEAN SCIENCE", "FINE ORGANIC", "NAVIN FLUORINE", "HSCL"],
    "CABLES": ["POLYCAB", "KEI", "HAVELLS", "RR KABEL", "FINOLEX"],
}


def _clean_rss_summary(raw_desc: str, title: str) -> str:
    txt = BeautifulSoup(raw_desc or "", "html.parser").get_text(" ", strip=True)
    txt = re.sub(r"\s+", " ", txt).strip()
    if not txt or txt.lower() == (title or "").strip().lower():
        return ""
    return txt[:420]


@app.get("/alerts/{symbol}/full-news")
@app.get("/api/alerts/{symbol}/full-news")
async def get_symbol_full_news(symbol: str):
    sym = symbol.replace(".NS", "").strip().upper()
    company_articles: List[Dict[str, str]] = []
    competitor_articles: List[Dict[str, str]] = []

    match_terms = [sym] + PEER_KEYWORDS.get(sym, [])
    sym_upper = sym.upper()

    # Find competitor keywords for this stock's sector
    sector_peers: List[str] = []
    for grp_words in COMPETITOR_GROUPS.values():
        if any(w in sym_upper or sym_upper in w for w in grp_words):
            sector_peers = [w for w in grp_words if not any(mt.upper() in w or w in mt.upper() for mt in match_terms)]
            break

    try:
        q_str = f'"{sym}" share price NSE OR BSE'
        rss_url = f"https://news.google.com/rss/search?q={urllib.parse.quote(q_str)}+when:10d&hl=en-IN&gl=IN&ceid=IN:en"
        async with httpx.AsyncClient(timeout=8.0, headers={"User-Agent": "Mozilla/5.0"}, follow_redirects=True) as cli:
            r = await cli.get(rss_url)
            if r.status_code == 200:
                soup = BeautifulSoup(r.text, "xml")
                for item in soup.select("item")[:20]:
                    title = item.title.get_text(strip=True) if item.title else ""
                    link = item.link.get_text(strip=True) if item.link else ""
                    pub = item.pubDate.get_text(strip=True) if item.pubDate else ""
                    desc_raw = item.description.get_text() if item.description else ""
                    summary = _clean_rss_summary(desc_raw, title)
                    if not title:
                        continue

                    combined = f"{title} {summary}".upper()
                    art = {"title": title, "summary": summary, "link": link, "published": pub[:22]}

                    if any(mt.upper() in combined for mt in match_terms):
                        company_articles.append(art)
                    elif sector_peers and any(pw in combined for pw in sector_peers):
                        competitor_articles.append(art)
                    else:
                        # Unmatched sector/peer spillover goes to competitor bucket instead of polluting main company news
                        competitor_articles.append(art)
    except Exception:
        pass

    return {
        "symbol": sym,
        "count": len(company_articles) + len(competitor_articles),
        "company_articles": company_articles[:10],
        "competitor_articles": competitor_articles[:10],
        # Backward compatibility
        "articles": (company_articles + competitor_articles)[:12],
    }


@app.post("/alerts/{symbol}/ai-summary")
@app.post("/api/alerts/{symbol}/ai-summary")
async def generate_alert_ai_summary(symbol: str, payload: dict = Body(default={})):
    sym = symbol.replace(".NS", "").strip().upper()
    thesis = str(payload.get("catalyst_thesis") or "").strip()

    news_resp = await get_symbol_full_news(sym)
    articles = news_resp.get("company_articles") or news_resp.get("articles") or []
    headlines_text = "\n".join(
        [f"- {a['title']}" + (f": {a['summary']}" if a.get("summary") else "") for a in articles[:8]]
    )

    prompt = (
        f"You are summarizing a stock news alert for {sym} in clear, readable language.\n"
        f"Provide TWO crisp parts:\n"
        f"1. subject: Clear 1-line topic/headline naming what happened.\n"
        f"2. summary: 2-4 complete sentences explaining the full news context so the reader understands the whole story without opening the link.\n"
        f"DO NOT mention P/E, ROCE, Market Cap, D/E, PEG, or CMP.\n\n"
        f"ALERT TRIGGER TEXT:\n{thesis}\n\n"
        f"RECENT NEWS FOR {sym}:\n{headlines_text}\n\n"
        "Reply ONLY in strict JSON:\n"
        "{\n"
        '  "impact_tag": "GOOD" or "BAD" or "NEUTRAL",\n'
        '  "subject": "Clear 1-line topic/subject of the news",\n'
        '  "summary": "2-4 clear sentences explaining the full news story in simple words",\n'
        '  "one_line_verdict": "Same crisp 1-line takeaway"\n'
        "}"
    )

    try:
        res = await triage_news(f"Alert Summary: {sym}", prompt)
        if isinstance(res, dict) and (res.get("subject") or res.get("summary") or res.get("one_line_verdict")):
            return {
                "symbol": sym,
                "summary": {
                    "impact_tag": res.get("impact_tag") or "NEUTRAL",
                    "subject": res.get("subject") or res.get("exact_trigger_headline") or f"{sym} Key News Update",
                    "summary": res.get("summary") or res.get("what_actually_happened") or res.get("one_line_verdict") or "",
                    "one_line_verdict": res.get("one_line_verdict") or "",
                },
                "articles_used": len(articles),
            }
    except Exception:
        pass

    first_bullet = ""
    for line in thesis.splitlines():
        clean = line.strip().lstrip("•").strip()
        if clean and not clean.lower().startswith(("alpha vs", "2y crisis", "devil's advocate")):
            first_bullet = clean
            break

    top_title = articles[0]["title"] if articles else f"{sym} Key Market Update"
    top_desc = articles[0].get("summary") or first_bullet or "Open Full News below to read complete company and competitor articles."
    return {
        "symbol": sym,
        "summary": {
            "impact_tag": "NEUTRAL",
            "subject": first_bullet[:120] or top_title,
            "summary": top_desc,
            "one_line_verdict": first_bullet[:140] or top_title,
        },
        "articles_used": len(articles),
    }
app.include_router(super_admin_router)
from smart_money import router as smart_money_router, init_smart_money_deps

init_smart_money_deps(sb_request_fn=_sb_request)
app.include_router(smart_money_router)
from desk_router import router as desk_router, init_desk_deps

init_desk_deps(sb_request_fn=_sb_request)
app.include_router(desk_router)
from auth_router import router as auth_v2_router, init_auth_deps

init_auth_deps(sb_request_fn=_sb_request)
app.include_router(auth_v2_router)
