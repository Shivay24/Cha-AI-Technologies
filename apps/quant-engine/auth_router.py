import hashlib
import hmac
import secrets
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any, Callable, Awaitable

import pyotp
from fastapi import APIRouter, HTTPException, Request, Header
from pydantic import BaseModel

from config import get_settings
from otp_service import issue_otp, verify_otp, _hash_otp

settings = get_settings()
router = APIRouter(prefix="/auth/v2", tags=["Auth v2"])

_sb_request: Optional[Callable[..., Awaitable[Any]]] = None

DESK_ROLES = {"DESK", "PARTNER", "MFD", "RIA", "RA", "PMS", "RM"}

def init_auth_deps(sb_request_fn: Callable[..., Awaitable[Any]]):
    global _sb_request
    _sb_request = sb_request_fn


def _require_sb():
    if _sb_request is None:
        raise HTTPException(status_code=500, detail="Auth DB adapter not initialized")
    return _sb_request


def _new_session_token() -> str:
    return secrets.token_urlsafe(32)


def _client_ip(request: Request) -> str:
    return request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (
        request.client.host if request.client else "unknown"
    )


async def _create_server_session(
    request: Request,
    prof: Dict[str, Any],
    device_id: str = "",
    is_demo: bool = False,
) -> Dict[str, Any]:
    sb = _require_sb()
    role = str(prof.get("role") or "CLIENT").upper()
    email_clean = str(prof.get("email") or "").strip().lower()
    ip_clean = (_client_ip(request) or "").strip()
    now_iso = datetime.now(timezone.utc).isoformat()
    ttl_hours = settings.DESK_SESSION_TTL_HOURS if role in DESK_ROLES else settings.SESSION_TTL_HOURS
    if is_demo:
        ttl_hours = 1
    expires_at = (datetime.now(timezone.utc) + timedelta(hours=ttl_hours)).isoformat()
    token = _new_session_token()
    ua_clean = (request.headers.get("user-agent") or "")[:200]
    owner_id = prof.get("owner_id") or settings.OWNER_UUID
    desk_owner_id = prof.get("desk_owner_id")

    if email_clean and ip_clean:
        existing = await sb(
            "GET",
            "auth_sessions",
            params={
                "select": "id",
                "email": f"ilike.{email_clean}",
                "role": f"eq.{role}",
                "ip_address": f"eq.{ip_clean}",
                "is_revoked": "eq.false",
                "order": "last_seen_at.desc",
                "limit": "1",
            },
        ) or []
        if existing:
            await sb(
                "PATCH",
                "auth_sessions",
                params={"id": f"eq.{existing[0]['id']}"},
                json_body={
                    "session_token": token,
                    "profile_id": prof.get("id"),
                    "owner_id": owner_id,
                    "desk_owner_id": desk_owner_id,
                    "device_id": device_id,
                    "user_agent": ua_clean,
                    "is_demo": is_demo,
                    "last_seen_at": now_iso,
                    "expires_at": expires_at,
                },
                prefer="return=minimal",
            )
            return {"session_token": token, "expires_at": expires_at}

    await sb(
        "POST",
        "auth_sessions",
        json_body={
            "session_token": token,
            "profile_id": prof.get("id"),
            "email": email_clean,
            "role": role,
            "owner_id": owner_id,
            "desk_owner_id": desk_owner_id,
            "device_id": device_id,
            "ip_address": ip_clean,
            "user_agent": ua_clean,
            "is_demo": is_demo,
            "is_revoked": False,
            "last_seen_at": now_iso,
            "expires_at": expires_at,
        },
        prefer="return=minimal",
    )
    return {"session_token": token, "expires_at": expires_at}

# ---------- Request Models ----------

class StrictLoginReq(BaseModel):
    email: str
    password: str
    device_id: str = ""
    totp_code: str = ""


class VerifySessionReq(BaseModel):
    session_token: str


class TotpPairReq(BaseModel):
    email: str
    password: str


class TotpConfirmReq(BaseModel):
    email: str
    totp_code: str


class DemoRequestBody(BaseModel):
    prospect_name: str
    prospect_email: str
    prospect_phone: str = ""
    firm_name: str = ""


class DemoApproveBody(BaseModel):
    request_id: str
    approved_by: str = "super-admin"


class DemoLoginBody(BaseModel):
    prospect_email: str
    otp_code: str


class OtpActionReq(BaseModel):
    target: str
    purpose: str
    otp_code: str = ""


# ---------- Strict Login (No Silent Bypass) ----------

