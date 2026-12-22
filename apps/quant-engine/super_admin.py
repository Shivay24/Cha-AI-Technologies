import asyncio
import json
from datetime import datetime, timezone
from typing import Dict, Any, Callable, Optional
import httpx
import pyotp
from fastapi import APIRouter, Body, HTTPException, Request
from fastapi.responses import HTMLResponse

router = APIRouter(prefix="/super-admin/api", tags=["Super Admin"])

# Dependencies injected from main.py
_deps: Dict[str, Any] = {}


def init_super_admin_deps(
    sb_request_fn: Callable,
    is_admin_auth_fn: Callable,
    make_session_token_fn: Callable,
    get_pms_summary_fn: Callable,
    totp_secret: str,
    api_burn_stats: Dict[str, Any],
):
    _deps["sb_request"] = sb_request_fn
    _deps["is_admin_authenticated"] = is_admin_auth_fn
    _deps["make_session_token"] = make_session_token_fn
    _deps["get_pms_summary"] = get_pms_summary_fn
    _deps["totp_secret"] = totp_secret
    _deps["api_burn_stats"] = api_burn_stats


def _require_super_admin(request: Request):
    # Accept either cookie (same-site) OR Authorization Bearer token (cross-site Pages/APK)
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header.replace("Bearer ", "").strip()
        if token == _deps["make_session_token"]():
            return
    if _deps["is_admin_authenticated"](request):
        return
    raise HTTPException(
        status_code=401,
        detail="2FA Session Expired. Please verify TOTP first.",
    )


async def _log_audit(
    actor_email: str,
    action_type: str,
    target_owner_id: str = "",
    details: str = "",
    actor_role: str = "SUPER_ADMIN",
):
    try:
        await _deps["sb_request"](
            "POST",
            "platform_audit_logs",
            json_body={
                "actor_email": actor_email,
                "actor_role": actor_role,
                "action_type": action_type,
                "target_owner_id": target_owner_id or None,
                "details": details[:500],
            },
            prefer="return=minimal",
        )
    except Exception:
        pass


@router.post("/verify-totp")
async def super_admin_verify_totp(payload: dict = Body(...)):
    code = str(payload.get("code") or "").strip()
    totp = pyotp.TOTP(_deps["totp_secret"])
    if code and totp.verify(code, valid_window=2):
        token = _deps["make_session_token"]()
        resp = HTMLResponse(
            content=json.dumps({"authenticated": True, "role": "SUPER_ADMIN", "token": token}),
            media_type="application/json",
            status_code=200,
        )
        resp.set_cookie(
            key="cha_admin_session",
            value=token,
            httponly=True,
            secure=True,
            samesite="none",
            max_age=43200,
        )
        await _log_audit("super-admin", "LOGIN", "", "Super Admin 2FA TOTP Login Verified")
        return resp
    raise HTTPException(status_code=401, detail="Invalid or expired 6-digit Authenticator code.")


