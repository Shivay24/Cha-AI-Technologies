from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from typing import Optional, Dict, Any, List

router = APIRouter(prefix="/desk", tags=["Tier 2 Partner Desk"])

_sb_request = None


def init_desk_deps(sb_request_fn):
    global _sb_request
    _sb_request = sb_request_fn


def _require_sb():
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk router DB dependency not initialized")
    return _sb_request


async def _require_flag(desk_owner_id: str, flag_key: str):
    sb = _require_sb()
    rows = await sb(
        "GET",
        "desk_branding",
        params={"desk_owner_id": f"eq.{desk_owner_id}", "select": "feature_flags,is_paused"},
    ) or []
    if not rows:
        return
    if rows[0].get("is_paused"):
        raise HTTPException(status_code=403, detail="Firm ID is paused by Super Admin.")
    flags = rows[0].get("feature_flags") or {}
    if flag_key in flags and flags[flag_key] is False:
        raise HTTPException(status_code=403, detail=f"Feature '{flag_key}' is disabled for this firm.")


class DeskBrandingPayload(BaseModel):
    desk_owner_id: str
    desk_name: str
    reg_type: str = "MFD"
    reg_number: str = ""
    logo_url: str = ""
    primary_color: str = "#5B21B6"
    custom_disclaimer: str = ""
    firm_phone: str = ""


class DeskClientPayload(BaseModel):
    desk_owner_id: str
    full_name: str
    email: str
    aum_lakhs: float = 0.0
    risk_tag: str = "Moderate"


class DeskRiskOverridePayload(BaseModel):
    risk_tag: str  # Conservative | Moderate | Growth | Aggressive


class DeskHoldingPayload(BaseModel):
    symbol: str
    quantity: int
    avg_buy_price: float
    stop_loss: float = 0.0
    target_price: float = 0.0
    trade_date: Optional[str] = None


class DeskFeatureFlagsPayload(BaseModel):
    plan_name: Optional[str] = None
    feature_flags: Optional[dict] = None
    is_paused: Optional[bool] = None


@router.get("/branding")
async def get_desk_branding(desk_owner_id: str = Query(...)):
    sb = _require_sb()
    rows = await sb("GET", "desk_branding", params={"desk_owner_id": f"eq.{desk_owner_id}", "select": "*"})
    if rows:
        return {"branding": rows[0]}
    return {
        "branding": {
            "desk_owner_id": desk_owner_id,
            "desk_name": "Partner Research Desk",
            "reg_type": "MFD",
            "reg_number": "",
            "logo_url": "",
            "primary_color": "#5B21B6",
            "custom_disclaimer": "",
            "feature_flags": {
                "clients": True,
                "alerts": True,
                "institutional": True,
                "smart_money": True,
                "screener": True,
                "pdf_export": True,
                "check_mf": True,
            },
        }
    }


@router.post("/branding")
async def upsert_desk_branding(payload: DeskBrandingPayload):
    sb = _require_sb()
    rows = await sb(
        "POST",
        "desk_branding",
        json_body=payload.model_dump(),
        params={"on_conflict": "desk_owner_id"},
        prefer="resolution=merge-duplicates,return=representation",
    )
    return {"status": "saved", "branding": rows[0] if rows else payload.model_dump()}


@router.get("/clients")
async def list_desk_clients(desk_owner_id: str = Query(...)):
    await _require_flag(desk_owner_id, "clients")
    sb = _require_sb()
    rows = await sb(
        "GET",
        "desk_clients",
        params={"desk_owner_id": f"eq.{desk_owner_id}", "order": "created_at.desc", "select": "*"},
    )
    return {"clients": rows or []}


@router.post("/clients")
async def add_desk_client(payload: DeskClientPayload):
    await _require_flag(payload.desk_owner_id, "clients")
    sb = _require_sb()
    existing = await sb("GET", "desk_clients", params={"desk_owner_id": f"eq.{payload.desk_owner_id}", "select": "id"})
    next_code = f"C-{101 + len(existing or [])}"
    body = {
        "desk_owner_id": payload.desk_owner_id,
        "client_code": next_code,
        "full_name": payload.full_name.strip(),
        "email": payload.email.strip().lower(),
        "aum_lakhs": payload.aum_lakhs,
        "risk_tag": payload.risk_tag,
    }
    rows = await sb("POST", "desk_clients", json_body=body, prefer="return=representation")
    if not rows:
        raise HTTPException(status_code=500, detail="Failed to create desk client")
    return {"status": "created", "client": rows[0]}