@router.post("/login")
async def strict_login(req: StrictLoginReq, request: Request):
    sb = _require_sb()
    email_clean = req.email.strip().lower()
    if not email_clean or not req.password:
        raise HTTPException(status_code=400, detail="Email and password are required.")

    rows = await sb("GET", "profiles", params={"select": "*", "email": f"ilike.{email_clean}"}) or []
    if not rows:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    prof = rows[0]
    if not prof.get("is_active", True) or prof.get("is_suspended", False):
        raise HTTPException(status_code=403, detail="Account suspended or deactivated.")

    if not hmac.compare_digest(str(prof.get("password_hash") or ""), req.password):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    role = str(prof.get("role") or "GUEST").upper()
    is_desk = role in DESK_ROLES

    effective_desk_owner_id = (
        prof.get("parent_firm_id") or prof.get("desk_owner_id")
        if role == "RM"
        else (prof.get("desk_owner_id") or prof.get("parent_firm_id"))
    )

    # Mandatory Desk ID check strictly for CLIENT accounts
    if role == "CLIENT":
        if not effective_desk_owner_id:
            raise HTTPException(
                status_code=403,
                detail="Client login blocked: no Desk ID (desk_owner_id) is linked to this account.",
            )

        firm_rows = await sb(
            "GET",
            "desk_branding",
            params={
                "desk_owner_id": f"eq.{effective_desk_owner_id}",
                "select": "desk_owner_id,is_paused",
                "limit": "1",
            },
        ) or []
        if not firm_rows or bool(firm_rows[0].get("is_paused")):
            raise HTTPException(
                status_code=403,
                detail="Client login blocked: linked PMS/MFD firm is inactive or suspended.",
            )

        client_rows = await sb(
            "GET",
            "desk_clients",
            params={
                "desk_owner_id": f"eq.{effective_desk_owner_id}",
                "email": f"ilike.{email_clean}",
                "select": "id,is_active",
                "limit": "1",
            },
        ) or []
        if client_rows and client_rows[0].get("is_active") is False:
            raise HTTPException(
                status_code=403,
                detail="Client login blocked: account suspended by the firm.",
            )

    # Tier-2 Desk & RM: STRICT Password + TOTP (No biometric allowed)
    # Only enforce TOTP if totp_enabled is explicitly True AND a secret exists
    if is_desk and bool(prof.get("totp_enabled")) and str(prof.get("totp_secret") or "").strip():
        totp_secret = str(prof.get("totp_secret") or "").strip()
        if not req.totp_code:
            return {
                "authenticated": False,
                "requires_totp": True,
                "email": prof["email"],
                "message": "Enter the 6-digit TOTP code from your Cha-AI Companion app.",
            }
        if not pyotp.TOTP(totp_secret).verify(req.totp_code.strip(), valid_window=1):
            raise HTTPException(status_code=401, detail="Invalid or expired 6-digit TOTP code.")

    effective_desk_owner_id = (
        prof.get("parent_firm_id") or prof.get("desk_owner_id")
        if role == "RM"
        else (prof.get("desk_owner_id") or prof.get("owner_id") or settings.OWNER_UUID)
    )

    try:
        sess = await _create_server_session(request, prof, device_id=req.device_id.strip(), is_demo=False)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Session creation failed: {e}")

    try:
        await sb(
            "PATCH",
            "profiles",
            params={"id": f"eq.{prof['id']}"},
            json_body={"last_login_at": datetime.now(timezone.utc).isoformat()},
            prefer="return=minimal",
        )
    except Exception:
        pass

    last_session = None
    try:
        prev_sessions = await sb(
            "GET",
            "auth_sessions",
            params={
                "select": "created_at,ip_address,user_agent,device_id",
                "email": f"eq.{email_clean}",
                "order": "created_at.desc",
                "limit": "1",
            },
        ) or []
        last_session = prev_sessions[0] if prev_sessions else None
    except Exception:
        pass

    return {
        "authenticated": True,
        "biometric_allowed": not is_desk,
        "session_token": sess["session_token"],
        "expires_at": sess["expires_at"],
        "last_login_session": last_session,
        "profile": {
            "id": prof["id"],
            "email": prof["email"],
            "full_name": prof.get("full_name") or prof["email"],
            "role": role,
            "owner_id": effective_desk_owner_id if role == "RM" else (prof.get("owner_id") or settings.OWNER_UUID),
            "desk_owner_id": effective_desk_owner_id,
            "parent_firm_id": prof.get("parent_firm_id"),
            "phone_number": prof.get("phone_number") or "",
            "rm_name": prof.get("rm_name") or "",
            "rm_scope": prof.get("rm_scope") or "ASSIGNED_ONLY",
            "rm_permissions": prof.get("rm_permissions") or {},
            "is_sub_admin": bool(prof.get("is_sub_admin")),
            "sub_admin_permissions": prof.get("sub_admin_permissions") or {},
        },
    }

