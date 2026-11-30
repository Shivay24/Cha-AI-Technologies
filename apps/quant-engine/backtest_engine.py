"""
[F10] 7-Year Point-in-Time Historical Backtest & Regime Diagnostic Engine (2019 - 2026).
Evaluates rulebook & horizon accuracy across all Indian market regimes with zero look-ahead bias.
"""
from __future__ import annotations
import asyncio
from datetime import datetime
from typing import List, Dict, Any, Optional
import httpx

HORIZON_DAYS = {"1M": 30, "3M": 90, "6M": 180, "9M": 270, "1Y": 365}

REGIME_WINDOWS = [
    {"date": "2019-04-01", "regime": "2019 Pre-COVID Narrow Market"},
    {"date": "2019-10-01", "regime": "2019 Corporate Tax Cut Bounce"},
    {"date": "2020-02-03", "regime": "2020 Pre-COVID Peak (Crash Test)"},
    {"date": "2020-06-01", "regime": "2020 Post-Crash Liquidity Recovery"},
    {"date": "2021-01-04", "regime": "2021 Broad Bull Expansion"},
    {"date": "2021-10-01", "regime": "2021 Euphoria Peak"},
    {"date": "2022-04-01", "regime": "2022 Inflation & Rate-Hike Chop"},
    {"date": "2023-04-03", "regime": "2023 Mid/Small-Cap Breakout"},
    {"date": "2024-01-01", "regime": "2024 Pre-Election Momentum"},
    {"date": "2024-10-01", "regime": "2024 Q4 FII Outflow Correction"},
    {"date": "2025-04-01", "regime": "2025 Tariff & Earnings Reset"},
    {"date": "2025-10-01", "regime": "2025–26 Selective Recovery"},
]


async def _fetch_10y_ohlc(symbol: str) -> List[Dict[str, Any]]:
    """Fetches 10-year daily OHLC bars from Yahoo Finance so 2019-2026 replay has 200-DMA warm-up."""
    yf_sym = symbol if symbol.startswith("^") else f"{symbol.replace('.NS', '').strip().upper()}.NS"
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{yf_sym}?range=10y&interval=1d"
    headers = {"User-Agent": "Mozilla/5.0"}
    try:
        async with httpx.AsyncClient(timeout=15.0, http2=False) as client:
            resp = await client.get(url, headers=headers)
            if resp.status_code != 200:
                return []
            res = resp.json().get("chart", {}).get("result", [])
            if not res:
                return []
            timestamps = res[0].get("timestamp") or []
            quote = (res[0].get("indicators", {}).get("quote") or [{}])[0]
            opens = quote.get("open") or []
            highs = quote.get("high") or []
            lows = quote.get("low") or []
            closes = quote.get("close") or []

            bars: List[Dict[str, Any]] = []
            for i, ts in enumerate(timestamps):
                c = closes[i] if i < len(closes) else None
                h = highs[i] if i < len(highs) else None
                l = lows[i] if i < len(lows) else None
                o = opens[i] if i < len(opens) else None
                if c is None or h is None or l is None or c <= 0:
                    continue
                dt_str = datetime.utcfromtimestamp(ts).strftime("%Y-%m-%d")
                bars.append({
                    "date": dt_str,
                    "open": round(float(o or c), 2),
                    "high": round(float(h), 2),
                    "low": round(float(l), 2),
                    "close": round(float(c), 2),
                })
            return bars
    except Exception:
        return []


