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

# ============================================================================
# TIER-2 PROFILE & INVESTWELL-STYLE RM HIERARCHY ENDPOINTS
# ============================================================================

ALL_RM_PERMISSION_KEYS = [
    "clients_view",
    "clients_add_edit",
    "holdings_buy_sell",
    "clients_suspend_unbind",
    "statement_pdf",
    "alerts",
    "check_mf",
    "institutional",
    "smart_money",
    "screener",
]

# Maps granular RM permission -> parent firm's Super Admin feature_flags key
RM_TO_FIRM_FLAG_MAP: Dict[str, str] = {
    "clients_view": "clients",
    "clients_add_edit": "clients",
    "holdings_buy_sell": "clients",
    "clients_suspend_unbind": "clients",
    "statement_pdf": "pdf_export",
    "alerts": "alerts",
    "check_mf": "check_mf",
    "institutional": "institutional",
    "smart_money": "smart_money",
    "screener": "screener",
}


class DeskProfileUpdatePayload(BaseModel):
    desk_owner_id: str
    firm_phone: Optional[str] = None
    owner_email: Optional[str] = None
    owner_name: Optional[str] = None
    custom_disclaimer: Optional[str] = None


class CreateRmPayload(BaseModel):
    desk_owner_id: str
    full_name: str
    email: str
    phone_number: str = ""
    password: str
    rm_scope: str = "ASSIGNED_ONLY"  # ASSIGNED_ONLY | ALL_CLIENTS
    rm_permissions: Optional[Dict[str, bool]] = None


class UpdateRmPermissionsPayload(BaseModel):
    desk_owner_id: str
    rm_scope: Optional[str] = None
    rm_permissions: Dict[str, bool]


class ResetRmPasswordPayload(BaseModel):
    desk_owner_id: str
    new_password: str


class AssignClientRmPayload(BaseModel):
    desk_owner_id: str
    rm_id: Optional[str] = None


def _default_rm_perms_off() -> Dict[str, bool]:
    return {k: False for k in ALL_RM_PERMISSION_KEYS}


async def _get_firm_flags(desk_owner_id: str) -> Dict[str, bool]:
    sb = _require_sb()
    rows = await sb(
        "GET",
        "desk_branding",
        params={"desk_owner_id": f"eq.{desk_owner_id}", "select": "feature_flags,is_paused"},
    ) or []
    if not rows:
        return {}
    return rows[0].get("feature_flags") or {}


def _cap_rm_perms_by_firm(requested: Dict[str, bool], firm_flags: Dict[str, bool]) -> Dict[str, bool]:
    """Super Admin feature gate ALWAYS has top priority over Firm Owner's RM toggles."""
    capped = _default_rm_perms_off()
    for key in ALL_RM_PERMISSION_KEYS:
        parent_flag = RM_TO_FIRM_FLAG_MAP.get(key)
        firm_allows = firm_flags.get(parent_flag, True) if parent_flag else True
        capped[key] = bool(requested.get(key, False)) and bool(firm_allows)
    return capped


async def require_desk_permission(
    desk_owner_id: str,
    perm_key: str,
    actor_profile_id: Optional[str] = None,
):
    """
    Central backend gate:
    1. Always blocks if Firm is paused or Super Admin disabled the feature flag.
    2. If caller is an RM (actor_profile_id with role == 'RM'), also blocks if RM toggle is OFF.
    """
    parent_flag = RM_TO_FIRM_FLAG_MAP.get(perm_key, perm_key)
    await _require_flag(desk_owner_id, parent_flag)

    if not actor_profile_id:
        return
    sb = _require_sb()
    rows = await sb(
        "GET",
        "profiles",
        params={
            "id": f"eq.{actor_profile_id}",
            "select": "id,role,parent_firm_id,is_active,is_suspended,rm_permissions,rm_scope",
        },
    ) or []
    if not rows:
        raise HTTPException(status_code=401, detail="Actor profile not found.")
    prof = rows[0]
    if not prof.get("is_active", True) or prof.get("is_suspended", False):
        raise HTTPException(status_code=403, detail="Account is suspended or inactive.")
    if str(prof.get("role") or "").upper() == "RM":
        if str(prof.get("parent_firm_id") or "") != str(desk_owner_id):
            raise HTTPException(status_code=403, detail="RM does not belong to this firm.")
        perms = prof.get("rm_permissions") or {}
        if not perms.get(perm_key, False):
            raise HTTPException(status_code=403, detail=f"RM permission '{perm_key}' is disabled.")


# ---------- 1. TIER-2 PROFILE SECTION ----------