@router.post("/verify-session")
async def verify_session(req: VerifySessionReq):
    sb = _require_sb()
    tok = req.session_token.strip()
    if not tok:
        return {"valid": False}

    rows = await sb(
        "GET",
        "auth_sessions",
        params={"select": "*", "session_token": f"eq.{tok}", "is_revoked": "eq.false", "limit": "1"},
    ) or []
    if not rows:
        return {"valid": False, "reason": "Session revoked or not found"}

    sess = rows[0]
    exp_dt = datetime.fromisoformat(str(sess["expires_at"]).replace("Z", "+00:00"))
    if datetime.now(timezone.utc) > exp_dt:
        return {"valid": False, "reason": "Session expired"}

    await sb(
        "PATCH",
        "auth_sessions",
        params={"id": f"eq.{sess['id']}"},
        json_body={"last_seen_at": datetime.now(timezone.utc).isoformat()},
        prefer="return=minimal",
    )
    return {
        "valid": True,
        "email": sess["email"],
        "role": sess["role"],
        "owner_id": sess["owner_id"],
        "is_demo": bool(sess.get("is_demo")),
        "biometric_allowed": str(sess["role"]).upper() not in DESK_ROLES,
    }


@router.post("/logout")
async def logout_session(authorization: Optional[str] = Header(None)):
    sb = _require_sb()
    tok = (authorization or "").replace("Bearer ", "").strip()
    if tok:
        await sb(
            "PATCH",
            "auth_sessions",
            params={"session_token": f"eq.{tok}"},
            json_body={"is_revoked": True},
            prefer="return=minimal",
        )
    return {"ok": True}

# ---------- Proprietary TOTP Companion App Pairing (Paid Firms) ----------

@router.post("/totp/init-pairing")
async def init_totp_pairing(req: TotpPairReq):
    sb = _require_sb()
    email_clean = req.email.strip().lower()
    rows = await sb("GET", "profiles", params={"select": "*", "email": f"ilike.{email_clean}"}) or []
    if not rows:
        raise HTTPException(status_code=404, detail="Firm profile not found.")
    prof = rows[0]
    if not hmac.compare_digest(str(prof.get("password_hash") or ""), req.password):
        raise HTTPException(status_code=401, detail="Invalid credentials.")

    secret = str(prof.get("totp_secret") or "").strip() or pyotp.random_base32()
    await sb(
        "PATCH",
        "profiles",
        params={"id": f"eq.{prof['id']}"},
        json_body={"totp_secret": secret},
        prefer="return=minimal",
    )
    # Companion app scans this custom URI (NOT Google Authenticator)
    provisioning_uri = f"chaai-auth://pair?email={email_clean}&secret={secret}&issuer=Cha-AI-Technologies"
    return {
        "ok": True,
        "email": email_clean,
        "provisioning_uri": provisioning_uri,
        "manual_key": secret,
    }


@router.post("/totp/confirm-pairing")
async def confirm_totp_pairing(req: TotpConfirmReq):
    sb = _require_sb()
    email_clean = req.email.strip().lower()
    rows = await sb("GET", "profiles", params={"select": "*", "email": f"ilike.{email_clean}"}) or []
    if not rows:
        raise HTTPException(status_code=404, detail="Firm profile not found.")
    prof = rows[0]
    secret = str(prof.get("totp_secret") or "").strip()
    if not secret or not pyotp.TOTP(secret).verify(req.totp_code.strip(), valid_window=1):
        raise HTTPException(status_code=401, detail="Invalid TOTP pairing code.")

    await sb(
        "PATCH",
        "profiles",
        params={"id": f"eq.{prof['id']}"},
        json_body={"totp_enabled": True, "totp_paired_at": datetime.now(timezone.utc).isoformat()},
        prefer="return=minimal",
    )
    return {"ok": True, "totp_enabled": True}


# ---------- Anti-Leak "Book a Demo" (Approval + 5-min Single-Session OTP) ----------