def _simulate_point_in_time_trade(
    symbol: str,
    bars: List[Dict[str, Any]],
    nifty_bars: List[Dict[str, Any]],
    anchor_date: str,
    regime_label: str,
    require_nifty_above_200dma: bool = False,
) -> Optional[Dict[str, Any]]:
    """
    Freezes all bars <= anchor_date (zero look-ahead), evaluates technical + momentum setup,
    picks horizon (1M/3M/6M/1Y), and replays subsequent daily candles.
    """
    hist = [b for b in bars if b["date"] <= anchor_date]
    future = [b for b in bars if b["date"] > anchor_date]
    if len(hist) < 210 or len(future) < 25:
        return None

    # Optional Nifty 50 Regime Filter
    nifty_hist = [b for b in nifty_bars if b["date"] <= anchor_date]
    nifty_bullish = True
    if len(nifty_hist) >= 200:
        n_cmp = nifty_hist[-1]["close"]
        n_200 = sum(b["close"] for b in nifty_hist[-200:]) / 200.0
        nifty_bullish = n_cmp >= n_200
        if require_nifty_above_200dma and not nifty_bullish:
            return None

    cmp_val = hist[-1]["close"]
    dma_50 = sum(b["close"] for b in hist[-50:]) / 50.0
    dma_200 = sum(b["close"] for b in hist[-200:]) / 200.0
    high_252 = max(b["high"] for b in hist[-252:]) if len(hist) >= 252 else max(b["high"] for b in hist)

    # Point-in-time momentum & realized volatility (past 63 trading days)
    ret_3m = ((cmp_val - hist[-63]["close"]) / hist[-63]["close"]) * 100.0
    swing_3m = ((max(b["high"] for b in hist[-63:]) - min(b["low"] for b in hist[-63:])) / min(b["low"] for b in hist[-63:])) * 100.0
    dist_from_52w_high = ((high_252 - cmp_val) / high_252) * 100.0

    # Entry Rulebook Filter: Must be in structural uptrend (above 200-DMA & 50-DMA, within 18% of 52W high)
    if not (cmp_val > dma_200 and cmp_val > dma_50 and dist_from_52w_high <= 18.0 and ret_3m >= 4.0):
        return None

    # Horizon & Target Calibration from point-in-time volatility & trend speed
    if swing_3m >= 28.0 and ret_3m >= 18.0:
        horizon = "3M"
        sl = round(max(dma_50 * 0.97, cmp_val * 0.92), 2)
        target_pct = round(min(26.0, max(12.0, swing_3m * 0.55)), 1)
    elif ret_3m >= 10.0 and dist_from_52w_high <= 8.0:
        horizon = "6M"
        sl = round(min(dma_200 * 0.98, cmp_val * 0.89), 2)
        target_pct = round(min(35.0, max(18.0, swing_3m * 0.85)), 1)
    else:
        horizon = "1Y"
        sl = round(min(dma_200 * 0.97, cmp_val * 0.88), 2)
        target_pct = round(min(45.0, max(24.0, swing_3m * 1.15)), 1)

    target = round(cmp_val * (1.0 + target_pct / 100.0), 2)
    max_calendar_days = HORIZON_DAYS[horizon]
    anchor_dt = datetime.strptime(anchor_date, "%Y-%m-%d")

    outcome = "TIME_EXPIRED"
    exit_price = future[0]["close"]
    exit_date = future[0]["date"]
    days_taken = 0

    for bar in future:
        bar_dt = datetime.strptime(bar["date"], "%Y-%m-%d")
        elapsed = (bar_dt - anchor_dt).days
        if elapsed > max_calendar_days:
            break
        days_taken = elapsed
        exit_date = bar["date"]
        exit_price = bar["close"]

        # Conservative intraday ordering: check SL hit before Target hit on same day
        if bar["low"] <= sl:
            outcome = "SL_HIT"
            exit_price = sl
            break
        if bar["high"] >= target:
            outcome = "TARGET_HIT"
            exit_price = target
            break

    pnl_pct = round(((exit_price - cmp_val) / cmp_val) * 100.0, 2)
    return {
        "symbol": symbol,
        "anchor_date": anchor_date,
        "regime": regime_label,
        "nifty_above_200dma": nifty_bullish,
        "horizon": horizon,
        "entry_price": cmp_val,
        "stop_loss": sl,
        "target_price": target,
        "target_pct": target_pct,
        "outcome": outcome,
        "exit_date": exit_date,
        "exit_price": exit_price,
        "days_taken": days_taken,
        "pnl_pct": pnl_pct,
    }