@router.patch("/clients/{client_id}/status")
async def toggle_desk_client_status(
    client_id: str,
    desk_owner_id: str = Query(...),
    is_active: bool = Query(...),
):
    await _require_flag(desk_owner_id, "clients")
    sb = _require_sb()
    rows = await sb(
        "PATCH",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}"},
        json_body={"is_active": is_active},
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    return {"status": "updated", "client": rows[0]}


@router.patch("/clients/{client_id}/risk-profile")
async def update_desk_client_risk_profile(
    client_id: str,
    payload: DeskRiskOverridePayload,
    desk_owner_id: str = Query(...),
):
    await _require_flag(desk_owner_id, "clients")
    sb = _require_sb()
    rows = await sb(
        "PATCH",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}"},
        json_body={"risk_tag": payload.risk_tag.strip()},
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    return {"status": "updated", "client": rows[0]}


@router.delete("/clients/{client_id}")
async def remove_desk_client_account(client_id: str, desk_owner_id: str = Query(...)):
    await _require_flag(desk_owner_id, "clients")
    sb = _require_sb()
    owner_check = await sb(
        "GET",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}", "select": "id"},
    )
    if not owner_check:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    await sb("DELETE", "desk_clients", params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}"}, prefer="return=minimal")
    return {"status": "removed", "client_id": client_id}


@router.post("/clients/{client_id}/unbind-device")
async def unbind_desk_client_device(client_id: str, desk_owner_id: str = Query(...)):
    await _require_flag(desk_owner_id, "clients")
    sb = _require_sb()
    rows = await sb(
        "PATCH",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}"},
        json_body={"trusted_device_id": None},
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    return {"status": "unbound", "client": rows[0]}


@router.get("/clients/{client_id}/holdings")
async def get_desk_client_holdings(client_id: str, desk_owner_id: str = Query(...)):
    await _require_flag(desk_owner_id, "clients")
    sb = _require_sb()
    owner_check = await sb(
        "GET",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}", "select": "id"},
    )
    if not owner_check:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    rows = await sb(
        "GET",
        "pms_positions",
        params={"owner_id": f"eq.{client_id}", "status": "eq.OPEN", "order": "opened_at.desc", "select": "*"},
    ) or []

    now_utc = datetime.now(timezone.utc)
    enriched: List[Dict[str, Any]] = []
    for p in rows:
        qty = int(p.get("quantity") or 0)
        buy = float(p.get("avg_buy_price") or 0.0)
        cmp_val = float(p.get("cmp") or buy)
        invested = round(qty * buy, 2)
        current = round(qty * cmp_val, 2)
        pnl = round(current - invested, 2)
        pnl_pct = round(((cmp_val - buy) / buy * 100.0), 2) if buy > 0 else 0.0

        opened_raw = str(p.get("opened_at") or "").replace("Z", "+00:00")
        days_held = 1
        if opened_raw:
            try:
                opened_dt = datetime.fromisoformat(opened_raw)
                days_held = max(1, (now_utc - opened_dt).days)
            except Exception:
                pass
        years = max(days_held / 365.0, 1.0 / 365.0)
        cagr_pct = 0.0
        if buy > 0 and cmp_val > 0:
            try:
                cagr_pct = round(((cmp_val / buy) ** (1.0 / years) - 1.0) * 100.0, 2)
                cagr_pct = max(-99.0, min(cagr_pct, 500.0))
            except Exception:
                cagr_pct = pnl_pct

        enriched.append({
            **p,
            "cmp": cmp_val,
            "invested_value": invested,
            "current_value": current,
            "pnl": pnl,
            "pnl_pct": pnl_pct,
            "days_held": days_held,
            "cagr_pct": cagr_pct,
        })
    return {"holdings": enriched}


