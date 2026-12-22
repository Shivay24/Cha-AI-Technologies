import asyncio
from typing import Any, Dict, List, Optional
import httpx

YAHOO_BASE = "https://query1.finance.yahoo.com/v8/finance/chart"
HEADERS = {"User-Agent": "Mozilla/5.0"}


async def _fetch_closes(client: httpx.AsyncClient, ticker: str, rng: str = "2y") -> List[float]:
    try:
        r = await client.get(f"{YAHOO_BASE}/{ticker}?range={rng}&interval=1d")
        if r.status_code != 200:
            return []
        result = r.json().get("chart", {}).get("result", [])
        if not result:
            return []
        closes = result[0].get("indicators", {}).get("quote", [{}])[0].get("close", [])
        return [float(c) for c in closes if c is not None]
    except Exception:
        return []


def _pct_return(closes: List[float], lookback_days: int) -> Optional[float]:
    if len(closes) <= lookback_days or closes[-lookback_days - 1] <= 0:
        return None
    return round(((closes[-1] - closes[-lookback_days - 1]) / closes[-lookback_days - 1]) * 100.0, 2)


def _max_drawdown(closes: List[float]) -> Optional[float]:
    if len(closes) < 10:
        return None
    peak = closes[0]
    max_dd = 0.0
    for c in closes:
        if c > peak:
            peak = c
        dd = ((c - peak) / peak) * 100.0
        if dd < max_dd:
            max_dd = dd
    return round(max_dd, 2)


def _classify_cap_tier(market_cap_cr: float) -> str:
    if market_cap_cr >= 20000:
        return "LARGE_CAP"
    if market_cap_cr >= 5000:
        return "MID_CAP"
    if market_cap_cr > 0:
        return "SMALL_CAP"
    return "UNKNOWN"


def classify_mvg_style(snap: Dict[str, Any], closes: List[float]) -> Dict[str, Any]:
    styles: List[str] = []

    roce = float(snap.get("roce") or 0.0)
    sales_g = float(snap.get("sales_growth") or 0.0)
    profit_g = float(snap.get("profit_growth") or 0.0)
    pe = float(snap.get("pe") or 0.0)
    peg = float(snap.get("peg") or 0.0)
    de = float(snap.get("debt_to_equity") or 0.0)
    cfo_pat = float(snap.get("cfo_pat") or 0.0)

    # Momentum check (trend & proximity to 52W high)
    if len(closes) >= 200:
        cmp_v = closes[-1]
        dma_50 = sum(closes[-50:]) / 50.0
        dma_200 = sum(closes[-200:]) / 200.0
        high_52w = max(closes[-252:]) if len(closes) >= 252 else max(closes)
        if cmp_v > dma_50 and cmp_v > dma_200 and cmp_v >= high_52w * 0.85:
            styles.append("MOMENTUM")

    # Value check (quality balance sheet + reasonable valuation)
    if roce >= 15 and de <= 0.6 and (0 < peg <= 1.3 or 0 < pe <= 22) and (cfo_pat == 0 or cfo_pat >= 0.7):
        styles.append("VALUE")

    # Growth check (compounding top & bottom line)
    if sales_g >= 18 and profit_g >= 20:
        styles.append("GROWTH")

    count = len(styles)
    tier = "RARE_3X" if count == 3 else ("HIGH_2X" if count == 2 else ("SINGLE_1X" if count == 1 else "NOISE"))

    return {
        "styles": styles,
        "primary_style": styles[0] if styles else "NONE",
        "conviction_tier": tier,
        "should_alert": count > 0,
    }


