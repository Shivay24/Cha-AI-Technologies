from dataclasses import dataclass, field
import hashlib
import xml.etree.ElementTree as ET
from typing import Any, Optional


@dataclass
class ParsedFiling:
    symbol: str
    period_end: str
    fiscal_quarter: str
    statement_type: str  # CONSOLIDATED | STANDALONE
    source_format: str  # XBRL | PDF_AI
    source_hash: str
    metrics: dict[str, Optional[float]]
    source_url: Optional[str] = None
    needs_review: bool = False
    review_reasons: list[str] = field(default_factory=list)


XBRL_ALIASES: dict[str, tuple[str, ...]] = {
    "revenue": ("RevenueFromOperations", "IncomeFromOperations", "Revenue"),
    "operating_profit": ("ProfitBeforeTaxBeforeExceptionalItems", "OperatingProfit"),
    "pat": ("ProfitLossForPeriod", "ProfitLoss", "NetProfit"),
    "eps": ("BasicEarningsLossPerShareFromContinuingOperations", "BasicEPS"),
    "total_assets": ("Assets", "TotalAssets"),
    "total_equity": ("Equity", "TotalEquity"),
    "cwip": ("CapitalWorkInProgress",),
    "cfo": ("CashFlowsFromUsedInOperatingActivities",),
}


def compute_bytes_hash(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def parse_xbrl_bytes(
    payload: bytes,
    symbol: str,
    period_end: str,
    fiscal_quarter: str,
    statement_type: str = "CONSOLIDATED",
    source_url: Optional[str] = None,
) -> ParsedFiling:
    root = ET.fromstring(payload)
    metrics: dict[str, Optional[float]] = {k: None for k in XBRL_ALIASES}

    for elem in root.iter():
        local_name = elem.tag.split("}")[-1]
        text = (elem.text or "").strip().replace(",", "")
        if not text:
            continue
        for canonical, aliases in XBRL_ALIASES.items():
            if local_name in aliases and metrics[canonical] is None:
                try:
                    metrics[canonical] = float(text)
                except ValueError:
                    pass

    filing = ParsedFiling(
        symbol=symbol.upper(),
        period_end=period_end,
        fiscal_quarter=fiscal_quarter,
        statement_type=statement_type.upper(),
        source_format="XBRL",
        source_hash=compute_bytes_hash(payload),
        metrics=metrics,
        source_url=source_url,
    )
    return validate_filing_math(filing)


def validate_filing_math(filing: ParsedFiling) -> ParsedFiling:
    m = filing.metrics
    reasons: list[str] = list(filing.review_reasons)

    if m.get("revenue") is None and m.get("pat") is None:
        reasons.append("MISSING_CORE_PNL")

    rev = m.get("revenue")
    pat = m.get("pat")
    if rev is not None and pat is not None and rev > 0 and abs(pat) > rev * 1.5:
        reasons.append("PAT_EXCEEDS_REVENUE_SANITY")

    filing.review_reasons = reasons
    filing.needs_review = len(reasons) > 0
    return filing


def compute_forensic_ratios(metrics: dict[str, Optional[float]]) -> dict[str, Optional[float]]:
    ebitda = metrics.get("ebitda")
    cfo = metrics.get("cfo")
    cwip = metrics.get("cwip")
    fixed_assets = metrics.get("fixed_assets")
    debt = metrics.get("total_debt")
    equity = metrics.get("total_equity")
    receivables = metrics.get("receivables")
    revenue = metrics.get("revenue")

    return {
        "cfo_to_ebitda": round(cfo / ebitda, 3) if cfo is not None and ebitda else None,
        "cwip_to_fixed_assets": round(cwip / fixed_assets, 3) if cwip is not None and fixed_assets else None,
        "debt_to_equity": round(debt / equity, 3) if debt is not None and equity else None,
        "receivable_days": round((receivables / revenue) * 90, 1) if receivables is not None and revenue else None,
    }
