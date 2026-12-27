import hashlib
import hmac
import secrets
import smtplib
from datetime import datetime, timezone, timedelta
from email.message import EmailMessage
from typing import Dict, Any, Callable, Awaitable
import httpx

from config import get_settings

settings = get_settings()


def _hash_otp(otp: str, target: str, purpose: str) -> str:
    msg = f"{target.strip().lower()}:{purpose.strip().upper()}:{otp.strip()}".encode()
    return hmac.new(settings.APP_SECRET_KEY.encode(), msg, hashlib.sha256).hexdigest()


def _generate_otp(length: int = 6) -> str:
    provider = (settings.OTP_PROVIDER or "FIXED").strip().upper()
    if provider == "FIXED":
        return str(settings.DEV_FIXED_OTP).strip()
    return "".join(str(secrets.randbelow(10)) for _ in range(length))


async def _dispatch_live_otp(target: str, otp: str, purpose: str) -> Dict[str, Any]:
    provider = (settings.OTP_PROVIDER or "FIXED").strip().upper()

    if provider == "FIXED":
        return {"sent": True, "provider": "FIXED", "dev_note": "Using DEV_FIXED_OTP"}

    if provider == "MSG91":
        if not settings.MSG91_AUTH_KEY or not settings.MSG91_TEMPLATE_ID:
            raise RuntimeError("MSG91 credentials missing in env")
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(
                "https://control.msg91.com/api/v5/otp",
                headers={"authkey": settings.MSG91_AUTH_KEY, "Content-Type": "application/json"},
                json={"template_id": settings.MSG91_TEMPLATE_ID, "mobile": target, "otp": otp},
            )
            return {"sent": r.status_code < 300, "provider": "MSG91", "status_code": r.status_code}

    if provider == "TWILIO":
        if not (settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN and settings.TWILIO_FROM_NUMBER):
            raise RuntimeError("Twilio credentials missing in env")
        url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.TWILIO_ACCOUNT_SID}/Messages.json"
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(
                url,
                auth=(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN),
                data={
                    "From": settings.TWILIO_FROM_NUMBER,
                    "To": target,
                    "Body": f"Cha-AI Technologies OTP for {purpose}: {otp}. Do not share.",
                },
            )
            return {"sent": r.status_code < 300, "provider": "TWILIO", "status_code": r.status_code}

    if provider == "SMTP":
        if not (settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASS):
            raise RuntimeError("SMTP credentials missing in env")
        msg = EmailMessage()
        msg["Subject"] = f"Cha-AI Technologies Verification Code ({purpose})"
        msg["From"] = settings.SMTP_FROM
        msg["To"] = target
        msg.set_content(f"Your one-time verification code for {purpose} is: {otp}\nThis code expires shortly.")
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASS)
            server.send_message(msg)
        return {"sent": True, "provider": "SMTP"}

    raise RuntimeError(f"Unsupported OTP_PROVIDER: {provider}")


async def issue_otp(
    sb_request: Callable[..., Awaitable[Any]],
    target: str,
    purpose: str,
    ttl_minutes: int | None = None,
) -> Dict[str, Any]:
    clean_target = target.strip().lower()
    clean_purpose = purpose.strip().upper()
    otp_code = _generate_otp(6)
    otp_hash = _hash_otp(otp_code, clean_target, clean_purpose)
    mins = ttl_minutes or settings.OTP_TTL_MINUTES
    expires_at = (datetime.now(timezone.utc) + timedelta(minutes=mins)).isoformat()
    provider_mode = (settings.OTP_PROVIDER or "FIXED").strip().upper()

    await sb_request(
        "POST",
        "otp_verifications",
        json_body={
            "target_identifier": clean_target,
            "purpose": clean_purpose,
            "otp_hash": otp_hash,
            "provider_mode": provider_mode,
            "is_used": False,
            "attempts": 0,
            "expires_at": expires_at,
        },
        prefer="return=minimal",
    )

    delivery = await _dispatch_live_otp(clean_target, otp_code, clean_purpose)
    return {
        "ok": True,
        "provider_mode": provider_mode,
        "expires_at": expires_at,
        "delivery": delivery,
    }


async def verify_otp(
    sb_request: Callable[..., Awaitable[Any]],
    target: str,
    purpose: str,
    submitted_otp: str,
) -> bool:
    clean_target = target.strip().lower()
    clean_purpose = purpose.strip().upper()
    clean_code = submitted_otp.strip()
    provider_mode = (settings.OTP_PROVIDER or "FIXED").strip().upper()

    # In FIXED mode ONLY, allow DEV_FIXED_OTP directly for zero-cost testing.
    # The moment OTP_PROVIDER switches to MSG91/TWILIO/SMTP, fixed OTP is REJECTED.
    if provider_mode == "FIXED" and hmac.compare_digest(clean_code, str(settings.DEV_FIXED_OTP).strip()):
        return True

    rows = await sb_request(
        "GET",
        "otp_verifications",
        params={
            "select": "*",
            "target_identifier": f"eq.{clean_target}",
            "purpose": f"eq.{clean_purpose}",
            "is_used": "eq.false",
            "order": "created_at.desc",
            "limit": "1",
        },
    ) or []
    if not rows:
        return False

    rec = rows[0]
    exp_raw = str(rec.get("expires_at") or "").replace("Z", "+00:00")
    exp_dt = datetime.fromisoformat(exp_raw)
    if datetime.now(timezone.utc) > exp_dt:
        return False

    if int(rec.get("attempts") or 0) >= 5:
        return False

    expected_hash = _hash_otp(clean_code, clean_target, clean_purpose)
    if not hmac.compare_digest(expected_hash, str(rec.get("otp_hash") or "")):
        await sb_request(
            "PATCH",
            "otp_verifications",
            params={"id": f"eq.{rec['id']}"},
            json_body={"attempts": int(rec.get("attempts") or 0) + 1},
            prefer="return=minimal",
        )
        return False

    await sb_request(
        "PATCH",
        "otp_verifications",
        params={"id": f"eq.{rec['id']}"},
        json_body={"is_used": True},
        prefer="return=minimal",
    )
    return True