@router.get("/profile")
async def get_desk_profile(
    desk_owner_id: str = Query(...),
    email: str = Query(""),
):
    sb = _require_sb()
    branding_rows = await sb(
        "GET",
        "desk_branding",
        params={"desk_owner_id": f"eq.{desk_owner_id}", "select": "*"},
    ) or []
    branding = branding_rows[0] if branding_rows else {
        "desk_owner_id": desk_owner_id,
        "desk_name": "Partner Research Desk",
        "reg_type": "MFD",
        "reg_number": "",
        "plan_name": "PRO",
        "owner_name": "",
        "owner_email": email,
        "firm_phone": "",
        "tenure_label": "",
        "renewal_date": None,
        "onboarding_date": None,
        "feature_flags": {},
    }

    lookup_email = (email or branding.get("owner_email") or "").strip().lower()
    last_session = None
    if lookup_email:
        sessions = await sb(
            "GET",
            "auth_sessions",
            params={
                "select": "created_at,last_seen_at,ip_address,user_agent,device_id",
                "email": f"eq.{lookup_email}",
                "order": "created_at.desc",
                "limit": "1",
            },
        ) or []
        last_session = sessions[0] if sessions else None

    return {
        "profile": branding,
        "last_login_session": last_session,
        "read_only_fields": ["desk_name", "reg_type", "reg_number", "plan_name", "tenure_label", "renewal_date"],
    }


