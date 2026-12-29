import asyncio
import io
import re
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

import httpx
import numpy as np
import pandas as pd
from bs4 import BeautifulSoup
from fastapi import APIRouter, Body, File, Form, HTTPException, UploadFile

router = APIRouter(prefix="/smart-money", tags=["Smart Money Overlap & Volatility"])

_sb_request_fn: Optional[Callable] = None


def init_smart_money_deps(sb_request_fn: Callable):
    global _sb_request_fn
    _sb_request_fn = sb_request_fn


DEFAULT_MF_FUNDS = [
    {"fund_name": "Motilal Oswal Midcap Fund", "amc": "Motilal Oswal", "category": "MIDCAP", "style": "GROWTH"},
    {"fund_name": "HDFC Mid-Cap Opportunities Fund", "amc": "HDFC", "category": "MIDCAP", "style": "VALUE"},
    {"fund_name": "Kotak Emerging Equity Fund", "amc": "Kotak", "category": "MIDCAP", "style": "GROWTH"},
    {"fund_name": "Quant Mid Cap Fund", "amc": "Quant", "category": "MIDCAP", "style": "MOMENTUM"},
    {"fund_name": "Nippon India Growth Fund", "amc": "Nippon", "category": "MIDCAP", "style": "MOMENTUM"},
    {"fund_name": "Edelweiss Mid Cap Fund", "amc": "Edelweiss", "category": "MIDCAP", "style": "GROWTH"},
    {"fund_name": "Axis Midcap Fund", "amc": "Axis", "category": "MIDCAP", "style": "GROWTH"},
    {"fund_name": "SBI Magnum Midcap Fund", "amc": "SBI", "category": "MIDCAP", "style": "VALUE"},
    {"fund_name": "Nippon India Small Cap Fund", "amc": "Nippon", "category": "SMALLCAP", "style": "MOMENTUM"},
    {"fund_name": "Quant Small Cap Fund", "amc": "Quant", "category": "SMALLCAP", "style": "MOMENTUM"},
    {"fund_name": "HDFC Small Cap Fund", "amc": "HDFC", "category": "SMALLCAP", "style": "VALUE"},
    {"fund_name": "SBI Small Cap Fund", "amc": "SBI", "category": "SMALLCAP", "style": "VALUE"},
    {"fund_name": "Kotak Small Cap Fund", "amc": "Kotak", "category": "SMALLCAP", "style": "GROWTH"},
    {"fund_name": "Axis Small Cap Fund", "amc": "Axis", "category": "SMALLCAP", "style": "GROWTH"},
    {"fund_name": "Tata Small Cap Fund", "amc": "Tata", "category": "SMALLCAP", "style": "VALUE"},
]


def _calc_volatility_from_ohlc(highs: List[float], lows: List[float], closes: List[float]) -> Dict[str, Any]:
    if len(closes) < 20:
        return {
            "atr_pct_14d": None,
            "daily_vol_pct": None,
            "annual_vol_pct": None,
            "max_drawdown_1y_pct": None,
            "vol_tag": "INSUFFICIENT_DATA",
        }

    c = np.array(closes, dtype=float)
    h = np.array(highs, dtype=float) if len(highs) == len(closes) else c
    l = np.array(lows, dtype=float) if len(lows) == len(closes) else c

    ret = np.diff(c) / c[:-1]
    daily_vol = float(np.std(ret) * 100.0)
    annual_vol = float(np.std(ret) * np.sqrt(252) * 100.0)

    prev_c = np.roll(c, 1)
    prev_c[0] = c[0]
    tr = np.maximum(h - l, np.maximum(np.abs(h - prev_c), np.abs(l - prev_c)))
    atr_14 = float(np.mean(tr[-14:]))
    atr_pct = float((atr_14 / c[-1]) * 100.0) if c[-1] > 0 else 0.0

    running_max = np.maximum.accumulate(c)
    drawdowns = (c / running_max) - 1.0
    max_dd = float(np.min(drawdowns) * 100.0)

    if atr_pct < 2.2 and annual_vol < 28.0:
        vol_tag = "CALM_COMPOUNDER"
    elif atr_pct <= 3.5 and annual_vol <= 42.0:
        vol_tag = "MODERATE_SWING"
    else:
        vol_tag = "HIGH_BETA_WILD"

    return {
        "atr_pct_14d": round(atr_pct, 2),
        "daily_vol_pct": round(daily_vol, 2),
        "annual_vol_pct": round(annual_vol, 2),
        "max_drawdown_1y_pct": round(max_dd, 2),
        "vol_tag": vol_tag,
    }


