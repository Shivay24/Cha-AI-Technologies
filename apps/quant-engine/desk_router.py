from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from typing import Optional

router = APIRouter(prefix="/desk", tags=["Tier 2 Partner Desk"])

_sb_request = None


def init_desk_deps(sb_request_fn):
    global _sb_request
    _sb_request = sb_request_fn


class DeskBrandingPayload(BaseModel):
    desk_owner_id: str
    desk_name: str
    reg_type: str = "MFD"
    reg_number: str = ""
    logo_url: str = ""
    primary_color: str = "#5B21B6"
    custom_disclaimer: str = ""


class DeskClientPayload(BaseModel):
    desk_owner_id: str
    full_name: str
    email: str
    aum_lakhs: float = 0.0
    risk_tag: str = "Moderate"


@router.get("/branding")
async def get_desk_branding(desk_owner_id: str = Query(...)):
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk router DB dependency not initialized")
    rows = await _sb_request(
        "GET",
        "desk_branding",
        params={"desk_owner_id": f"eq.{desk_owner_id}", "select": "*"},
    )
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
        }
    }


@router.post("/branding")
async def upsert_desk_branding(payload: DeskBrandingPayload):
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk router DB dependency not initialized")
    rows = await _sb_request(
        "POST",
        "desk_branding",
        json_body=payload.model_dump(),
        params={"on_conflict": "desk_owner_id"},
        prefer="resolution=merge-duplicates,return=representation",
    )
    return {"status": "saved", "branding": rows[0] if rows else payload.model_dump()}


@router.get("/clients")
async def list_desk_clients(desk_owner_id: str = Query(...)):
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk router DB dependency not initialized")
    rows = await _sb_request(
        "GET",
        "desk_clients",
        params={
            "desk_owner_id": f"eq.{desk_owner_id}",
            "order": "created_at.desc",
            "select": "*",
        },
    )
    return {"clients": rows or []}


@router.post("/clients")
async def add_desk_client(payload: DeskClientPayload):
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk router DB dependency not initialized")
    existing = await _sb_request(
        "GET",
        "desk_clients",
        params={"desk_owner_id": f"eq.{payload.desk_owner_id}", "select": "id"},
    )
    next_code = f"C-{101 + len(existing or [])}"
    body = {
        "desk_owner_id": payload.desk_owner_id,
        "client_code": next_code,
        "full_name": payload.full_name.strip(),
        "email": payload.email.strip().lower(),
        "aum_lakhs": payload.aum_lakhs,
        "risk_tag": payload.risk_tag,
    }
    rows = await _sb_request(
        "POST",
        "desk_clients",
        json_body=body,
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=500, detail="Failed to create desk client")
    return {"status": "created", "client": rows[0]}

@router.patch("/clients/{client_id}/status")
async def toggle_desk_client_status(
    client_id: str,
    desk_owner_id: str = Query(...),
    is_active: bool = Query(...),
):
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk DB not initialized")
    rows = await _sb_request(
        "PATCH",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}"},
        json_body={"is_active": is_active},
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    return {"status": "updated", "client": rows[0]}


@router.post("/clients/{client_id}/unbind-device")
async def unbind_desk_client_device(
    client_id: str,
    desk_owner_id: str = Query(...),
):
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk DB not initialized")
    rows = await _sb_request(
        "PATCH",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}"},
        json_body={"trusted_device_id": None},
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    return {"status": "unbound", "client": rows[0]}
class DeskHoldingPayload(BaseModel):
    symbol: str
    quantity: int
    avg_buy_price: float
    stop_loss: float = 0.0
    target_price: float = 0.0


@router.get("/clients/{client_id}/holdings")
async def get_desk_client_holdings(client_id: str, desk_owner_id: str = Query(...)):
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk DB not initialized")
    # Verify client belongs to this firm
    owner_check = await _sb_request(
        "GET",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}", "select": "id"},
    )
    if not owner_check:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    rows = await _sb_request(
        "GET",
        "pms_positions",
        params={"owner_id": f"eq.{client_id}", "status": "eq.OPEN", "order": "opened_at.desc", "select": "*"},
    )
    return {"holdings": rows or []}


@router.post("/clients/{client_id}/holdings")
async def add_desk_client_holding(
    client_id: str,
    payload: DeskHoldingPayload,
    desk_owner_id: str = Query(...),
):
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk DB not initialized")
    owner_check = await _sb_request(
        "GET",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}", "select": "id"},
    )
    if not owner_check:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    body = {
        "owner_id": client_id,
        "symbol": payload.symbol.replace(".NS", "").strip().upper(),
        "quantity": payload.quantity,
        "avg_buy_price": payload.avg_buy_price,
        "stop_loss": payload.stop_loss,
        "target_price": payload.target_price,
        "status": "OPEN",
    }
    rows = await _sb_request("POST", "pms_positions", json_body=body, prefer="return=representation")
    return {"status": "added", "holding": rows[0] if rows else body}


@router.patch("/clients/{client_id}/holdings/{holding_id}")
async def update_desk_client_holding(
    client_id: str,
    holding_id: str,
    payload: DeskHoldingPayload,
    desk_owner_id: str = Query(...),
):
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk DB not initialized")
    owner_check = await _sb_request(
        "GET",
        "desk_clients",
        params={"id": f"eq.{client_id}", "desk_owner_id": f"eq.{desk_owner_id}", "select": "id"},
    )
    if not owner_check:
        raise HTTPException(status_code=404, detail="Client not found for this firm")
    rows = await _sb_request(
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

class DeskFeatureFlagsPayload(BaseModel):
    plan_name: Optional[str] = None
    feature_flags: Optional[dict] = None


@router.get("/admin/firms")
async def list_all_tier2_firms(q: str = Query("")):
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk DB not initialized")
    rows = await _sb_request("GET", "desk_branding", params={"select": "*", "order": "updated_at.desc"}) or []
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
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Desk DB not initialized")
    body = {}
    if payload.plan_name is not None:
        body["plan_name"] = payload.plan_name
    if payload.feature_flags is not None:
        body["feature_flags"] = payload.feature_flags
    if not body:
        return {"status": "no_changes"}
    rows = await _sb_request(
        "PATCH",
        "desk_branding",
        params={"desk_owner_id": f"eq.{desk_owner_id}"},
        json_body=body,
        prefer="return=representation",
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Firm not found")
    return {"status": "updated", "firm": rows[0]}