@router.patch("/profile")
async def update_desk_profile_contacts(payload: DeskProfileUpdatePayload):
    """
    Only contact fields are editable by the firm.
    License / ARN / SEBI Reg No. / Plan remain read-only (Super Admin approval only).
    """
    sb = _require_sb()
    update_body: Dict[str, Any] = {"updated_at": datetime.now(timezone.utc).isoformat()}
    if payload.firm_phone is not None:
        update_body["firm_phone"] = payload.firm_phone.strip()
    if payload.owner_email is not None:
        update_body["owner_email"] = payload.owner_email.strip().lower()
    if payload.owner_name is not None:
        update_body["owner_name"] = payload.owner_name.strip()
    if payload.custom_disclaimer is not None:
        update_body["custom_disclaimer"] = payload.custom_disclaimer.strip()

    rows = await sb(
        "PATCH",
        "desk_branding",
        params={"desk_owner_id": f"eq.{payload.desk_owner_id}"},
        json_body=update_body,
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Firm profile not found.")
    return {"status": "updated", "profile": rows[0]}


# ---------- 2. TIER-2 RM MANAGEMENT ----------

@router.get("/rms")
async def list_firm_rms(desk_owner_id: str = Query(...)):
    sb = _require_sb()
    firm_flags = await _get_firm_flags(desk_owner_id)

    rms = await sb(
        "GET",
        "profiles",
        params={
            "role": "eq.RM",
            "or": f"(parent_firm_id.eq.{desk_owner_id},desk_owner_id.eq.{desk_owner_id})",
            "select": "id,full_name,email,phone_number,role,parent_firm_id,desk_owner_id,is_active,is_suspended,rm_scope,rm_permissions,last_login_at,created_at",
            "order": "created_at.desc",
        },
    ) or []

    # Deduplicate by id in case both parent_firm_id and desk_owner_id match
    seen = set()
    unique_rms = []
    for r in rms:
        rid = r.get("id")
        if rid and rid not in seen:
            seen.add(rid)
            unique_rms.append(r)

    return {
        "rms": unique_rms,
        "firm_feature_flags": firm_flags,
        "permission_keys": ALL_RM_PERMISSION_KEYS,
    }

@router.post("/rms")
async def create_firm_rm(payload: CreateRmPayload):
    sb = _require_sb()
    email_clean = payload.email.strip().lower()
    if not email_clean or not payload.full_name.strip() or not payload.password:
        raise HTTPException(status_code=400, detail="Full Name, Email, and Password are required.")

    existing = await sb("GET", "profiles", params={"email": f"ilike.{email_clean}", "select": "id"}) or []
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    firm_flags = await _get_firm_flags(payload.desk_owner_id)
    # Default = ALL OFF unless explicitly enabled AND permitted by Super Admin
    safe_perms = _cap_rm_perms_by_firm(payload.rm_permissions or {}, firm_flags)
    scope = payload.rm_scope if payload.rm_scope in ("ASSIGNED_ONLY", "ALL_CLIENTS") else "ASSIGNED_ONLY"

    body = {
        "email": email_clean,
        "full_name": payload.full_name.strip(),
        "phone_number": payload.phone_number.strip(),
        "password_hash": payload.password,
        "role": "RM",
        "owner_id": payload.desk_owner_id,
        "desk_owner_id": payload.desk_owner_id,
        "parent_firm_id": payload.desk_owner_id,
        "rm_scope": scope,
        "rm_permissions": safe_perms,
        "is_active": True,
        "is_suspended": False,
        "totp_enabled": False,
    }
    rows = await sb("POST", "profiles", json_body=body, prefer="return=representation")
    if not rows:
        raise HTTPException(status_code=500, detail="Failed to create RM profile.")
    created = rows[0]
    created.pop("password_hash", None)
    return {"status": "created", "rm": created}


@router.patch("/rms/{rm_id}/permissions")
async def update_rm_permissions(rm_id: str, payload: UpdateRmPermissionsPayload):
    sb = _require_sb()
    firm_flags = await _get_firm_flags(payload.desk_owner_id)
    safe_perms = _cap_rm_perms_by_firm(payload.rm_permissions, firm_flags)

    update_body: Dict[str, Any] = {"rm_permissions": safe_perms}
    if payload.rm_scope in ("ASSIGNED_ONLY", "ALL_CLIENTS"):
        update_body["rm_scope"] = payload.rm_scope

    rows = await sb(
        "PATCH",
        "profiles",
        params={"id": f"eq.{rm_id}", "parent_firm_id": f"eq.{payload.desk_owner_id}", "role": "eq.RM"},
        json_body=update_body,
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="RM not found for this firm.")
    return {"status": "updated", "rm": rows[0]}


@router.patch("/rms/{rm_id}/status")
async def toggle_rm_status(
    rm_id: str,
    desk_owner_id: str = Query(...),
    is_suspended: bool = Query(...),
):
    sb = _require_sb()
    rows = await sb(
        "PATCH",
        "profiles",
        params={"id": f"eq.{rm_id}", "parent_firm_id": f"eq.{desk_owner_id}", "role": "eq.RM"},
        json_body={"is_suspended": is_suspended, "is_active": not is_suspended},
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="RM not found for this firm.")
    # Immediately revoke active sessions if suspended
    if is_suspended:
        await sb(
            "PATCH",
            "auth_sessions",
            params={"profile_id": f"eq.{rm_id}", "is_revoked": "eq.false"},
            json_body={"is_revoked": True},
            prefer="return=minimal",
        )
    return {"status": "updated", "rm": rows[0]}


@router.post("/rms/{rm_id}/force-logout")
async def force_logout_rm(rm_id: str, desk_owner_id: str = Query(...)):
    sb = _require_sb()
    check = await sb(
        "GET",
        "profiles",
        params={"id": f"eq.{rm_id}", "parent_firm_id": f"eq.{desk_owner_id}", "role": "eq.RM", "select": "id"},
    ) or []
    if not check:
        raise HTTPException(status_code=404, detail="RM not found for this firm.")
    await sb(
        "PATCH",
        "auth_sessions",
        params={"profile_id": f"eq.{rm_id}", "is_revoked": "eq.false"},
        json_body={"is_revoked": True},
        prefer="return=minimal",
    )
    await sb(
        "PATCH",
        "profiles",
        params={"id": f"eq.{rm_id}"},
        json_body={"trusted_device_id": None},
        prefer="return=minimal",
    )
    return {"status": "logged_out", "rm_id": rm_id}


@router.post("/rms/{rm_id}/reset-password")
async def reset_rm_password(rm_id: str, payload: ResetRmPasswordPayload):
    sb = _require_sb()
    if len(payload.new_password.strip()) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters.")
    rows = await sb(
        "PATCH",
        "profiles",
        params={"id": f"eq.{rm_id}", "parent_firm_id": f"eq.{payload.desk_owner_id}", "role": "eq.RM"},
        json_body={"password_hash": payload.new_password.strip()},
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="RM not found for this firm.")
    # Force logout after password reset
    await sb(
        "PATCH",
        "auth_sessions",
        params={"profile_id": f"eq.{rm_id}", "is_revoked": "eq.false"},
        json_body={"is_revoked": True},
        prefer="return=minimal",
    )
    return {"status": "password_reset", "rm_id": rm_id}


@router.patch("/clients/{client_id}/assign-rm")
async def assign_client_to_rm(client_id: str, payload: AssignClientRmPayload):
    sb = _require_sb()
    rows = await sb(
        "PATCH",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{payload.desk_owner_id}"},
        json_body={"assigned_rm_id": payload.rm_id or None},
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Client not found for this firm.")
    return {"status": "assigned", "client": rows[0]}
