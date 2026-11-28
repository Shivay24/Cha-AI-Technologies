"""
Rulebook v2.x + Multi-Horizon (1M/3M/6M/9M/1Y) Forensic Audit Engine.
Combines Live Supabase Rulebook + Groq + SambaNova + xAI Grok + Deterministic Rulebook Anchor.
"""
from __future__ import annotations
import os
import asyncio
import httpx
import json
from typing import List, Dict, Any, Optional
from config import get_settings

settings = get_settings()

CIO_FORENSIC_SYSTEM = """You are a senior CIO-level forensic equity judge operating under Calibrated Rulebook v2.x for Indian NSE/BSE equities.
You never invent numbers. Separate OBSERVED FACTS from ASSUMPTIONS TO VERIFY.
Strictly enforce all ACTIVE CORE TRADING RULES and LEARNED PRECEDENTS provided in the prompt.
Honor the quantitative `recommended_horizon` and `do_not_touch_days` anchor passed in the input so horizon classification remains 100% consistent across all terminal entry points.
Output strictly in this JSON structure:
{
  "verdict": "READY | READY_WITH_CONDITIONS | NOT_READY_YET | REJECT",
  "recommended_horizon": "1M | 3M | 6M | 9M | 1Y",
  "do_not_touch_days": 30,
  "bull_thesis": "2-sentence institutional thesis backed by verified numbers",
  "observed_facts": ["Verified metric 1", "Verified metric 2"],
  "assumptions_to_verify": ["Unproven growth/margin assumption 1"],
  "red_flags": ["Forensic red flag or NONE"],
  "key_triggers": ["Concrete catalyst 1", "Concrete catalyst 2"],
  "invalidation_trigger": "Exact price (50-DMA/200-DMA) or fundamental invalidation condition",
  "valuation_ceiling": "₹X,XXX (at Yx normalized P/E)",
  "mos_assessment": "Valuation & R:R assessment for the recommended horizon",
  "confidence": 85
}
Be concise, skeptical, and focused on cash-flow quality (CFO/PAT >= 0.70), Other Income (<20% PBT), 0% promoter pledge, and structural DMA support."""


def _has_valid_xai_key() -> bool:
    key = (getattr(settings, "XAI_API_KEY", "") or "").strip()
    return bool(key) and not key.startswith("your_") and len(key) >= 15


async def _sb_rest(
    method: str,
    path: str,
    json_body: Optional[Dict[str, Any]] = None,
    prefer: str = "return=representation",
) -> Any:
    url = f"{settings.SUPABASE_URL.rstrip('/')}/rest/v1/{path}"
    headers = {
        "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
        "Content-Type": "application/json",
        "Prefer": prefer,
    }
    async with httpx.AsyncClient(timeout=8.0, http2=False) as client:
        resp = await client.request(method, url, json=json_body, headers=headers)
        if resp.status_code >= 400:
            return []
        return resp.json() if resp.text else []


async def _fetch_live_rulebook_context() -> str:
    """Fetches active core_trading_rules and cio_learned_rules from Supabase for [F3] enforcement."""
    try:
        core_task = _sb_rest(
            "GET",
            "core_trading_rules?select=rule_code,category,rule_title,rule_statement&is_active=eq.true&order=category.asc,rule_code.asc",
        )
        learned_task = _sb_rest(
            "GET",
            "cio_learned_rules?select=symbol,horizon_used,extracted_rule&order=created_at.desc&limit=15",
        )
        core_rows, learned_rows = await asyncio.gather(core_task, learned_task)

        lines: List[str] = []
        if isinstance(core_rows, list) and core_rows:
            lines.append("ACTIVE CORE TRADING RULES (MANDATORY ENFORCEMENT):")
            for r in core_rows:
                lines.append(f"- [{r.get('rule_code')} | {r.get('category')}] {r.get('rule_title')}: {r.get('rule_statement')}")

        if isinstance(learned_rows, list) and learned_rows:
            lines.append("\nMANAGER POST-TRADE LEARNED PRECEDENTS:")
            for lr in learned_rows:
                lines.append(f"- [{lr.get('symbol')} | {lr.get('horizon_used') or '1Y'}] {lr.get('extracted_rule')}")

        return "\n".join(lines)
    except Exception:
        return ""


