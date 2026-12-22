import asyncio
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

import httpx
import numpy as np
from fastapi import APIRouter, Body, HTTPException

router = APIRouter(prefix="/smart-money", tags=["Smart Money Overlap & Volatility"])

_sb_request_fn: Optional[Callable] = None


def init_smart_money_deps(sb_request_fn: Callable):
    global _sb_request_fn
    _sb_request_fn = sb_request_fn


# Default curated seed list of popular Indian Mid-Cap & Small-Cap funds tagged by style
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

    # 1. Daily returns & std dev
    ret = np.diff(c) / c[:-1]
    daily_vol = float(np.std(ret) * 100.0)
    annual_vol = float(np.std(ret) * np.sqrt(252) * 100.0)

    # 2. 14-day ATR %
    prev_c = np.roll(c, 1)
    prev_c[0] = c[0]
    tr = np.maximum(h - l, np.maximum(np.abs(h - prev_c), np.abs(l - prev_c)))
    atr_14 = float(np.mean(tr[-14:]))
    atr_pct = float((atr_14 / c[-1]) * 100.0) if c[-1] > 0 else 0.0

    # 3. 1Y Max Drawdown
    running_max = np.maximum.accumulate(c)
    drawdowns = (c / running_max) - 1.0
    max_dd = float(np.min(drawdowns) * 100.0)

    # Tag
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
                "avg_mom_change": 0.0,
                "mom_changes": [],
            }
        entry = by_sym[sym]
        entry["funds"].append({"fund_name": fname, "category": cat, "style": style, "weight_pct": wt, "month_change_pct": chg})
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

    out.sort(key=lambda x: (x["fund_count"], x["growth_count"] + x["momentum_count"] + x["value_count"], x["avg_weight_pct"]), reverse=True)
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
    """
    Body format:
    {
      "snapshot_month": "2026-12",
      "holdings": [
        {"fund_name": "Motilal Oswal Midcap Fund", "category": "MIDCAP", "style": "GROWTH", "symbol": "PERSISTENT", "weight_pct": 8.2, "month_change_pct": 0.4}
      ]
    }
    """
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


@router.get("/overlap")
async def get_smart_money_overlap(category: str = "ALL", style: str = "ALL", with_volatility: bool = False):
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
        top_slice = aggregated[:20]
        vols = await asyncio.gather(*[_fetch_stock_volatility(x["symbol"]) for x in top_slice])
        for item, v in zip(top_slice, vols):
            item["volatility"] = v

    return {
        "count": len(aggregated),
        "category_filter": category.upper(),
        "style_filter": style.upper(),
        "overlap": aggregated,
    }


@router.get("/check/{symbol}")
async def check_single_symbol_smart_money(symbol: str):
    """
    Used by the 'Check MF' button on every Alert card in Super Admin.
    Checks how many tracked Mid-Cap / Small-Cap funds hold this stock,
    breaks it down by Growth / Momentum / Value, and adds live Volatility metrics.
    """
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
    return {
        **summary,
        "volatility": vol,
    }
