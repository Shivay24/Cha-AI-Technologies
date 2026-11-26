import os
import json
import time
import asyncio
import urllib.parse
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any

try:
    from pywebpush import webpush, WebPushException
except Exception:
    webpush = None
    WebPushException = Exception

try:
    import firebase_admin
    from firebase_admin import credentials, messaging as fcm_messaging

    _fb_json = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
    if _fb_json and not firebase_admin._apps:
        firebase_admin.initialize_app(credentials.Certificate(json.loads(_fb_json)))
except Exception:
    firebase_admin = None
    fcm_messaging = None

MASTER_CHANNEL_ID = "cha_ai_max_sound_v2"
_LAST_PUSH_MONO: float = 0.0
_PUSH_PACE_LOCK = asyncio.Lock()


def is_fcm_ready() -> bool:
    return fcm_messaging is not None


def _send_web_push_sync(subs: List[Dict[str, Any]], title: str, body_text: str, deep_url: str, sb_sync_fn):
    if webpush is None:
        return
    vapid_private = os.getenv("VAPID_PRIVATE_KEY", "").strip()
    vapid_email = os.getenv("VAPID_EMAIL", "mailto:admin@chaaitech.in").strip()
    if not vapid_private or not subs:
        return

    payload = json.dumps({"title": title, "body": body_text, "url": deep_url})
    for sub in subs:
        try:
            webpush(
                subscription_info={
                    "endpoint": sub["endpoint"],
                    "keys": {"p256dh": sub["p256dh"], "auth": sub["auth"]},
                },
                data=payload,
                vapid_private_key=vapid_private,
                vapid_claims={"sub": vapid_email},
            )
        except WebPushException as ex:
            resp = getattr(ex, "response", None)
            if resp is not None and getattr(resp, "status_code", 0) in (404, 410):
                try:
                    sb_sync_fn(
                        "DELETE",
                        "push_subscriptions",
                        params={"endpoint": f"eq.{sub['endpoint']}"},
                        prefer="return=minimal",
                    )
                except Exception:
                    pass
        except Exception:
            pass


async def _enforce_android_sound_pacing(min_gap_sec: float = 2.5):
    """Prevents Android 14/15 Notification Cooldown from muting rapid back-to-back alerts."""
    global _LAST_PUSH_MONO
    async with _PUSH_PACE_LOCK:
        now = time.monotonic()
        wait = min_gap_sec - (now - _LAST_PUSH_MONO)
        if wait > 0:
            await asyncio.sleep(wait)
        _LAST_PUSH_MONO = time.monotonic()


async def send_cha_alert(
    title: str,
    body: str,
    tab: str = "F7",
    focus_id: str = "",
    sb_async_fn=None,
    sb_sync_fn=None,
    burn_tracker_fn=None,
    diagnostics: Optional[List[str]] = None,
) -> int:
    """
    Universal Single-Source Notification Funnel for Cha-AI PMS Tech.
    Routes every alert through cha_ai_max_sound_v2 with anti-cooldown pacing.
    """
    if sb_async_fn is None:
        return 0

    await _enforce_android_sound_pacing(2.5)

    sent_count = 0
    clean_tab = (tab or "F7").strip().upper()
    clean_focus = (focus_id or "").strip().upper()
    deep_url = f"/?tab={urllib.parse.quote(clean_tab)}" + (
        f"&focus={urllib.parse.quote(clean_focus)}" if clean_focus else ""
    )

    # 1. Browser / PWA Web Push
    try:
        subs = await sb_async_fn("GET", "push_subscriptions", params={"select": "*"})
        if subs and sb_sync_fn is not None:
            await asyncio.to_thread(_send_web_push_sync, subs, title, body, deep_url, sb_sync_fn)
            sent_count += len(subs)
    except Exception as e:
        if diagnostics is not None:
            diagnostics.append(f"web_push_err: {repr(e)}")

    # 2. Native Android APK Push via Firebase FCM
    if fcm_messaging is None:
        if diagnostics is not None:
            diagnostics.append("fcm_not_initialized: check FIREBASE_SERVICE_ACCOUNT_JSON")
        return sent_count

    try:
        fcm_rows = await sb_async_fn(
            "GET",
            "fcm_tokens",
            params={"select": "token,created_at", "order": "created_at.desc"},
        )
        unique_tokens: List[str] = []
        seen = set()
        for r in (fcm_rows or []):
            tok = (r.get("token") or "").strip()
            if tok and tok not in seen:
                seen.add(tok)
                unique_tokens.append(tok)

        if diagnostics is not None:
            diagnostics.append(f"db_tokens_count={len(unique_tokens)}")

        now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
        for idx, tok in enumerate(unique_tokens):
            unique_tag = f"cha_{clean_tab}_{now_ms}_{idx}"
            try:
                msg = fcm_messaging.Message(
                    token=tok,
                    notification=fcm_messaging.Notification(
                        title=title,
                        body=body,
                    ),
                    data={
                        "title": title,
                        "body": body,
                        "tab": clean_tab,
                        "focus_id": clean_focus,
                        "url": deep_url,
                        "channel_id": MASTER_CHANNEL_ID,
                        "urgent": "true",
                    },
                    android=fcm_messaging.AndroidConfig(
                        priority="high",
                        ttl=3600,
                        notification=fcm_messaging.AndroidNotification(
                            title=title,
                            body=body,
                            channel_id=MASTER_CHANNEL_ID,
                            sound="default",
                            tag=unique_tag,
                            default_sound=True,
                            default_vibrate_timings=True,
                        ),
                    ),
                )
                msg_id = await asyncio.to_thread(fcm_messaging.send, msg)
                sent_count += 1
                if burn_tracker_fn is not None:
                    burn_tracker_fn("fcm", 0)
                if diagnostics is not None:
                    diagnostics.append(f"OK [{tok[:12]}...]: {msg_id}")
            except Exception as send_ex:
                err_txt = f"{type(send_ex).__name__} - {str(send_ex)}"
                if diagnostics is not None:
                    diagnostics.append(f"FAIL [{tok[:12]}...]: {err_txt}")
                if "Unregistered" in err_txt or "not found" in err_txt.lower():
                    try:
                        await sb_async_fn(
                            "DELETE",
                            "fcm_tokens",
                            params={"token": f"eq.{tok}"},
                            prefer="return=minimal",
                        )
                    except Exception:
                        pass
    except Exception as db_ex:
        if diagnostics is not None:
            diagnostics.append(f"fcm_db_err: {repr(db_ex)}")

    return sent_count