def detect_market_regime(nifty_closes: List[float], vix_value: float = 14.0) -> str:
    if vix_value >= 18.0:
        return "CRISIS_HIGH_VOL"
    if len(nifty_closes) < 200:
        return "UNKNOWN"
    cmp_v = nifty_closes[-1]
    dma_50 = sum(nifty_closes[-50:]) / 50.0
    dma_200 = sum(nifty_closes[-200:]) / 200.0
    high_1y = max(nifty_closes[-252:]) if len(nifty_closes) >= 252 else max(nifty_closes)
    ret_3m = _pct_return(nifty_closes, 63) or 0.0

    if cmp_v < high_1y * 0.90:
        return "CRISIS_HIGH_VOL"
    if abs(ret_3m) <= 4.0:
        return "SIDEWAYS_CHOPPY"
    if cmp_v > dma_50 and cmp_v > dma_200:
        return "BULL_TRENDING"
    return "SIDEWAYS_CHOPPY"


async def enrich_alert_context(symbol: str, snap: Optional[Dict[str, Any]] = None, vix_value: float = 14.0) -> Dict[str, Any]:
    clean_sym = symbol.replace(".NS", "").strip().upper()
    snap = snap or {}

    async with httpx.AsyncClient(timeout=8.0, headers=HEADERS, http2=False) as cli:
        stock_c, nifty_c, sensex_c = await asyncio.gather(
            _fetch_closes(cli, f"{clean_sym}.NS", "2y"),
            _fetch_closes(cli, "^NSEI", "2y"),
            _fetch_closes(cli, "^BSESN", "2y"),
        )

    mcap = float(snap.get("market_cap_cr") or 0.0)
    cap_tier = _classify_cap_tier(mcap)
    regime = detect_market_regime(nifty_c, vix_value=vix_value)
    mvg = classify_mvg_style(snap, stock_c)

    # 3M (~63d), 6M (~126d), 1Y (~252d)
    periods = {"3M": 63, "6M": 126, "1Y": 252}
    stock_ret = {k: _pct_return(stock_c, d) for k, d in periods.items()}
    nifty_ret = {k: _pct_return(nifty_c, d) for k, d in periods.items()}
    sensex_ret = {k: _pct_return(sensex_c, d) for k, d in periods.items()}

    alpha_nifty = {
        k: round(stock_ret[k] - nifty_ret[k], 2)
        if stock_ret[k] is not None and nifty_ret[k] is not None
        else None
        for k in periods
    }
    alpha_sensex = {
        k: round(stock_ret[k] - sensex_ret[k], 2)
        if stock_ret[k] is not None and sensex_ret[k] is not None
        else None
        for k in periods
    }

    stock_dd = _max_drawdown(stock_c)
    nifty_dd = _max_drawdown(nifty_c)
    resilience = "UNKNOWN"
    if stock_dd is not None and nifty_dd is not None:
        if stock_dd >= nifty_dd * 1.1:
            resilience = "RESILIENT"
        elif stock_dd >= nifty_dd * 1.6:
            resilience = "MODERATE"
        else:
            resilience = "FRAGILE"

    return {
        "symbol": clean_sym,
        "cap_tier": cap_tier,
        "market_cap_cr": round(mcap, 2),
        "market_regime": regime,
        "mvg": mvg,
        "returns": {"stock": stock_ret, "nifty": nifty_ret, "sensex": sensex_ret},
        "alpha_vs_nifty": alpha_nifty,
        "alpha_vs_sensex": alpha_sensex,
        "crisis_2y": {
            "stock_max_dd_pct": stock_dd,
            "nifty_max_dd_pct": nifty_dd,
            "resilience": resilience,
        },
    }


DEVILS_ADVOCATE_PROMPT_SUFFIX = """
You are acting as a sceptical PMS Chief Investment Officer running a Devil's Advocate stress-test.
Do NOT rely blindly on P/E, CWIP-to-Fixed-Assets, or FII buying. Return strictly valid JSON with:
{
  "why_now_edge": "Real business/industry catalyst beyond headlines (1-2 lines)",
  "execution_and_approval_risk": "CWIP/capex delay, regulatory approval, or demand risk if revenue lags",
  "moat_and_unit_economics": "Pricing power if a competitor undercuts by 10%",
  "bear_case_pre_mortem": ["Top reason #1 this stock drops 25-30%", "Top reason #2 this stock drops 25-30%"],
  "disconfirming_trigger": "Exact quarterly/business event that invalidates this thesis"
}
""".strip()
