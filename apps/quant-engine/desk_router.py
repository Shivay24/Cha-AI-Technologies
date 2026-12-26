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