def _compute_canonical_horizon(fin: Dict[str, Any]) -> Dict[str, Any]:
    """Single deterministic source of truth for natural holding horizon across [F1], [F3], [F7], and CLI."""
    roce = float(fin.get("roce") or 0.0)
    pe = float(fin.get("pe") or 0.0)
    peg = float(fin.get("peg") or 9.9)
    prof_g = float(fin.get("yoy_profit_growth") or 0.0)
    sales_g = float(fin.get("yoy_sales_growth") or 0.0)
    cfo = float(fin.get("cfo_last_year") or 0.0)
    pat = float(fin.get("pat_last_year") or 0.0)
    cmp_val = float(fin.get("current_price") or 0.0)
    dma_200 = float(fin.get("dma_200") or 0.0)
    dma_50 = float(fin.get("dma_50") or dma_200)

    cfo_pat = (cfo / pat) if pat > 0 else 0.0

    # 1. High-Valuation Momentum / Earnings Acceleration -> 3M
    if pe > 42 and prof_g >= 25 and (dma_50 <= 0 or cmp_val >= dma_50 * 0.97):
        return {"horizon": "3M", "lock_days": 45, "target_mult": 1.18, "basis": "High P/E (>42x) momentum cycle"}

    # 2. True Structural Compounder (High ROCE + Reasonable PEG + Strong Cash Conversion) -> 1Y
    if roce >= 22 and 0 < peg <= 1.55 and cfo_pat >= 0.70 and (dma_200 <= 0 or cmp_val >= dma_200 * 0.95):
        return {"horizon": "1Y", "lock_days": 90, "target_mult": 1.35, "basis": "High-ROCE cash compounder at fair PEG"}

    # 3. Mid-Term Earnings / Capex Re-rating -> 6M
    if prof_g >= 20 or (roce >= 18 and sales_g >= 15):
        return {"horizon": "6M", "lock_days": 60, "target_mult": 1.25, "basis": "Mid-term earnings/operating leverage trajectory"}

    # 4. Short-Term Catalyst / Base Breakout -> 3M (or 1M if weak fundamentals)
    if roce >= 14 or sales_g >= 12:
        return {"horizon": "3M", "lock_days": 30, "target_mult": 1.16, "basis": "Tactical 1-quarter catalyst window"}

    return {"horizon": "1M", "lock_days": 15, "target_mult": 1.10, "basis": "Short-term event/technical swing only"}