async def _fetch_stock_volatility(symbol: str) -> Dict[str, Any]:
    sym = symbol.replace(".NS", "").strip().upper()
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}.NS?range=1y&interval=1d"
    headers = {"User-Agent": "Mozilla/5.0"}
    try:
        async with httpx.AsyncClient(timeout=7.0, headers=headers, http2=False) as client:
            r = await client.get(url)
            if r.status_code != 200:
                return {"vol_tag": "UNAVAILABLE"}
            result = r.json().get("chart", {}).get("result", [])
            if not result:
                return {"vol_tag": "UNAVAILABLE"}
            quote = result[0].get("indicators", {}).get("quote", [{}])[0]
            raw_h = quote.get("high") or []
            raw_l = quote.get("low") or []
            raw_c = quote.get("close") or []
            highs, lows, closes = [], [], []
            for hi, lo, cl in zip(raw_h, raw_l, raw_c):
                if hi is not None and lo is not None and cl is not None:
                    highs.append(float(hi))
                    lows.append(float(lo))
                    closes.append(float(cl))
            return _calc_volatility_from_ohlc(highs, lows, closes)
    except Exception:
        return {"vol_tag": "UNAVAILABLE"}


def _conviction_badge(fund_count: int, g_cnt: int, m_cnt: int, v_cnt: int) -> str:
    styles_present = sum(1 for x in (g_cnt, m_cnt, v_cnt) if x > 0)
    if fund_count >= 12:
        return "CROWDED_TRADE"
    if styles_present == 3 and fund_count >= 3:
        return "TRI_STYLE_HIGH_CONVICTION"
    if styles_present == 2 and fund_count >= 2:
        return "DUAL_STYLE_CONSENSUS"
    if fund_count >= 1:
        return "SINGLE_STYLE_HOLD"
    return "NOT_IN_TRACKED_FUNDS"