@router.get("/overview")
async def super_admin_overview(request: Request):
    _require_super_admin(request)
    sb = _deps["sb_request"]
    profiles = await sb("GET", "profiles", params={"select": "*"}) or []
    configs = await sb("GET", "pms_capital_config", params={"select": "*"}) or []
    positions = await sb("GET", "pms_positions", params={"select": "*", "status": "eq.OPEN"}) or []
    metadata_rows = await sb("GET", "client_internal_metadata", params={"select": "*"}) or []

    cfg_map = {str(c.get("owner_id")): c for c in configs}
    meta_map = {str(m.get("owner_id")): m for m in metadata_rows}

    unique_syms = list({str(p.get("symbol")).upper() for p in positions if p.get("symbol")})
    live_prices: Dict[str, float] = {}
    if unique_syms:
        async def _fetch_p(client: httpx.AsyncClient, s: str):
            try:
                r = await client.get(
                    f"https://query1.finance.yahoo.com/v8/finance/chart/{s}.NS?range=5d&interval=1d"
                )
                if r.status_code == 200:
                    closes = [
                        c for c in r.json()["chart"]["result"][0]["indicators"]["quote"][0]["close"]
                        if c is not None
                    ]
                    if closes:
                        live_prices[s] = float(closes[-1])
            except Exception:
                pass

        async with httpx.AsyncClient(timeout=6.0, headers={"User-Agent": "Mozilla/5.0"}, http2=False) as cli:
            await asyncio.gather(*[_fetch_p(cli, s) for s in unique_syms])

    total_aum = 0.0
    total_invested = 0.0
    total_current = 0.0
    client_rows = []
    breach_queue = []

    for prof in profiles:
        oid = str(prof.get("owner_id") or "")
        cfg = cfg_map.get(oid) or {"total_corpus_inr": 1000000.0, "max_stock_weight_pct": 10.0, "risk_per_trade_pct": 1.5}
        meta = meta_map.get(oid) or {}
        corpus = float(cfg.get("total_corpus_inr") or 1000000.0)
        max_wt = float(cfg.get("max_stock_weight_pct") or 10.0)

        c_pos = [p for p in positions if str(p.get("owner_id")) == oid]
        c_inv = 0.0
        c_cur = 0.0
        c_breaches = []

        for p in c_pos:
            sym = str(p.get("symbol") or "").upper()
            qty = int(p.get("quantity") or 0)
            buy = float(p.get("avg_buy_price") or 0.0)
            sl = float(p.get("stop_loss") or 0.0)
            cmp_v = live_prices.get(sym, buy)
            inv_v = qty * buy
            cur_v = qty * cmp_v
            wt = (cur_v / corpus * 100.0) if corpus > 0 else 0.0

            c_inv += inv_v
            c_cur += cur_v

            if sl > 0 and cmp_v <= sl:
                flag = f"SL_BREACHED: {sym} @ ₹{round(cmp_v, 1)} (SL ₹{sl})"
                c_breaches.append(flag)
                breach_queue.append({
                    "owner_id": oid,
                    "client": prof.get("full_name") or prof.get("email"),
                    "symbol": sym,
                    "flag": "SL_BREACHED",
                    "detail": flag,
                })
            elif wt > max_wt:
                flag = f"OVERWEIGHT: {sym} at {round(wt, 1)}% (Cap {max_wt}%)"
                c_breaches.append(flag)
                breach_queue.append({
                    "owner_id": oid,
                    "client": prof.get("full_name") or prof.get("email"),
                    "symbol": sym,
                    "flag": "OVERWEIGHT",
                    "detail": flag,
                })

        c_pnl = c_cur - c_inv
        c_pnl_pct = round((c_pnl / c_inv * 100.0), 2) if c_inv > 0 else 0.0
        health = "RED" if (c_breaches or c_pnl_pct < -5) else ("YELLOW" if c_pnl_pct < 2 else "GREEN")

        total_aum += corpus
        total_invested += c_inv
        total_current += c_cur

        client_rows.append({
            "profile_id": prof.get("id"),
            "owner_id": oid,
            "email": prof.get("email"),
            "full_name": prof.get("full_name") or prof.get("email"),
            "role": prof.get("role") or "CLIENT",
            "is_active": prof.get("is_active", True),
            "last_login_at": prof.get("last_login_at"),
            "trusted_devices_count": len(prof.get("trusted_devices") or []),
            "corpus": round(corpus, 2),
            "invested": round(c_inv, 2),
            "current": round(c_cur, 2),
            "cash": round(corpus - c_inv, 2),
            "pnl": round(c_pnl, 2),
            "pnl_pct": c_pnl_pct,
            "open_positions": len(c_pos),
            "health": health,
            "breaches": c_breaches,
            "kyc_status": meta.get("kyc_status", "PENDING"),
            "risk_appetite": meta.get("risk_appetite", "MODERATE"),
            "trading_frozen": bool(meta.get("trading_frozen", False)),
        })

    return {
        "aggregate": {
            "total_clients": len(client_rows),
            "total_aum": round(total_aum, 2),
            "total_invested": round(total_invested, 2),
            "total_current": round(total_current, 2),
            "total_cash": round(total_aum - total_invested, 2),
            "total_open_pnl": round(total_current - total_invested, 2),
            "breach_count": len(breach_queue),
        },
        "clients": client_rows,
        "breach_queue": breach_queue,
        "api_telemetry": _deps["api_burn_stats"],
    }


