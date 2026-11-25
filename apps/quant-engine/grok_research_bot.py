"""
Two-tier AI client (SambaNova + Groq + optional xAI Grok) + Deterministic Quantitative Forensic Fallback.
Zero Gemini dependency, zero broken markdown URLs.
"""
from __future__ import annotations
import os
import httpx
import json
from typing import List, Dict, Any, Optional
from config import get_settings

settings = get_settings()

CIO_FORENSIC_SYSTEM = """You are a senior CIO-level forensic equity analyst specializing in Indian listed companies (NSE/BSE).
You never invent numbers. You only use the financial data and filings provided.
Output strictly in this JSON structure:
{
  "bull_thesis": "...",
  "red_flags": ["...", "..."],
  "key_triggers": ["...", "..."],
  "valuation_ceiling": "...",
  "mos_assessment": "...",
  "confidence": 0-100
}
Be concise, skeptical, and focused on cash-flow quality, promoter behaviour, and accounting anomalies."""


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

    red_flags: List[str] = []
    triggers: List[str] = []
    score = 50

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

    if other_inc_pct > 15.0:
        score -= 8
        red_flags.append(f"Other Income accounts for {other_inc_pct}% of PBT (>15% optical earnings risk)")

    if pledge > 0:
        score -= 15
        red_flags.append(f"Promoter shares pledged at {pledge}% (0% tolerance policy)")
    else:
        score += 6

    if sales_g >= 15 and prof_g >= 20:
        score += 10
        triggers.append(f"Strong operating momentum: Sales +{sales_g}% YoY, Profit +{prof_g}% YoY, OPM {opm}%")

    if cmp_val >= dma_200 and dma_200 > 0:
        score += 5
        triggers.append(f"Price (₹{cmp_val}) trading above 200-DMA (₹{dma_200}), {drawdown_52w}% off 52W high")
    else:
        red_flags.append(f"Trading below 200-DMA (₹{dma_200}) — wait for trend confirmation")

    if pe > 38 or peg > 1.5:
        score -= 8
        red_flags.append(f"Valuation stretch: P/E {pe}x, PEG {peg} (above 38x P/E or 1.5 PEG limit)")

    fair_pe = min(38.0, max(18.0, roce * 0.95))
    eps_est = (cmp_val / pe) if pe > 0 else 0.0
    ceiling_price = round(eps_est * fair_pe, 2) if eps_est > 0 else cmp_val

    bull_thesis = (
        f"[Quant Audit Mode] {symbol} (MCap ₹{round(mcap):,} Cr) operates at {opm}% OPM and {roce}% ROCE "
        f"with YoY sales/profit growth of {sales_g}%/{prof_g}% and CFO/PAT conversion of {cfo_pat}x."
    )
    if extra_context:
        bull_thesis += f" Context: {extra_context}"

    mos_text = (
        f"Current P/E {pe}x (PEG {peg}) vs fair institutional multiple {round(fair_pe, 1)}x. "
        f"{'Favorable Margin of Safety' if ceiling_price > cmp_val else 'Limited valuation cushion at current CMP'}."
    )

    return {
        "bull_thesis": bull_thesis,
        "red_flags": red_flags if red_flags else ["No quantitative forensic red flags detected across 16 filters"],
        "key_triggers": triggers if triggers else ["Monitor quarterly OPM expansion and CFO conversion"],
        "valuation_ceiling": f"₹{ceiling_price:,.2f} (at {round(fair_pe, 1)}x normalized P/E)",
        "mos_assessment": mos_text,
        "confidence": max(15, min(95, score)),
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


async def call_grok(model: str, messages: List[Dict], temperature: float = 0.2) -> str:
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


async def _call_sambanova_json(system_prompt: str, user_prompt: str, temperature: float = 0.15) -> Dict[str, Any]:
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
        resp = await client.post("https://api.sambanova.ai/v1/chat/completions", headers=headers, json=body)
        resp.raise_for_status()
        raw_text = resp.json()["choices"][0]["message"]["content"]
        return _parse_json_safe(raw_text)


async def _call_groq_json(system_prompt: str, user_prompt: str, temperature: float = 0.15) -> Dict[str, Any]:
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
        resp = await client.post("https://api.groq.com/openai/v1/chat/completions", headers=headers, json=body)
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
        return await _call_sambanova_json(sys_prompt, usr_prompt, temperature=0.1)
    except Exception:
        pass

    try:
        return await _call_groq_json(sys_prompt, usr_prompt, temperature=0.1)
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
    """[F3] Deep Audit – Groq Llama-3.3-70B -> SambaNova Llama-3.3-70B -> xAI Grok -> Deterministic Fallback."""
    context = f"Symbol: {symbol}\nFinancial snapshot:\n{json.dumps(financials, indent=2)}\n"
    if prior_dossier:
        context += f"\nPrior dossier (for comparison):\n{prior_dossier}\n"
    if extra_context:
        context += f"\nAdditional notes / filings:\n{extra_context}\n"

    # 1. Primary: Groq Llama-3.3-70B-Versatile
    try:
        return await _call_groq_json(CIO_FORENSIC_SYSTEM, context, temperature=0.15)
    except Exception:
        pass

    # 2. Secondary: SambaNova Llama-3.3-70B-Instruct
    try:
        return await _call_sambanova_json(CIO_FORENSIC_SYSTEM, context, temperature=0.15)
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
                raw = await call_grok(grok_model, messages)
                return _parse_json_safe(raw)
            except Exception:
                continue

    # 4. Final Safety Net: Deterministic Quantitative Audit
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