def _aggregate_holdings(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    by_sym: Dict[str, Dict[str, Any]] = {}
    for r in rows:
        sym = str(r.get("symbol") or "").replace(".NS", "").strip().upper()
        if not sym:
            continue
        style = str(r.get("style") or "BLEND").upper()
        wt = float(r.get("weight_pct") or 0.0)
        chg = float(r.get("month_change_pct") or 0.0)
        fname = str(r.get("fund_name") or "")
        cat = str(r.get("category") or "MIDCAP").upper()

        if sym not in by_sym:
            by_sym[sym] = {
                "symbol": sym,
                "funds": [],
                "categories": set(),
                "growth_count": 0,
                "momentum_count": 0,
                "value_count": 0,
                "total_weight": 0.0,
                "mom_changes": [],
            }
        entry = by_sym[sym]
        entry["funds"].append({
            "fund_name": fname,
            "category": cat,
            "style": style,
            "weight_pct": wt,
            "month_change_pct": chg,
        })
        entry["categories"].add(cat)
        entry["total_weight"] += wt
        entry["mom_changes"].append(chg)
        if style == "GROWTH":
            entry["growth_count"] += 1
        elif style == "MOMENTUM":
            entry["momentum_count"] += 1
        elif style == "VALUE":
            entry["value_count"] += 1

    out: List[Dict[str, Any]] = []
    for sym, e in by_sym.items():
        cnt = len(e["funds"])
        avg_wt = round(e["total_weight"] / cnt, 2) if cnt else 0.0
        avg_chg = round(sum(e["mom_changes"]) / cnt, 2) if cnt else 0.0
        badge = _conviction_badge(cnt, e["growth_count"], e["momentum_count"], e["value_count"])
        out.append({
            "symbol": sym,
            "fund_count": cnt,
            "growth_count": e["growth_count"],
            "momentum_count": e["momentum_count"],
            "value_count": e["value_count"],
            "avg_weight_pct": avg_wt,
            "avg_month_change_pct": avg_chg,
            "categories": sorted(list(e["categories"])),
            "conviction_badge": badge,
            "funds": e["funds"],
        })

    out.sort(
        key=lambda x: (x["fund_count"], x["growth_count"] + x["momentum_count"] + x["value_count"], x["avg_weight_pct"]),
        reverse=True,
    )
    return out


@router.get("/funds")
async def list_tracked_funds():
    if not _sb_request_fn:
        raise HTTPException(status_code=500, detail="Smart Money DB not initialized")
    rows = await _sb_request_fn("GET", "mf_funds", params={"select": "*", "order": "category.asc,fund_name.asc"}) or []
    return {"count": len(rows), "funds": rows}


@router.post("/funds/seed-defaults")
async def seed_default_funds():
    if not _sb_request_fn:
        raise HTTPException(status_code=500, detail="Smart Money DB not initialized")
    now_iso = datetime.now(timezone.utc).isoformat()
    for f in DEFAULT_MF_FUNDS:
        await _sb_request_fn(
            "POST",
            "mf_funds",
            params={"on_conflict": "fund_name"},
            json_body={**f, "is_active": True, "updated_at": now_iso},
            prefer="resolution=merge-duplicates,return=minimal",
        )
    return {"status": "ok", "seeded_count": len(DEFAULT_MF_FUNDS)}


@router.post("/holdings/upsert")
async def upsert_mf_holdings(payload: Dict[str, Any] = Body(...)):
    if not _sb_request_fn:
        raise HTTPException(status_code=500, detail="Smart Money DB not initialized")
    snap_month = str(payload.get("snapshot_month") or datetime.now(timezone.utc).strftime("%Y-%m")).strip()
    items = payload.get("holdings") or []
    if not isinstance(items, list) or not items:
        raise HTTPException(status_code=400, detail="holdings must be a non-empty list")

    now_iso = datetime.now(timezone.utc).isoformat()
    saved = 0
    for it in items:
        sym = str(it.get("symbol") or "").replace(".NS", "").strip().upper()
        fname = str(it.get("fund_name") or "").strip()
        if not sym or not fname:
            continue
        await _sb_request_fn(
            "POST",
            "mf_holdings_snapshot",
            params={"on_conflict": "fund_name,symbol,snapshot_month"},
            json_body={
                "fund_name": fname,
                "category": str(it.get("category") or "MIDCAP").upper(),
                "style": str(it.get("style") or "GROWTH").upper(),
                "symbol": sym,
                "weight_pct": float(it.get("weight_pct") or 0.0),
                "month_change_pct": float(it.get("month_change_pct") or 0.0),
                "snapshot_month": snap_month,
                "updated_at": now_iso,
            },
            prefer="resolution=merge-duplicates,return=minimal",
        )
        saved += 1
    return {"status": "ok", "snapshot_month": snap_month, "saved": saved}


# ==========================================
# 1. MANUAL CSV / EXCEL FALLBACK UPLOADER
# ==========================================
@router.post("/holdings/upload-csv")
async def upload_mf_holdings_csv(
    file: UploadFile = File(...),
    fund_name: str = Form(...),
    category: str = Form("MIDCAP"),
    style: str = Form("GROWTH"),
    snapshot_month: Optional[str] = Form(None),
):
    if not _sb_request_fn:
        raise HTTPException(status_code=500, detail="Smart Money DB not initialized")

    snap_month = (snapshot_month or datetime.now(timezone.utc).strftime("%Y-%m")).strip()
    fname = (file.filename or "").lower()
    raw_bytes = await file.read()

    try:
        if fname.endswith((".xlsx", ".xls")):
            df = pd.read_excel(io.BytesIO(raw_bytes))
        else:
            df = pd.read_csv(io.BytesIO(raw_bytes))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"File parse failed: {str(e)}")

    if df.empty:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    cols_lower = {c: str(c).strip().lower() for c in df.columns}
    sym_col = next((c for c, l in cols_lower.items() if any(k in l for k in ("symbol", "ticker", "nse", "stock", "company", "name of instrument"))), None)
    wt_col = next((c for c, l in cols_lower.items() if any(k in l for k in ("weight", "% to nav", "nav%", "holding %", "allocation", "pct"))), None)
    chg_col = next((c for c, l in cols_lower.items() if any(k in l for k in ("change", "mom", "diff", "1m"))), None)

    if not sym_col or not wt_col:
        raise HTTPException(
            status_code=400,
            detail=f"Could not detect Symbol/Weight columns. Found columns: {list(df.columns)[:8]}",
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    saved = 0
    for _, row in df.iterrows():
        raw_sym = str(row.get(sym_col) or "").replace(".NS", "").strip().upper()
        if not raw_sym or raw_sym in ("NAN", "NONE", "TOTAL", "CASH"):
            continue
        raw_wt = str(row.get(wt_col) or "0").replace("%", "").replace(",", "").strip()
        try:
            wt_val = float(raw_wt)
        except ValueError:
            continue
        if wt_val <= 0:
            continue

        chg_val = 0.0
        if chg_col:
            raw_chg = str(row.get(chg_col) or "0").replace("%", "").replace(",", "").strip()
            try:
                chg_val = float(raw_chg)
            except ValueError:
                chg_val = 0.0

        await _sb_request_fn(
            "POST",
            "mf_holdings_snapshot",
            params={"on_conflict": "fund_name,symbol,snapshot_month"},
            json_body={
                "fund_name": fund_name.strip(),
                "category": category.strip().upper(),
                "style": style.strip().upper(),
                "symbol": raw_sym[:20],
                "weight_pct": round(wt_val, 2),
                "month_change_pct": round(chg_val, 2),
                "snapshot_month": snap_month,
                "updated_at": now_iso,
            },
            prefer="resolution=merge-duplicates,return=minimal",
        )
        saved += 1

    if saved == 0:
        raise HTTPException(
            status_code=400,
            detail="0 valid stock rows detected in file. Check that Symbol and Weight columns contain valid values.",
        )

    return {
        "status": "ok",
        "mode": "CSV_FALLBACK_UPLOAD",
        "fund_name": fund_name.strip(),
        "snapshot_month": snap_month,
        "saved_rows": saved,
    }


# ==========================================
# 2. AUTO-FETCH SCRAPER WITH STRUCTURE-CHANGE DETECTION
# ==========================================
@router.post("/holdings/auto-sync")
async def auto_sync_mf_holdings(payload: Dict[str, Any] = Body(default={})):
    if not _sb_request_fn:
        raise HTTPException(status_code=500, detail="Smart Money DB not initialized")

    snap_month = str(payload.get("snapshot_month") or datetime.now(timezone.utc).strftime("%Y-%m")).strip()
    funds = await _sb_request_fn(
        "GET",
        "mf_funds",
        params={"select": "*", "is_active": "eq.true", "order": "fund_name.asc"},
    ) or []

    if not funds:
        return {
            "status": "error",
            "message": "No tracked funds found in mf_funds. Click 'Seed 15 Funds' first.",
            "synced_funds": [],
            "failed_funds": [],
        }

    source_urls: Dict[str, str] = payload.get("source_urls") or {}
    synced: List[Dict[str, Any]] = []
    failed: List[Dict[str, Any]] = []
    now_iso = datetime.now(timezone.utc).isoformat()

    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
    async with httpx.AsyncClient(timeout=10.0, headers=headers, follow_redirects=True) as client:
        for f in funds:
            fname = f.get("fund_name", "")
            url = source_urls.get(fname) or f.get("source_url") or ""
            if not url:
                failed.append({
                    "fund_name": fname,
                    "reason": "NO_SOURCE_URL — Add source_url or upload CSV manually.",
                })
                continue

            try:
                r = await client.get(url)
                if r.status_code != 200:
                    failed.append({
                        "fund_name": fname,
                        "reason": f"HTTP_{r.status_code} — Website blocked or URL changed. Use CSV upload.",
                    })
                    continue

                soup = BeautifulSoup(r.text, "html.parser")
                BAD_WORDS = (
                    "FUND", "MIDCAP", "MID CAP", "SMALLCAP", "SMALL CAP",
                    "LARGECAP", "LARGE CAP", "FLEXICAP", "MULTI CAP",
                    "INDEX", "ETF", "DIRECT", "REGULAR", "PLAN", "SCHEME",
                    "GROWTH", "IDCW", "TOTAL", "CASH", "TREPS", "NET CURRENT"
                )
                found_rows = []
                seen_names = set()
                for tr in soup.select("table tr"):
                    tds = [td.get_text(" ", strip=True) for td in tr.select("td")]
                    if len(tds) < 2:
                        continue
                    raw_name = re.sub(r"\s+", " ", tds[0]).strip()
                    name_up = raw_name.upper()
                    # Peer comparison mutual funds & summary rows skip karo
                    if not raw_name or len(raw_name) < 3 or any(bw in name_up for bw in BAD_WORDS):
                        continue
                    if name_up in seen_names:
                        continue
                    pct_str = next((c for c in tds[1:] if "%" in c), "")
                    if raw_name and pct_str:
                        try:
                            wt = float(pct_str.replace("%", "").replace(",", "").strip())
                            if 0.05 <= wt <= 20.0:
                                seen_names.add(name_up)
                                found_rows.append((raw_name, round(wt, 2)))
                        except ValueError:
                            continue

                if len(found_rows) < 3:
                    failed.append({
                        "fund_name": fname,
                        "reason": "STRUCTURE_CHANGED — Could not find holdings table (>=3 rows). Upload CSV manually.",
                    })
                    continue

                # Company name -> NSE Symbol resolve via Yahoo Finance search
                async def _resolve_nse_sym(company_name: str) -> str:
                    clean_q = re.sub(r"\b(LIMITED|LTD\.?|INDIA|PVT\.?)\b", "", company_name, flags=re.I).strip()
                    try:
                        yr = await client.get(
                            "https://query2.finance.yahoo.com/v1/finance/search",
                            params={"q": clean_q, "quotesCount": 2, "newsCount": 0},
                        )
                        if yr.status_code == 200:
                            for q in yr.json().get("quotes", []):
                                s = str(q.get("symbol") or "")
                                if s.endswith(".NS"):
                                    return s.replace(".NS", "").upper()
                    except Exception:
                        pass
                    return clean_q[:20].upper()

                seen_resolved_syms = set()
                saved_for_fund = 0

                for raw_name, wt_val in found_rows[:30]:
                    nse_sym = await _resolve_nse_sym(raw_name)
                    nse_sym_clean = re.sub(r"[^A-Z0-9&-]", "", nse_sym.upper())

                    if not nse_sym_clean or " " in nse_sym.strip() or len(nse_sym_clean) > 15:
                        continue
                    if nse_sym_clean in seen_resolved_syms:
                        continue

                    seen_resolved_syms.add(nse_sym_clean)
                    await _sb_request_fn(
                        "POST",
                        "mf_holdings_snapshot",
                        params={"on_conflict": "fund_name,symbol,snapshot_month"},
                        json_body={
                            "fund_name": fname,
                            "category": f.get("category", "MIDCAP"),
                            "style": f.get("style", "GROWTH"),
                            "symbol": nse_sym_clean,
                            "weight_pct": wt_val,
                            "month_change_pct": 0.0,
                            "snapshot_month": snap_month,
                            "updated_at": now_iso,
                        },
                        prefer="resolution=merge-duplicates,return=minimal",
                    )
                    saved_for_fund += 1

                synced.append({"fund_name": fname, "rows_saved": saved_for_fund})
            except Exception as ex:
                failed.append({
                    "fund_name": fname,
                    "reason": f"SCRAPE_ERROR ({str(ex)[:80]}) — Use CSV upload as fallback.",
                })

    return {
        "status": "partial" if (synced and failed) else ("ok" if synced else "needs_csv_fallback"),
        "snapshot_month": snap_month,
        "synced_count": len(synced),
        "failed_count": len(failed),
        "synced_funds": synced,
        "failed_funds": failed,
    }


@router.get("/overlap")
async def get_smart_money_overlap(
    category: str = "ALL",
    style: str = "ALL",
    with_volatility: bool = False,
    max_vol_items: int = 150,
):
    if not _sb_request_fn:
        raise HTTPException(status_code=500, detail="Smart Money DB not initialized")

    params: Dict[str, str] = {"select": "*", "order": "snapshot_month.desc", "limit": "1000"}
    if category.upper() in ("MIDCAP", "SMALLCAP", "LARGECAP", "FLEXICAP", "SIF"):
        params["category"] = f"eq.{category.upper()}"
    if style.upper() in ("GROWTH", "MOMENTUM", "VALUE", "BLEND"):
        params["style"] = f"eq.{style.upper()}"

    rows = await _sb_request_fn("GET", "mf_holdings_snapshot", params=params) or []
    aggregated = _aggregate_holdings(rows)

    if with_volatility and aggregated:
        cap = max(1, min(int(max_vol_items), len(aggregated)))
        top_slice = aggregated[:cap]
        for i in range(0, len(top_slice), 12):
            batch = top_slice[i : i + 12]
            vols = await asyncio.gather(*[_fetch_stock_volatility(x["symbol"]) for x in batch])
            for item, v in zip(batch, vols):
                item["volatility"] = v

    return {
        "count": len(aggregated),
        "category_filter": category.upper(),
        "style_filter": style.upper(),
        "overlap": aggregated,
    }


@router.get("/check/{symbol}")
async def check_single_symbol_smart_money(symbol: str):
    if not _sb_request_fn:
        raise HTTPException(status_code=500, detail="Smart Money DB not initialized")

    sym = symbol.replace(".NS", "").strip().upper()
    rows, vol = await asyncio.gather(
        _sb_request_fn(
            "GET",
            "mf_holdings_snapshot",
            params={"select": "*", "symbol": f"eq.{sym}", "order": "weight_pct.desc"},
        ),
        _fetch_stock_volatility(sym),
    )
    rows = rows or []
    agg = _aggregate_holdings(rows)
    summary = agg[0] if agg else {
        "symbol": sym,
        "fund_count": 0,
        "growth_count": 0,
        "momentum_count": 0,
        "value_count": 0,
        "avg_weight_pct": 0.0,
        "avg_month_change_pct": 0.0,
        "categories": [],
        "conviction_badge": "NOT_IN_TRACKED_FUNDS",
        "funds": [],
    }

    funds_list = summary.get("funds") or []
    weights: List[float] = []
    for f in funds_list:
        try:
            weights.append(float(f.get("weight_pct") or 0.0))
        except (TypeError, ValueError):
            continue

    return {
        **summary,
        "max_weight_pct": round(max(weights), 2) if weights else 0.0,
        "min_weight_pct": round(min(weights), 2) if weights else 0.0,
        "volatility": vol,
    }
@router.get("/funds/summary")
async def get_funds_conviction_summary(category: str = "ALL"):
    """
    Returns tracked MFs filtered by category (MIDCAP/SMALLCAP/ALL),
    along with each fund's total tracked stocks and how many MFs also hold each stock.
    """
    if not _sb_request_fn:
        raise HTTPException(status_code=500, detail="Smart Money DB not initialized")

    all_rows = await _sb_request_fn(
        "GET",
        "mf_holdings_snapshot",
        params={"select": "*", "order": "snapshot_month.desc", "limit": "2000"},
    ) or []

    # Build global stock -> unique funds holding map
    stock_to_funds: Dict[str, set] = {}
    fund_holdings: Dict[str, Dict[str, Any]] = {}

    for r in all_rows:
        sym = str(r.get("symbol") or "").replace(".NS", "").strip().upper()
        fname = str(r.get("fund_name") or "").strip()
        if not sym or not fname:
            continue
        cat = str(r.get("category") or "MIDCAP").upper()
        style = str(r.get("style") or "GROWTH").upper()
        wt = float(r.get("weight_pct") or 0.0)

        stock_to_funds.setdefault(sym, set()).add(fname)

        if fname not in fund_holdings:
            fund_holdings[fname] = {
                "fund_name": fname,
                "category": cat,
                "style": style,
                "stocks": {},
            }
        # Keep highest/latest weight per symbol
        if sym not in fund_holdings[fname]["stocks"]:
            fund_holdings[fname]["stocks"][sym] = {
                "symbol": sym,
                "weight_pct": wt,
                "month_change_pct": float(r.get("month_change_pct") or 0.0),
            }

    target_cat = category.upper()
    funds_out: List[Dict[str, Any]] = []
    for fname, info in fund_holdings.items():
        if target_cat != "ALL" and info["category"] != target_cat:
            continue
        stocks_list = []
        shared_cnt = 0
        total_overlap_sum = 0
        for sym, sdata in info["stocks"].items():
            other_count = len(stock_to_funds.get(sym, set()))
            if other_count >= 2:
                shared_cnt += 1
            total_overlap_sum += other_count
            stocks_list.append({
                **sdata,
                "held_by_total_mfs": other_count,
                "consensus_tag": (
                    "HIGH_CONSENSUS" if other_count >= 4
                    else "SHARED" if other_count >= 2
                    else "UNIQUE_PICK"
                ),
            })

       # Top invested weight ke hisaab se sort karo (highest % first)
        stocks_list.sort(key=lambda x: (x["weight_pct"], x["held_by_total_mfs"]), reverse=True)
        total_stocks = len(stocks_list)
        avg_mf_backing = round(total_overlap_sum / total_stocks, 2) if total_stocks else 0.0

        funds_out.append({
            "fund_name": fname,
            "category": info["category"],
            "style": info["style"],
            "total_stocks": total_stocks,
            "shared_stocks": shared_cnt,
            "unique_stocks": total_stocks - shared_cnt,
            "avg_mf_backing": avg_mf_backing,
            "holdings": stocks_list[:15],      # Default screen par sirf Top 15
            "all_holdings": stocks_list,       # Database mein saare rahenge (search/check ke liye)
        })

    funds_out.sort(key=lambda x: (x["avg_mf_backing"], x["total_stocks"]), reverse=True)

    # Also return stock cap counts across all snapshots
    sym_cats: Dict[str, set] = {}
    for r in all_rows:
        sym = str(r.get("symbol") or "").replace(".NS", "").strip().upper()
        cat = str(r.get("category") or "").upper()
        if sym and cat:
            sym_cats.setdefault(sym, set()).add(cat)

    midcap_only = sum(1 for c in sym_cats.values() if c == {"MIDCAP"})
    smallcap_only = sum(1 for c in sym_cats.values() if c == {"SMALLCAP"})
    both_caps = sum(1 for c in sym_cats.values() if "MIDCAP" in c and "SMALLCAP" in c)

    return {
        "category_filter": target_cat,
        "total_funds": len(funds_out),
        "stock_counts": {
            "total_unique_stocks": len(sym_cats),
            "midcap_stocks": sum(1 for c in sym_cats.values() if "MIDCAP" in c),
            "smallcap_stocks": sum(1 for c in sym_cats.values() if "SMALLCAP" in c),
            "midcap_only": midcap_only,
            "smallcap_only": smallcap_only,
            "both_mid_and_small": both_caps,
        },
        "funds": funds_out,
    }