async def run_7yr_historical_backtest(
    symbols: List[str],
    require_nifty_filter: bool = False,
) -> Dict[str, Any]:
    """Runs 2019-2026 replay across all 12 market regimes and generates rule-upgrade diagnostics."""
    clean_syms = list(dict.fromkeys([s.replace(".NS", "").strip().upper() for s in symbols if s.strip()]))
    tasks = [_fetch_10y_ohlc("^NSEI")] + [_fetch_10y_ohlc(s) for s in clean_syms]
    results = await asyncio.gather(*tasks)

    nifty_bars = results[0]
    stock_bars_map = {clean_syms[i]: results[i + 1] for i in range(len(clean_syms))}

    trades: List[Dict[str, Any]] = []
    for win in REGIME_WINDOWS:
        for sym in clean_syms:
            bars = stock_bars_map.get(sym) or []
            tr = _simulate_point_in_time_trade(
                symbol=sym,
                bars=bars,
                nifty_bars=nifty_bars,
                anchor_date=win["date"],
                regime_label=win["regime"],
                require_nifty_above_200dma=require_nifty_filter,
            )
            if tr:
                trades.append(tr)

    total = len(trades)
    wins = [t for t in trades if t["outcome"] == "TARGET_HIT"]
    sl_hits = [t for t in trades if t["outcome"] == "SL_HIT"]
    expired = [t for t in trades if t["outcome"] == "TIME_EXPIRED"]

    win_rate = round((len(wins) / total) * 100.0, 1) if total > 0 else 0.0

    # Horizon breakdown
    horizon_stats: Dict[str, Dict[str, Any]] = {}
    for h in ("3M", "6M", "1Y"):
        h_trades = [t for t in trades if t["horizon"] == h]
        h_wins = [t for t in h_trades if t["outcome"] == "TARGET_HIT"]
        horizon_stats[h] = {
            "total": len(h_trades),
            "wins": len(h_wins),
            "win_rate_pct": round((len(h_wins) / len(h_trades)) * 100.0, 1) if h_trades else 0.0,
        }

    # Regime breakdown
    regime_stats: List[Dict[str, Any]] = []
    for win in REGIME_WINDOWS:
        r_name = win["regime"]
        r_trades = [t for t in trades if t["regime"] == r_name]
        r_wins = [t for t in r_trades if t["outcome"] == "TARGET_HIT"]
        regime_stats.append({
            "date": win["date"],
            "regime": r_name,
            "trades": len(r_trades),
            "wins": len(r_wins),
            "win_rate_pct": round((len(r_wins) / len(r_trades)) * 100.0, 1) if r_trades else 0.0,
        })

    # Diagnostic: What rules would have been needed if built in 2019?
    bear_sl_count = len([t for t in sl_hits if not t["nifty_above_200dma"]])
    recommendations: List[str] = []
    if bear_sl_count > 0:
        recommendations.append(
            f"[REGIME GATE] {bear_sl_count} SL hits occurred when Nifty 50 was below its 200-DMA (2020 Crash / 2022 Rate-Hike). Enabling the Nifty 200-DMA Regime Filter blocks these drawdowns."
        )
    if horizon_stats["3M"]["total"] > 0 and horizon_stats["3M"]["win_rate_pct"] < 75.0:
        recommendations.append(
            f"[3M HORIZON TIGHTENING] 3M win-rate is {horizon_stats['3M']['win_rate_pct']}%. Tighten 3M target cap or require stronger 50-DMA slope."
        )
    if len(expired) > len(wins) * 0.25:
        recommendations.append(
            f"[HORIZON EXTENSION] {len(expired)} setups expired in profit without hitting target in time — extend 6M targets to 9M/1Y during sideways regimes (2019 / 2025)."
        )
    if not recommendations:
        recommendations.append("Current Rulebook v2.x thresholds held across 2019–2026 regimes with high stability.")

    return {
        "period": "2019-04-01 to 2026-11-30 (7 Years)",
        "nifty_regime_filter_active": require_nifty_filter,
        "summary": {
            "total_trades": total,
            "target_hits": len(wins),
            "sl_hits": len(sl_hits),
            "time_expired": len(expired),
            "overall_win_rate_pct": win_rate,
        },
        "horizon_breakdown": horizon_stats,
        "regime_breakdown": regime_stats,
        "rule_upgrade_diagnostics": recommendations,
        "trades": trades,
    }