def _deterministic_forensic_dossier(symbol: str, fin: Dict[str, Any], extra_context: str = "") -> Dict[str, Any]:
    mcap = float(fin.get("market_cap_cr") or 0.0)
    roce = float(fin.get("roce") or 0.0)
    pe = float(fin.get("pe") or 0.0)
    peg = float(fin.get("peg") or 9.9)
    opm = float(fin.get("opm") or 0.0)
    sales_g = float(fin.get("yoy_sales_growth") or 0.0)
    prof_g = float(fin.get("yoy_profit_growth") or 0.0)
    cfo = float(fin.get("cfo_last_year") or 0.0)
    pat = float(fin.get("pat_last_year") or 0.0)
    other_inc = float(fin.get("other_income") or 0.0)
    pbt = float(fin.get("pbt") or 1.0)
    pledge = float(fin.get("promoter_pledge_pct") or 0.0)
    cmp_val = float(fin.get("current_price") or 0.0)
    dma_200 = float(fin.get("dma_200") or 0.0)
    high_52w = float(fin.get("high_52w") or cmp_val)

    cfo_pat = round(cfo / pat, 2) if pat > 0 else 0.0
    other_inc_pct = round((other_inc / pbt) * 100.0, 1) if pbt > 0 else 0.0
    drawdown_52w = round(((high_52w - cmp_val) / high_52w) * 100.0, 1) if high_52w > 0 else 0.0
    pct_from_200 = round(((cmp_val - dma_200) / dma_200) * 100.0, 1) if dma_200 > 0 else 0.0

    observed_facts: List[str] = [
        f"MCap ₹{round(mcap):,} Cr | ROCE {roce}% | OPM {opm}%",
        f"YoY Sales +{sales_g}% | YoY PAT +{prof_g}% | CFO/PAT {cfo_pat}x",
        f"CMP ₹{cmp_val} ({pct_from_200:+.1f}% vs 200-DMA ₹{dma_200}) | P/E {pe}x | PEG {peg}",
    ]
    assumptions: List[str] = []
    red_flags: List[str] = []
    triggers: List[str] = []
    score = 52

    if roce >= 20:
        score += 12
        triggers.append(f"Superior capital efficiency with ROCE at {roce}% (>=20% hurdle)")
    else:
        score -= 10
        red_flags.append(f"ROCE at {roce}% is below institutional 20% benchmark")

    if cfo_pat >= 0.70:
        score += 12
        triggers.append(f"Healthy cash conversion: CFO/PAT at {cfo_pat}x")
    elif pat > 0:
        score -= 12
        red_flags.append(f"Weak cash realization: CFO/PAT at {cfo_pat}x (<0.70x guardrail)")
        assumptions.append("Requires working capital release in upcoming quarters to validate paper profits")

    if other_inc_pct > 20.0:
        score -= 8
        red_flags.append(f"Other Income accounts for {other_inc_pct}% of PBT (>20% non-operating profit risk)")
    elif other_inc_pct > 15.0:
        assumptions.append(f"Other Income is {other_inc_pct}% of PBT — verify treasury yield vs one-off gains")

    if pledge > 0:
        score -= 15
        red_flags.append(f"Promoter shares pledged at {pledge}% (0% tolerance policy)")
    else:
        score += 6

    if sales_g >= 15 and prof_g >= 20:
        score += 10
        triggers.append(f"Strong operating momentum: Sales +{sales_g}% YoY, Profit +{prof_g}% YoY, OPM {opm}%")

    is_clean_compounder = roce >= 25.0 and cfo_pat >= 0.70 and pledge == 0
    if cmp_val >= dma_200 and dma_200 > 0:
        score += 6
        triggers.append(f"Price (₹{cmp_val}) above 200-DMA (₹{dma_200}), {drawdown_52w}% off 52W high")
    elif is_clean_compounder and pct_from_200 >= -5.0:
        score += 3
        triggers.append(f"Clean compounder pullback within 5% of 200-DMA ({pct_from_200}%)")
    else:
        score -= 6
        red_flags.append(f"Trading {abs(pct_from_200)}% below 200-DMA (₹{dma_200}) — wait for trend reclaim")

    h_spec = _compute_canonical_horizon(fin)
    horizon = h_spec["horizon"]
    lock_days = h_spec["lock_days"]
    target_mult = h_spec["target_mult"]
    if horizon == "3M" and pe > 42:
        assumptions.append("Elevated P/E (>42x) suits 3M momentum/earnings cycle rather than 1Y multiple expansion")

    if pe > 38 or peg > 1.5:
        score -= 6
        assumptions.append(f"Valuation stretch (P/E {pe}x, PEG {peg}) requires sustained >20% quarterly EPS delivery")

    fair_pe = min(38.0, max(18.0, roce * 0.95))
    eps_est = (cmp_val / pe) if pe > 0 else 0.0
    ceiling_price = round(eps_est * fair_pe, 2) if eps_est > 0 else round(cmp_val * target_mult, 2)
    stop_loss = round(min(dma_200 * 0.98, cmp_val * 0.89), 2) if dma_200 > 0 else round(cmp_val * 0.89, 2)

    final_conf = max(15, min(95, score))
    verdict = "READY" if (final_conf >= 75 and not red_flags) else ("READY_WITH_CONDITIONS" if final_conf >= 62 else "NOT_READY_YET")

    bull_thesis = (
        f"[Rulebook v2.x | {horizon} Horizon] {symbol} (MCap ₹{round(mcap):,} Cr) operates at {opm}% OPM and {roce}% ROCE "
        f"with YoY sales/profit growth of {sales_g}%/{prof_g}% and CFO/PAT conversion of {cfo_pat}x."
    )
    if extra_context:
        bull_thesis += f" Context: {extra_context}"

    mos_text = (
        f"Recommended Horizon: {horizon} (Do-Not-Touch Lock: {lock_days}d). Current P/E {pe}x (PEG {peg}) vs fair multiple {round(fair_pe, 1)}x. "
        f"Structural SL: ₹{stop_loss} | Horizon Target: ₹{round(cmp_val * target_mult, 2)}."
    )

    return {
        "verdict": verdict,
        "recommended_horizon": horizon,
        "do_not_touch_days": lock_days,
        "bull_thesis": bull_thesis,
        "observed_facts": observed_facts,
        "assumptions_to_verify": assumptions if assumptions else ["Sustained quarterly order book and margin stability"],
        "red_flags": red_flags if red_flags else ["No quantitative forensic red flags detected under Rulebook v2.x"],
        "key_triggers": triggers if triggers else ["Monitor quarterly OPM expansion and CFO conversion"],
        "invalidation_trigger": f"Daily close below ₹{stop_loss} or quarterly CFO/PAT deterioration",
        "valuation_ceiling": f"₹{ceiling_price:,.2f} (at {round(fair_pe, 1)}x normalized P/E)",
        "mos_assessment": mos_text,
        "confidence": final_conf,
    }


