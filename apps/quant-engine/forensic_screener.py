"""
Deterministic Master Forensic Compounder Screener + Optical Trap Detector.
All ratios computed in pure Python/Pandas. Never let LLM calculate numbers.
"""
from __future__ import annotations
import pandas as pd
import numpy as np
from typing import Dict, Any, List, Optional
from dataclasses import dataclass

@dataclass
class ScreenerParams:
    market_cap_min_cr: float = 5000
    market_cap_max_cr: float = 35000
    roce_min: float = 20.0
    roce_3y_avg_min: float = 18.0
    debt_to_equity_max: float = 0.5
    promoter_pledge_max: float = 0.0
    promoter_holding_min: float = 40.0
    yoy_sales_growth_min: float = 15.0
    yoy_profit_growth_min: float = 20.0
    opm_min: float = 12.0
    cfo_pat_ratio_min: float = 0.70
    other_income_pbt_max: float = 0.15
    pe_max: float = 38.0
    peg_max: float = 1.5
    price_vs_52w_high_max: float = 0.96
    price_vs_200dma_min: float = 1.0

def safe_div(a: float, b: float, default: float = np.nan) -> float:
    if b is None or b == 0 or pd.isna(b):
        return default
    return a / b

def compute_optical_trap_flags(row: pd.Series) -> Dict[str, Any]:
    """Forensic Cash-Flow Shield + Core Earnings Shield."""
    flags = {
        "cfo_pat_fail": False,
        "other_income_spike": False,
        "reasons": []
    }

    cfo = row.get("cfo_ttm") or row.get("cfo_last_year")
    pat = row.get("pat_ttm") or row.get("pat_last_year")
    other_income = row.get("other_income")
    pbt = row.get("pbt")

    if cfo is not None and pat is not None and not pd.isna(cfo) and not pd.isna(pat):
        ratio = safe_div(cfo, pat)
        if ratio < 0.70:
            flags["cfo_pat_fail"] = True
            flags["reasons"].append(f"CFO/PAT = {ratio:.2f} < 0.70 (optical earnings trap)")

    if other_income is not None and pbt is not None and not pd.isna(other_income) and not pd.isna(pbt) and pbt != 0:
        oi_ratio = safe_div(other_income, pbt)
        if oi_ratio > 0.15:
            flags["other_income_spike"] = True
            flags["reasons"].append(f"Other Income / PBT = {oi_ratio:.2f} > 0.15 (one-time spike risk)")

    return flags

def apply_master_forensic_screen(
    df: pd.DataFrame,
    params: ScreenerParams
) -> pd.DataFrame:
    """
    Expects a DataFrame with columns (or mapped names):
    symbol, market_cap_cr, roce, roce_3y_avg, debt_to_equity,
    promoter_pledge_pct, promoter_holding_pct,
    yoy_sales_growth, yoy_profit_growth, opm,
    cfo_last_year, pat_last_year, other_income, pbt,
    pe, peg, current_price, high_52w, dma_200
    """
    required = [
        "symbol", "market_cap_cr", "roce", "roce_3y_avg", "debt_to_equity",
        "promoter_pledge_pct", "promoter_holding_pct",
        "yoy_sales_growth", "yoy_profit_growth", "opm",
        "cfo_last_year", "pat_last_year", "other_income", "pbt",
        "pe", "peg", "current_price", "high_52w", "dma_200"
    ]
    for col in required:
        if col not in df.columns:
            df[col] = np.nan

    # Optical trap detection first
    traps = df.apply(compute_optical_trap_flags, axis=1)
    df["cfo_pat_fail"] = traps.apply(lambda x: x["cfo_pat_fail"])
    df["other_income_spike"] = traps.apply(lambda x: x["other_income_spike"])
    df["trap_reasons"] = traps.apply(lambda x: "; ".join(x["reasons"]) if x["reasons"] else "")

    # Hard filters
    mask = (
        (df["market_cap_cr"] >= params.market_cap_min_cr) &
        (df["market_cap_cr"] <= params.market_cap_max_cr) &
        (df["roce"] >= params.roce_min) &
        (df["roce_3y_avg"] >= params.roce_3y_avg_min) &
        (df["debt_to_equity"] <= params.debt_to_equity_max) &
        (df["promoter_pledge_pct"] <= params.promoter_pledge_max) &
        (df["promoter_holding_pct"] >= params.promoter_holding_min) &
        (df["yoy_sales_growth"] >= params.yoy_sales_growth_min) &
        (df["yoy_profit_growth"] >= params.yoy_profit_growth_min) &
        (df["opm"] >= params.opm_min) &
        (~df["cfo_pat_fail"]) &
        (~df["other_income_spike"]) &
        (df["pe"] <= params.pe_max) &
        (df["peg"] <= params.peg_max) &
        (df["current_price"] <= params.price_vs_52w_high_max * df["high_52w"]) &
        (df["current_price"] >= params.price_vs_200dma_min * df["dma_200"])
    )

    result = df[mask].copy()
    result["screen_pass"] = True
    result["mos_score"] = (
        (params.pe_max - result["pe"]) / params.pe_max * 40 +
        (params.peg_max - result["peg"]) / params.peg_max * 30 +
        (1 - result["current_price"] / result["high_52w"]) * 30
    ).clip(0, 100)

    return result.sort_values("mos_score", ascending=False)

def post_merger_turnaround_bucket(df: pd.DataFrame) -> pd.DataFrame:
    """
    Stocks that pass CFO/EBITDA >= 80% + revenue/promoter expansion
    even if TTM PE > 38 (recent merger accounting).
    """
    if "cfo" not in df.columns or "ebitda" not in df.columns:
        return pd.DataFrame()

    mask = (
        (df["cfo"] / df["ebitda"].replace(0, np.nan) >= 0.80) &
        (df.get("revenue_growth_yoy", 0) > 10) &
        (df.get("promoter_holding_change", 0) >= 0)
    )
    return df[mask].copy()