@router.get("/clients/{client_id}/transactions")
async def get_desk_client_transactions(client_id: str, desk_owner_id: str = Query(...)):
    await _require_flag(desk_owner_id, "clients")
    sb = _require_sb()
    owner_check = await sb(
        "GET",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}", "select": "id"},
    )
    if not owner_check:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    rows = await sb(
        "GET",
        "pms_trade_history",
        params={"owner_id": f"eq.{client_id}", "order": "trade_date.desc,executed_at.desc", "limit": "200", "select": "*"},
    )
    return {"transactions": rows or []}


@router.get("/fund-summary")
async def get_firm_fund_summary(desk_owner_id: str = Query(...), q: str = Query("")):
    await _require_flag(desk_owner_id, "clients")
    sb = _require_sb()
    term = q.strip().upper()
    clients = await sb(
        "GET",
        "desk_clients",
        params={"desk_owner_id": f"eq.{desk_owner_id}", "select": "id,full_name,email"},
    ) or []
    if not clients or not term:
        return {"query": term, "matches": []}

    client_map = {str(c["id"]): c for c in clients}
    client_ids = ",".join(client_map.keys())
    positions = await sb(
        "GET",
        "pms_positions",
        params={
            "owner_id": f"in.({client_ids})",
            "status": "eq.OPEN",
            "symbol": f"ilike.*{term}*",
            "select": "*",
        },
    ) or []

    matches: List[Dict[str, Any]] = []
    for p in positions:
        cid = str(p.get("owner_id") or "")
        c = client_map.get(cid, {})
        qty = int(p.get("quantity") or 0)
        buy = float(p.get("avg_buy_price") or 0.0)
        cmp_val = float(p.get("cmp") or buy)
        holding_amt = round(qty * cmp_val, 2)
        net_pnl = round((cmp_val - buy) * qty + float(p.get("realized_pnl") or 0.0), 2)
        matches.append({
            "client_id": cid,
            "client_name": c.get("full_name") or "Client",
            "client_email": c.get("email") or "",
            "symbol": p.get("symbol"),
            "quantity": qty,
            "buy_price": buy,
            "current_price": cmp_val,
            "holding_amount": holding_amt,
            "net_pnl": net_pnl,
        })
    return {"query": term, "matches": matches}


@router.get("/smart-money/funds")
async def list_tracked_mutual_funds(category: str = Query("ALL")):
    """
    Safe Mutual Fund Directory endpoint — handles schema differences cleanly
    so FastAPI never throws an unhandled 500 (which Chrome reports as CORS).
    """
    sb = _require_sb()
    cat = category.strip().upper()
    try:
        funds = await sb("GET", "mf_funds", params={"select": "*"}) or []
    except Exception as e:
        return {"category": cat, "funds": [], "error": f"mf_funds read failed: {e}"}

    snapshots = []
    try:
        snapshots = await sb("GET", "mf_holdings_snapshot", params={"select": "*"}) or []
    except Exception:
        snapshots = []

    # Count stocks per fund regardless of FK column name
    count_map: Dict[str, int] = {}
    for s in snapshots:
        fid = str(s.get("fund_id") or s.get("mf_fund_id") or s.get("scheme_code") or s.get("fund_name") or "").strip()
        if fid:
            count_map[fid] = count_map.get(fid, 0) + 1

    result = []
    for f in funds:
        f_cat = str(f.get("category") or f.get("cap_category") or f.get("fund_category") or "").strip().upper()
        if cat and cat != "ALL" and cat not in f_cat:
            continue
        fid = str(f.get("id") or f.get("scheme_code") or f.get("fund_name") or "").strip()
        fname = f.get("fund_name") or f.get("scheme_name") or f.get("name") or fid or "Mutual Fund"
        result.append({
            **f,
            "fund_name": fname,
            "category": f_cat or "MF",
            "style": f.get("style") or f.get("strategy") or "Blended",
            "stock_count": count_map.get(fid, count_map.get(str(fname).strip(), 0)),
        })

    result.sort(key=lambda x: str(x.get("fund_name") or "").lower())
    return {"category": cat, "funds": result}

