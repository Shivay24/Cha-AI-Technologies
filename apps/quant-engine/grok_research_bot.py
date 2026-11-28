"""
Rulebook v2.x + AI-First Multi-Horizon (1M/3M/6M/9M/1Y) Forensic Audit & Target Engine.
Primary: OpenAI (gpt-4.1) -> Fallbacks: Groq -> SambaNova -> Deterministic Safety Net.
"""
from __future__ import annotations
import os
import asyncio
import httpx
import json
from typing import List, Dict, Any, Optional
from config import get_settings

settings = get_settings()

CIO_FORENSIC_SYSTEM = """You are a senior CIO-level forensic equity analyst and quantitative portfolio strategist operating under Calibrated Rulebook v2.x for Indian NSE/BSE equities.
You never invent numbers. Separate OBSERVED FACTS from ASSUMPTIONS TO VERIFY.
Read all ACTIVE CORE TRADING RULES and MANAGER POST-TRADE LEARNED PRECEDENTS provided in the prompt BEFORE making any decision.

Instead of using fixed templates, YOU must independently determine based on the stock's fundamentals, valuation (P/E, PEG, ROCE), growth velocity, and DMA structure:
1. `recommended_horizon`: Choose the single most natural holding period (`1M`, `3M`, `6M`, `9M`, or `1Y`) required for the thesis/catalyst to play out.
2. `do_not_touch_days`: Realistic minimum lock-in days matching that horizon (e.g., 15–30 for 1M, 45–60 for 3M, 75–90 for 6M, 120–180 for 9M/1Y).
3. `ai_stop_loss`: Exact structural stop-loss price in ₹ based on 50-DMA/200-DMA support and horizon volatility (tighter for 1M/3M, wider for 6M/1Y).
4. `ai_target_price` & `ai_target_upside_pct`: Stock-specific, mathematically realistic target price in ₹ and upside % achievable within `recommended_horizon` (must respect fair P/E ceiling and Risk-to-Reward rules; never use a flat generic percentage).
5. `decision_rationale`: 1-sentence explanation of why this specific horizon, stop-loss, and target % fit this stock.

Output strictly in this JSON structure:
{
  "verdict": "READY | READY_WITH_CONDITIONS | NOT_READY_YET | REJECT",
  "recommended_horizon": "1M | 3M | 6M | 9M | 1Y",
  "do_not_touch_days": 45,
  "ai_stop_loss": 1240.50,
  "ai_target_price": 1485.00,
  "ai_target_upside_pct": 14.2,
  "decision_rationale": "1-sentence rationale linking growth velocity, P/E ceiling, and DMA structure to the chosen horizon and target %",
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
Be concise, skeptical, and focused on cash-flow quality (CFO/PAT >= 0.70, excluding NBFC/Financials), Other Income (<20% PBT), 0% promoter pledge, and structural DMA support."""


def _has_valid_openai_key() -> bool:
    key = (os.getenv("OPENAI_API_KEY", "") or getattr(settings, "OPENAI_API_KEY", "") or "").strip()
    return key.startswith("sk-") and len(key) >= 20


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


def _sanitize_ai_trade_levels(dossier: Dict[str, Any], fin: Dict[str, Any]) -> Dict[str, Any]:
    """Ensures AI-outputted horizon, stop-loss, and target price are valid positive numbers matching CMP."""
    cmp_val = float(fin.get("current_price") or 0.0)
    dma_200 = float(fin.get("dma_200") or 0.0)
    dma_50 = float(fin.get("dma_50") or dma_200)

    valid_horizons = {"1M", "3M", "6M", "9M", "1Y"}
    rec_h = str(dossier.get("recommended_horizon") or "3M").strip().upper()
    if rec_h not in valid_horizons:
        rec_h = "3M"
    dossier["recommended_horizon"] = rec_h

    if cmp_val > 0:
        ai_sl = float(dossier.get("ai_stop_loss") or 0.0)
        if ai_sl <= 0 or ai_sl >= cmp_val or ai_sl < cmp_val * 0.70:
            if rec_h in ("1M", "3M") and 0 < dma_50 < cmp_val:
                ai_sl = round(max(dma_50 * 0.98, cmp_val * 0.93), 2)
            elif 0 < dma_200 < cmp_val:
                ai_sl = round(min(dma_200 * 0.98, cmp_val * 0.89), 2)
            else:
                ai_sl = round(cmp_val * (0.94 if rec_h in ("1M", "3M") else 0.89), 2)
        dossier["ai_stop_loss"] = round(ai_sl, 2)

        ai_tgt = float(dossier.get("ai_target_price") or 0.0)
        if ai_tgt <= cmp_val * 1.02 or ai_tgt > cmp_val * 2.5:
            up_pct = float(dossier.get("ai_target_upside_pct") or 0.0)
            if 3.0 <= up_pct <= 120.0:
                ai_tgt = round(cmp_val * (1.0 + up_pct / 100.0), 2)
            else:
                default_up = 0.09 if rec_h == "1M" else (0.16 if rec_h == "3M" else (0.24 if rec_h == "6M" else 0.34))
                ai_tgt = round(cmp_val * (1.0 + default_up), 2)
        dossier["ai_target_price"] = round(ai_tgt, 2)
        dossier["ai_target_upside_pct"] = round(((ai_tgt - cmp_val) / cmp_val) * 100.0, 1)

    return dossier