def _parse_json_safe(raw: str) -> Dict[str, Any]:
    cleaned = (raw or "").strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()
    try:
        return json.loads(cleaned)
    except Exception:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            return json.loads(cleaned[start : end + 1])
        raise


async def call_grok(model: str, messages: List[Dict], temperature: float = 0.0) -> str:
    headers = {
        "Authorization": f"Bearer {settings.XAI_API_KEY}",
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=45.0, http2=False) as client:
        resp = await client.post(
            f"{settings.XAI_BASE_URL.rstrip('/')}/chat/completions",
            headers=headers,
            json={
                "model": model,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": 2048,
            },
        )
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"]


async def _call_sambanova_json(system_prompt: str, user_prompt: str, temperature: float = 0.0) -> Dict[str, Any]:
    samba_key = os.getenv("SAMBANOVA_API_KEY", "").strip()
    if not samba_key:
        raise RuntimeError("SAMBANOVA_API_KEY missing")
    headers = {"Authorization": f"Bearer {samba_key}", "Content-Type": "application/json"}
    body = {
        "model": "Meta-Llama-3.3-70B-Instruct",
        "temperature": temperature,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    async with httpx.AsyncClient(timeout=30.0, http2=False) as client:
        resp = await client.post("[https://api.sambanova.ai/v1/chat/completions](https://api.sambanova.ai/v1/chat/completions)", headers=headers, json=body)
        resp.raise_for_status()
        raw_text = resp.json()["choices"][0]["message"]["content"]
        return _parse_json_safe(raw_text)


async def _call_groq_json(system_prompt: str, user_prompt: str, temperature: float = 0.0) -> Dict[str, Any]:
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if not groq_key:
        raise RuntimeError("GROQ_API_KEY missing")
    headers = {"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"}
    body = {
        "model": "openai/gpt-oss-120b",
        "temperature": temperature,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    async with httpx.AsyncClient(timeout=30.0, http2=False) as client:
        resp = await client.post("[https://api.groq.com/openai/v1/chat/completions](https://api.groq.com/openai/v1/chat/completions)", headers=headers, json=body)
        resp.raise_for_status()
        raw_text = resp.json()["choices"][0]["message"]["content"]
        return _parse_json_safe(raw_text)


async def triage_news(headline: str, summary: str) -> Dict[str, str]:
    """Tier 1 – Lightweight routing: SambaNova -> Groq -> Deterministic."""
    sys_prompt = (
        'Classify Indian equity news and summarize its concrete business impact in 1 crisp sentence. '
        'Reply strictly in JSON: {"sentiment": "Bullish|Bearish|Neutral", '
        '"materiality": "Structural Catalyst|Governance Red Flag|Market Noise", "thesis_impact": "one sentence"}'
    )
    usr_prompt = f"Headline: {headline}\nSummary: {summary}"

    try:
        return await _call_sambanova_json(sys_prompt, usr_prompt, temperature=0.0)
    except Exception:
        pass

    try:
        return await _call_groq_json(sys_prompt, usr_prompt, temperature=0.0)
    except Exception:
        pass

    text = f"{headline} {summary}".lower()
    if any(w in text for w in ["fraud", "pledge", "resign", "sebi", "default", "raid", "penalty"]):
        return {"sentiment": "Bearish", "materiality": "Governance Red Flag", "thesis_impact": "Potential governance or compliance overhang detected."}
    if any(w in text for w in ["order win", "capex", "expansion", "margin", "acquisition", "approval"]):
        return {"sentiment": "Bullish", "materiality": "Structural Catalyst", "thesis_impact": "Positive earnings or capacity expansion catalyst."}
    return {"sentiment": "Neutral", "materiality": "Market Noise", "thesis_impact": "Routine market update without material thesis shift."}


async def deep_forensic_audit(
    symbol: str,
    financials: Dict[str, Any],
    prior_dossier: Optional[str] = None,
    extra_context: str = "",
) -> Dict[str, Any]:
    """[F3] Deep Audit – Live Rulebook Injection + Deterministic Horizon Lock + Groq -> SambaNova -> Grok -> Fallback."""
    # Self-heal if caller passed a partial/zeroed financial payload (e.g., ROCE and 200-DMA both 0)
    if float(financials.get("roce") or 0) == 0.0 and float(financials.get("dma_200") or 0) == 0.0:
        try:
            from main import fetch_live_nse_universe
            live_rows = await fetch_live_nse_universe([symbol])
            if live_rows:
                financials = {**financials, **live_rows[0]}
        except Exception:
            pass

    h_spec = _compute_canonical_horizon(financials)
    live_rules_txt = await _fetch_live_rulebook_context()

    context = (
        f"Symbol: {symbol}\n"
        f"Deterministic Horizon Anchor: {h_spec['horizon']} (Do-Not-Touch: {h_spec['lock_days']} days — {h_spec['basis']})\n"
        f"Financial snapshot:\n{json.dumps(financials, indent=2)}\n"
    )
    if live_rules_txt:
        context += f"\n{live_rules_txt}\n"
    if prior_dossier:
        context += f"\nPrior dossier (for comparison):\n{prior_dossier}\n"
    if extra_context:
        context += f"\nAdditional notes / filings:\n{extra_context}\n"

    def _lock_horizon_fields(dossier_obj: Dict[str, Any]) -> Dict[str, Any]:
        dossier_obj["recommended_horizon"] = h_spec["horizon"]
        dossier_obj["do_not_touch_days"] = h_spec["lock_days"]
        return dossier_obj

    # 1. Primary: Groq (temperature=0.0 for deterministic output)
    try:
        res = await _call_groq_json(CIO_FORENSIC_SYSTEM, context, temperature=0.0)
        return _lock_horizon_fields(res)
    except Exception:
        pass

    # 2. Secondary: SambaNova
    try:
        res = await _call_sambanova_json(CIO_FORENSIC_SYSTEM, context, temperature=0.0)
        return _lock_horizon_fields(res)
    except Exception:
        pass

    # 3. Tertiary: xAI Grok (if valid XAI_API_KEY is configured)
    if _has_valid_xai_key():
        messages = [
            {"role": "system", "content": CIO_FORENSIC_SYSTEM},
            {"role": "user", "content": context},
        ]
        for grok_model in ("grok-3", "grok-3-mini"):
            try:
                raw = await call_grok(grok_model, messages, temperature=0.0)
                return _lock_horizon_fields(_parse_json_safe(raw))
            except Exception:
                continue

    # 4. Final Safety Net: Deterministic Rulebook Audit
    return _deterministic_forensic_dossier(symbol, financials, extra_context)


async def store_dossier(owner_id: str, symbol: str, dossier: Dict, content: str, embedding: Optional[List[float]] = None):
    row: Dict[str, Any] = {
        "owner_id": owner_id,
        "symbol": symbol,
        "dossier_type": "forensic",
        "content": content,
        "structured_json": dossier,
    }
    if embedding is not None:
        row["embedding"] = embedding
    await _sb_rest("POST", "stock_knowledge_vault", json_body=row, prefer="return=minimal")


async def retrieve_prior_dossiers(owner_id: str, symbol: str, query_embedding: List[float], top_k: int = 3) -> List[Dict]:
    res = await _sb_rest(
        "POST",
        "rpc/match_stock_knowledge",
        json_body={
            "query_embedding": query_embedding,
            "match_threshold": 0.65,
            "match_count": top_k,
            "p_owner_id": owner_id,
            "p_symbol": symbol,
        },
    )
    return res if isinstance(res, list) else []