@router.post("/clients/{client_id}/holdings")
async def add_desk_client_holding(client_id: str, payload: DeskHoldingPayload, desk_owner_id: str = Query(...)):
    await _require_flag(desk_owner_id, "clients")
    sb = _require_sb()
    owner_check = await sb(
        "GET",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}", "select": "id"},
    )
    if not owner_check:
        raise HTTPException(status_code=404, detail="Client not found for this firm")

    sym = payload.symbol.replace(".NS", "").strip().upper()
    t_date = (payload.trade_date or datetime.now(timezone.utc).strftime("%Y-%m-%d")).strip()

    body = {
        "owner_id": client_id,
        "symbol": sym,
        "quantity": payload.quantity,
        "avg_buy_price": payload.avg_buy_price,
        "stop_loss": payload.stop_loss,
        "target_price": payload.target_price,
        "opened_at": f"{t_date}T09:15:00+05:30",
        "status": "OPEN",
    }
    rows = await sb("POST", "pms_positions", json_body=body, prefer="return=representation")
    created = rows[0] if rows else body

    # Log immediately into pms_trade_history so Transaction View is never empty
    try:
        await sb(
            "POST",
            "pms_trade_history",
            json_body={
                "owner_id": client_id,
                "position_id": created.get("id"),
                "symbol": sym,
                "action": "INITIAL_BUY",
                "trade_type": "INITIAL_BUY",
                "qty_sold": payload.quantity,
                "avg_buy_price": payload.avg_buy_price,
                "sell_price": payload.avg_buy_price,
                "realized_pnl": 0.0,
                "trade_date": t_date,
                "note": f"Desk Buy: {payload.quantity} shares @ ₹{payload.avg_buy_price}",
            },
            prefer="return=minimal",
        )
    except Exception:
        pass

    return {"status": "added", "holding": created}


@router.patch("/clients/{client_id}/holdings/{holding_id}")
async def update_desk_client_holding(
    client_id: str,
    holding_id: str,
    payload: DeskHoldingPayload,
    desk_owner_id: str = Query(...),
):
    await _require_flag(desk_owner_id, "clients")
    sb = _require_sb()
    owner_check = await sb(
        "GET",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}", "select": "id"},
    )
    if not owner_check:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    rows = await sb(
        "PATCH",
        "pms_positions",
        params={"id": f"eq.{holding_id}", "owner_id": f"eq.{client_id}"},
        json_body={
            "symbol": payload.symbol.replace(".NS", "").strip().upper(),
            "quantity": payload.quantity,
            "avg_buy_price": payload.avg_buy_price,
            "stop_loss": payload.stop_loss,
            "target_price": payload.target_price,
        },
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Holding not found")
    return {"status": "updated", "holding": rows[0]}


@router.get("/admin/firms")
async def list_all_tier2_firms(q: str = Query("")):
    sb = _require_sb()
    rows = await sb("GET", "desk_branding", params={"select": "*", "order": "updated_at.desc"}) or []
    search = q.strip().lower()
    if search:
        rows = [
            r for r in rows
            if search in str(r.get("desk_name") or "").lower()
            or search in str(r.get("reg_number") or "").lower()
            or search in str(r.get("owner_email") or "").lower()
            or search in str(r.get("plan_name") or "").lower()
        ]
    return {"firms": rows}


@router.patch("/admin/firms/{desk_owner_id}/flags")
async def update_firm_plan_and_flags(desk_owner_id: str, payload: DeskFeatureFlagsPayload):
    sb = _require_sb()
    body = {}
    if payload.plan_name is not None:
        body["plan_name"] = payload.plan_name
    if payload.feature_flags is not None:
        body["feature_flags"] = payload.feature_flags
    if payload.is_paused is not None:
        body["is_paused"] = payload.is_paused
    if not body:
        return {"status": "no_changes"}
    rows = await sb(
        "PATCH",
        "desk_branding",
        params={"desk_owner_id": f"eq.{desk_owner_id}"},
        json_body=body,
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Firm not found")
    return {"status": "updated", "firm": rows[0]}