@router.get("/client/{owner_id}")
async def super_admin_client_detail(owner_id: str, request: Request, profile_id: Optional[str] = None):
    _require_super_admin(request)
    sb = _deps["sb_request"]
    summary = await _deps["get_pms_summary"](owner_id=owner_id)
    meta_rows = await sb("GET", "client_internal_metadata", params={"select": "*", "owner_id": f"eq.{owner_id}"}) or []

    prof_rows = []
    if profile_id:
        prof_rows = await sb(
            "GET",
            "profiles",
            params={"select": "id,email,full_name,role,is_active,trusted_devices,last_login_at,owner_id", "id": f"eq.{profile_id}"},
        ) or []
    if not prof_rows:
        prof_rows = await sb(
            "GET",
            "profiles",
            params={"select": "id,email,full_name,role,is_active,trusted_devices,last_login_at,owner_id", "owner_id": f"eq.{owner_id}"},
        ) or []

    holdings = summary.get("holdings") or summary.get("positions") or []
    return {
        "profile": prof_rows[0] if prof_rows else {},
        "internal_metadata": meta_rows[0] if meta_rows else {},
        "portfolio": summary,
        "holdings": holdings,
    }


@router.put("/client/{owner_id}/metadata")
async def super_admin_update_client_metadata(owner_id: str, request: Request, payload: dict = Body(...)):
    _require_super_admin(request)
    body = {
        "owner_id": owner_id,
        "management_fee_pct": float(payload.get("management_fee_pct", 2.0)),
        "performance_fee_pct": float(payload.get("performance_fee_pct", 0.0)),
        "high_watermark_enabled": bool(payload.get("high_watermark_enabled", True)),
        "billing_cycle": str(payload.get("billing_cycle", "QUARTERLY")),
        "max_sector_weight_pct": float(payload.get("max_sector_weight_pct", 25.0)),
        "allowed_market_cap": str(payload.get("allowed_market_cap", "ALL_CAP")),
        "risk_appetite": str(payload.get("risk_appetite", "MODERATE")),
        "investment_horizon": str(payload.get("investment_horizon", "1Y+")),
        "kyc_status": str(payload.get("kyc_status", "PENDING")),
        "tax_residency": str(payload.get("tax_residency", "RESIDENT")),
        "carried_forward_stcl": float(payload.get("carried_forward_stcl", 0.0)),
        "carried_forward_ltcl": float(payload.get("carried_forward_ltcl", 0.0)),
        "trading_frozen": bool(payload.get("trading_frozen", False)),
        "rm_internal_notes": str(payload.get("rm_internal_notes", "")),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    await _deps["sb_request"](
        "POST",
        "client_internal_metadata",
        params={"on_conflict": "owner_id"},
        json_body=body,
        prefer="resolution=merge-duplicates,return=minimal",
    )
    await _log_audit(
        "super-admin",
        "CLIENT_EDIT",
        owner_id,
        f"Updated internal metadata (KYC={body['kyc_status']}, Frozen={body['trading_frozen']})",
    )
    return {"ok": True, "internal_metadata": body}


@router.get("/model-portfolio")
async def super_admin_get_model_portfolio(request: Request):
    _require_super_admin(request)
    rows = await _deps["sb_request"](
        "GET", "model_portfolio_targets", params={"select": "*", "order": "target_weight_pct.desc"}
    ) or []
    return {"targets": rows}


@router.post("/model-portfolio")
async def super_admin_upsert_model_target(request: Request, payload: dict = Body(...)):
    _require_super_admin(request)
    sym = str(payload.get("symbol") or "").replace(".NS", "").strip().upper()
    if not sym:
        raise HTTPException(status_code=400, detail="Missing symbol")
    row = {
        "symbol": sym,
        "company_name": str(payload.get("company_name") or sym),
        "sector": str(payload.get("sector") or "OTHER").upper(),
        "target_weight_pct": float(payload.get("target_weight_pct") or 0.0),
        "rating": str(payload.get("rating") or "BUY").upper(),
        "buy_zone": str(payload.get("buy_zone") or ""),
        "hard_stop_loss": float(payload.get("hard_stop_loss") or 0.0),
        "target_1y": float(payload.get("target_1y") or 0.0),
        "forensic_badge": str(payload.get("forensic_badge") or "PASS"),
        "client_thesis": str(payload.get("client_thesis") or ""),
        "internal_notes": str(payload.get("internal_notes") or ""),
        "is_active": bool(payload.get("is_active", True)),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    await _deps["sb_request"](
        "POST",
        "model_portfolio_targets",
        params={"on_conflict": "symbol"},
        json_body=row,
        prefer="resolution=merge-duplicates,return=minimal",
    )
    await _log_audit("super-admin", "MODEL_UPDATE", "", f"Updated model target {sym} ({row['rating']}, {row['target_weight_pct']}%)")
    return {"ok": True, "target": row}


@router.get("/audit-logs")
async def super_admin_get_audit_logs(request: Request, limit: int = 50):
    _require_super_admin(request)
    rows = await _deps["sb_request"](
        "GET", "platform_audit_logs", params={"select": "*", "order": "created_at.desc", "limit": str(limit)}
    ) or []
    return {"logs": rows}


@router.post("/client/{profile_id}/suspend")
async def super_admin_toggle_client_active(profile_id: str, request: Request, payload: dict = Body(...)):
    _require_super_admin(request)
    is_active = bool(payload.get("is_active", True))
    await _deps["sb_request"](
        "PATCH", "profiles", params={"id": f"eq.{profile_id}"}, json_body={"is_active": is_active}, prefer="return=minimal"
    )
    await _log_audit("super-admin", "ACCESS_CHANGE", profile_id, f"Set is_active={is_active}")
    return {"ok": True, "profile_id": profile_id, "is_active": is_active}


@router.post("/client/{profile_id}/unbind-devices")
async def super_admin_unbind_devices(profile_id: str, request: Request):
    _require_super_admin(request)
    await _deps["sb_request"](
        "PATCH",
        "profiles",
        params={"id": f"eq.{profile_id}"},
        json_body={"trusted_devices": [], "trusted_device_id": None},
        prefer="return=minimal",
    )
    await _log_audit("super-admin", "DEVICE_UNBIND", profile_id, "Unbound all trusted devices (force logout)")
    return {"ok": True, "profile_id": profile_id}


@router.delete("/model-portfolio/{symbol}")
async def delete_model_portfolio_target(symbol: str, request: Request):
    _require_super_admin(request)
    clean_sym = symbol.replace(".NS", "").strip().upper()
    if not clean_sym:
        raise HTTPException(status_code=400, detail="Invalid symbol")
    await _deps["sb_request"](
        "DELETE",
        "model_portfolio_targets",
        params={"symbol": f"eq.{clean_sym}"},
        prefer="return=minimal",
    )
    await _log_audit("super-admin", "DELETE_TARGET", clean_sym, f"Removed {clean_sym} from Model Portfolio")
    return {"status": "deleted", "symbol": clean_sym}

@router.get("/search")
async def super_admin_universal_search(
    request: Request,
    q: str = "",
    symbol: str = "",
    days: int = 0,
    date_from: str = "",
    date_to: str = "",
    min_deployed_pct: float = 0.0,
):
    _require_super_admin(request)
    sb = _deps["sb_request"]

    profiles = await sb("GET", "profiles", params={"select": "*"}) or []
    configs = await sb("GET", "pms_capital_config", params={"select": "*"}) or []
    positions = await sb("GET", "pms_positions", params={"select": "*", "status": "eq.OPEN"}) or []
    trades = await sb("GET", "pms_trade_history", params={"select": "*", "order": "trade_date.desc", "limit": "1000"}) or []
    meta_rows = await sb("GET", "client_internal_metadata", params={"select": "*"}) or []

    cfg_map = {str(c.get("owner_id")): c for c in configs}
    meta_map = {str(m.get("owner_id")): m for m in meta_rows}

    q_clean = q.strip().lower()
    sym_clean = symbol.replace(".NS", "").strip().upper()

    # Resolve date window
    cutoff_from = ""
    cutoff_to = date_to.strip()[:10] if date_to.strip() else ""
    if days and days > 0:
        from datetime import timedelta
        cutoff_from = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%d")
    elif date_from.strip():
        cutoff_from = date_from.strip()[:10]

    use_date_filter = bool(cutoff_from or cutoff_to)

    results = []
    for prof in profiles:
        oid = str(prof.get("owner_id") or "")
        cfg = cfg_map.get(oid) or {"total_corpus_inr": 1000000.0}
        meta = meta_map.get(oid) or {}
        corpus = float(cfg.get("total_corpus_inr") or 1000000.0)

        c_pos = [p for p in positions if str(p.get("owner_id")) == oid]
        c_trades = [t for t in trades if str(t.get("owner_id")) == oid]

        invested = sum(int(p.get("quantity") or 0) * float(p.get("avg_buy_price") or 0.0) for p in c_pos)
        deployed_pct = round((invested / corpus * 100.0), 2) if corpus > 0 else 0.0

        # 1. Text match (name, email, PAN, phone, owner_id)
        if q_clean:
            searchable = " ".join([
                str(prof.get("full_name") or ""),
                str(prof.get("email") or ""),
                str(prof.get("pan_number") or prof.get("pan") or ""),
                str(meta.get("pan_number") or meta.get("pan") or ""),
                str(prof.get("phone") or ""),
                oid,
            ]).lower()
            if q_clean not in searchable:
                continue

        # 2. Stock holding filter
        held_symbols = sorted({str(p.get("symbol") or "").upper() for p in c_pos if p.get("symbol")})
        if sym_clean and sym_clean not in held_symbols:
            continue

        # 3. Trade date window filter
        matched_trades = []
        if use_date_filter:
            for t in c_trades:
                t_dt = str(t.get("trade_date") or t.get("executed_at") or "")[:10]
                if not t_dt:
                    continue
                if cutoff_from and t_dt < cutoff_from:
                    continue
                if cutoff_to and t_dt > cutoff_to:
                    continue
                if sym_clean and str(t.get("symbol") or "").upper() != sym_clean:
                    continue
                matched_trades.append({
                    "symbol": str(t.get("symbol") or "").upper(),
                    "action": t.get("action") or t.get("trade_type") or "TRADE",
                    "qty": t.get("qty_sold") or t.get("quantity") or 0,
                    "trade_date": t_dt,
                })
            if not matched_trades:
                continue

        # 4. Capital deployed % filter
        if min_deployed_pct > 0 and deployed_pct < min_deployed_pct:
            continue

        results.append({
            "profile_id": prof.get("id"),
            "owner_id": oid,
            "full_name": prof.get("full_name") or prof.get("email"),
            "email": prof.get("email"),
            "pan_number": prof.get("pan_number") or meta.get("pan_number") or "—",
            "corpus": round(corpus, 2),
            "invested": round(invested, 2),
            "deployed_pct": deployed_pct,
            "open_positions": len(c_pos),
            "held_symbols": held_symbols,
            "matched_trades_count": len(matched_trades),
            "recent_matched_trades": matched_trades[:5],
            "kyc_status": meta.get("kyc_status", "PENDING"),
            "risk_appetite": meta.get("risk_appetite", "MODERATE"),
        })

    return {"count": len(results), "results": results}