@router.post("/demo/request")
async def create_demo_request(req: DemoRequestBody):
    sb = _require_sb()
    row = await sb(
        "POST",
        "demo_requests",
        json_body={
            "prospect_name": req.prospect_name.strip(),
            "prospect_email": req.prospect_email.strip().lower(),
            "prospect_phone": req.prospect_phone.strip(),
            "firm_name": req.firm_name.strip(),
            "status": "PENDING",
        },
    )
    return {"ok": True, "request": row[0] if row else {}}


@router.post("/demo/approve")
async def approve_demo_request(req: DemoApproveBody):
    sb = _require_sb()
    rows = await sb("GET", "demo_requests", params={"select": "*", "id": f"eq.{req.request_id}"}) or []
    if not rows:
        raise HTTPException(status_code=404, detail="Demo request not found.")
    demo = rows[0]
    email = demo["prospect_email"].strip().lower()

    provider = (settings.OTP_PROVIDER or "FIXED").strip().upper()
    demo_otp = str(settings.DEV_FIXED_OTP).strip() if provider == "FIXED" else "".join(str(secrets.randbelow(10)) for _ in range(6))
    expires_at = (datetime.now(timezone.utc) + timedelta(minutes=settings.DEMO_OTP_TTL_MINUTES)).isoformat()

    await sb(
        "PATCH",
        "demo_requests",
        params={"id": f"eq.{req.request_id}"},
        json_body={
            "status": "APPROVED",
            "otp_hash": _hash_otp(demo_otp, email, "DEMO_LOGIN"),
            "otp_expires_at": expires_at,
            "active_session_token": None,
            "approved_by": req.approved_by,
            "approved_at": datetime.now(timezone.utc).isoformat(),
        },
        prefer="return=minimal",
    )
    return {
        "ok": True,
        "status": "APPROVED",
        "prospect_email": email,
        "expires_at": expires_at,
        "provider_mode": provider,
        # Returned only in FIXED dev mode for testing
        "demo_otp_preview": demo_otp if provider == "FIXED" else None,
    }


@router.post("/demo/login")
async def demo_single_session_login(req: DemoLoginBody, request: Request):
    sb = _require_sb()
    email = req.prospect_email.strip().lower()
    rows = await sb(
        "GET",
        "demo_requests",
        params={"select": "*", "prospect_email": f"eq.{email}", "status": "eq.APPROVED", "order": "approved_at.desc", "limit": "1"},
    ) or []
    if not rows:
        raise HTTPException(status_code=403, detail="No approved demo request found for this email.")

    demo = rows[0]
    if demo.get("active_session_token"):
        raise HTTPException(status_code=409, detail="This Demo OTP is already active in another session.")

    exp_dt = datetime.fromisoformat(str(demo["otp_expires_at"]).replace("Z", "+00:00"))
    if datetime.now(timezone.utc) > exp_dt:
        await sb("PATCH", "demo_requests", params={"id": f"eq.{demo['id']}"}, json_body={"status": "EXPIRED"}, prefer="return=minimal")
        raise HTTPException(status_code=401, detail="Demo OTP expired (5-minute limit).")

    expected = _hash_otp(req.otp_code.strip(), email, "DEMO_LOGIN")
    if not hmac.compare_digest(expected, str(demo.get("otp_hash") or "")):
        raise HTTPException(status_code=401, detail="Invalid Demo OTP.")

    sess = await _create_server_session(
        request,
        {"id": None, "email": email, "role": "DEMO", "owner_id": settings.OWNER_UUID},
        is_demo=True,
    )
    await sb(
        "PATCH",
        "demo_requests",
        params={"id": f"eq.{demo['id']}"},
        json_body={"status": "USED", "active_session_token": sess["session_token"]},
        prefer="return=minimal",
    )
    return {
        "authenticated": True,
        "is_demo": True,
        "watermark_label": f"TEST • BOOK A DEMO • CHA-AI TECHNOLOGIES • DO NOT SHARE • {email}",
        "session_token": sess["session_token"],
        "expires_at": sess["expires_at"],
    }


# ---------- Generic OTP Endpoints (for Super Admin / Edit Portfolio / Security) ----------

@router.post("/otp/send")
async def send_action_otp(req: OtpActionReq):
    sb = _require_sb()
    return await issue_otp(sb, req.target, req.purpose)


@router.post("/otp/verify")
async def check_action_otp(req: OtpActionReq):
    sb = _require_sb()
    ok = await verify_otp(sb, req.target, req.purpose, req.otp_code)
    if not ok:
        raise HTTPException(status_code=401, detail="Invalid or expired OTP.")
    return {"verified": True}