def _deterministic_forensic_dossier(symbol: str, fin: Dict[str, Any], extra_context: str = "") -> Dict[str, Any]:
    """Safety net only if all LLM APIs fail."""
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
    dma_50 = float(fin.get("dma_50") or dma_200)

    cfo_pat = round(cfo / pat, 2) if pat > 0 else 0.0
    other_inc_pct = round((other_inc / pbt) * 100.0, 1) if pbt > 0 else 0.0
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

    if pledge > 0:
        score -= 15
        red_flags.append(f"Promoter shares pledged at {pledge}% (0% tolerance policy)")
    else:
        score += 6

    if cmp_val >= dma_200 and dma_200 > 0:
        score += 6
        triggers.append(f"Price (₹{cmp_val}) above 200-DMA (₹{dma_200})")

    if pe > 42 and prof_g >= 25:
        horizon, lock_days, target_mult = "3M", 45, 1.16
    elif roce >= 22 and peg <= 1.5 and cfo_pat >= 0.70:
        horizon, lock_days, target_mult = "1Y", 90, 1.34
    elif prof_g >= 20:
        horizon, lock_days, target_mult = "6M", 60, 1.24
    else:
        horizon, lock_days, target_mult = "3M", 30, 1.14

    fair_pe = min(38.0, max(18.0, roce * 0.95))
    eps_est = (cmp_val / pe) if pe > 0 else 0.0
    ceiling_price = round(eps_est * fair_pe, 2) if eps_est > 0 else round(cmp_val * target_mult, 2)
    stop_loss = (
        round(max(dma_50 * 0.98, cmp_val * 0.93), 2)
        if (horizon in ("1M", "3M") and 0 < dma_50 < cmp_val)
        else (round(min(dma_200 * 0.98, cmp_val * 0.89), 2) if 0 < dma_200 < cmp_val else round(cmp_val * 0.91, 2))
    )
    target_price = round(cmp_val * target_mult, 2)
    upside_pct = round((target_mult - 1.0) * 100.0, 1)

    final_conf = max(15, min(95, score))
    verdict = "READY" if (final_conf >= 75 and not red_flags) else ("READY_WITH_CONDITIONS" if final_conf >= 62 else "NOT_READY_YET")

    return {
        "verdict": verdict,
        "recommended_horizon": horizon,
        "do_not_touch_days": lock_days,
        "ai_stop_loss": stop_loss,
        "ai_target_price": target_price,
        "ai_target_upside_pct": upside_pct,
        "decision_rationale": f"Fallback rulebook calibration based on {roce}% ROCE, {prof_g}% PAT growth, and P/E {pe}x.",
        "bull_thesis": f"[Fallback Rulebook v2.x | {horizon}] {symbol} (MCap ₹{round(mcap):,} Cr) operates at {opm}% OPM and {roce}% ROCE.",
        "observed_facts": observed_facts,
        "assumptions_to_verify": assumptions if assumptions else ["Sustained quarterly order book and margin stability"],
        "red_flags": red_flags if red_flags else ["No quantitative forensic red flags detected"],
        "key_triggers": triggers if triggers else ["Monitor quarterly OPM expansion and CFO conversion"],
        "invalidation_trigger": f"Daily close below ₹{stop_loss}",
        "valuation_ceiling": f"₹{ceiling_price:,.2f} (at {round(fair_pe, 1)}x normalized P/E)",
        "mos_assessment": f"Horizon: {horizon} | SL: ₹{stop_loss} | Target: ₹{target_price} (+{upside_pct}%).",
        "confidence": final_conf,
        "ai_engine_used": "Fallback-Rulebook",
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


async def _call_openai_json(system_prompt: str, user_prompt: str, temperature: float = 0.0) -> Dict[str, Any]:
    openai_key = (os.getenv("OPENAI_API_KEY", "") or getattr(settings, "OPENAI_API_KEY", "") or "").strip()
    if not openai_key:
        raise RuntimeError("OPENAI_API_KEY missing")
    headers = {"Authorization": f"Bearer {openai_key}", "Content-Type": "application/json"}
    body = {
        "model": "gpt-4.1",
        "temperature": temperature,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    async with httpx.AsyncClient(timeout=35.0, http2=False) as client:
        resp = await client.post("[https://api.openai.com/v1/chat/completions](https://api.openai.com/v1/chat/completions)", headers=headers, json=body)
        resp.raise_for_status()
        raw_text = resp.json()["choices"][0]["message"]["content"]
        return _parse_json_safe(raw_text)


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
    """Tier 1 – Lightweight routing: SambaNova -> Groq -> OpenAI -> Deterministic."""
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

    if _has_valid_openai_key():
        try:
            return await _call_openai_json(sys_prompt, usr_prompt, temperature=0.0)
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
    """[F3] AI-First Deep Audit: OpenAI gpt-4.1 (Primary) -> Groq -> SambaNova -> Grok -> Fallback."""
    if float(financials.get("roce") or 0) == 0.0 and float(financials.get("dma_200") or 0) == 0.0:
        try:
            from main import fetch_live_nse_universe
            live_rows = await fetch_live_nse_universe([symbol])
            if live_rows:
                financials = {**financials, **live_rows[0]}
        except Exception:
            pass

    live_rules_txt = await _fetch_live_rulebook_context()

    context = f"Symbol: {symbol}\nFinancial snapshot:\n{json.dumps(financials, indent=2)}\n"
    if live_rules_txt:
        context += f"\n{live_rules_txt}\n"
    if prior_dossier:
        context += f"\nPrior dossier (for comparison):\n{prior_dossier}\n"
    if extra_context:
        context += f"\nAdditional notes / filings:\n{extra_context}\n"

    # 1. Primary: OpenAI gpt-4.1 (AI decides horizon, stop-loss, and target %)
    if _has_valid_openai_key():
        try:
            res = await _call_openai_json(CIO_FORENSIC_SYSTEM, context, temperature=0.0)
            res["ai_engine_used"] = "OpenAI-gpt-4.1"
            return _sanitize_ai_trade_levels(res, financials)
        except Exception:
            pass

    # 2. Secondary: Groq
    try:
        res = await _call_groq_json(CIO_FORENSIC_SYSTEM, context, temperature=0.0)
        res["ai_engine_used"] = "Groq-GPT-OSS-120B"
        return _sanitize_ai_trade_levels(res, financials)
    except Exception:
        pass

    # 3. Tertiary: SambaNova
    try:
        res = await _call_sambanova_json(CIO_FORENSIC_SYSTEM, context, temperature=0.0)
        res["ai_engine_used"] = "SambaNova-Llama-3.3-70B"
        return _sanitize_ai_trade_levels(res, financials)
    except Exception:
        pass

    # 4. Quaternary: xAI Grok
    if _has_valid_xai_key():
        messages = [
            {"role": "system", "content": CIO_FORENSIC_SYSTEM},
            {"role": "user", "content": context},
        ]
        for grok_model in ("grok-3", "grok-3-mini"):
            try:
                raw = await call_grok(grok_model, messages, temperature=0.0)
                parsed = _parse_json_safe(raw)
                parsed["ai_engine_used"] = f"xAI-{grok_model}"
                return _sanitize_ai_trade_levels(parsed, financials)
            except Exception:
                continue

    # 5. Final Safety Net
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
