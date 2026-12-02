"""Telegram Bot notification & student account linking helpers for CampusTrack."""

import json
import logging
from urllib.error import URLError
from urllib.request import Request, urlopen

from django.conf import settings

logger = logging.getLogger(__name__)


def _telegram_api_call(method: str, payload: dict | None = None) -> dict | None:
    token = getattr(settings, "TELEGRAM_BOT_TOKEN", "").strip()
    if not token:
        return None

    url = f"https://api.telegram.org/bot{token}/{method}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"} if data else {},
        method="POST" if data else "GET",
    )
    try:
        with urlopen(req, timeout=5) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            return body if body.get("ok") else None
    except (URLError, TimeoutError, ValueError) as exc:
        logger.warning("Telegram API call '%s' failed: %s", method, exc)
        return None


def send_telegram_message(chat_id: str, text: str) -> bool:
    """Send a plain/HTML-formatted message to a Telegram chat ID."""
    if not chat_id:
        return False
    res = _telegram_api_call(
        "sendMessage",
        {"chat_id": str(chat_id), "text": text, "parse_mode": "HTML"},
    )
    return bool(res)


def verify_student_telegram_link(student_profile) -> tuple[bool, str]:
    """
    Poll Telegram getUpdates for a '/start <token>' message matching the student's
    telegram_link_token and bind their chat ID.
    """
    if not getattr(settings, "TELEGRAM_BOT_TOKEN", "").strip():
        return False, "Telegram Bot token is not configured on the server."

    link_token = student_profile.ensure_telegram_link_token()
    updates_res = _telegram_api_call("getUpdates", {"limit": 100})
    if not updates_res:
        return False, "Could not reach Telegram API. Please try again in a moment."

    matched_chat_id = None
    for update in reversed(updates_res.get("result", [])):
        msg = update.get("message") or {}
        text = (msg.get("text") or "").strip()
        chat = msg.get("chat") or {}
        chat_id = chat.get("id")
        if not chat_id:
            continue

        # Support '/start <token>' deep link or plain '<token>' pasted into the bot
        if text == f"/start {link_token}" or text == link_token:
            matched_chat_id = str(chat_id)
            break

    if not matched_chat_id:
        return (
            False,
            "No matching /start message found yet. Open the bot link, tap Start in Telegram, then click Verify again.",
        )

    student_profile.telegram_chat_id = matched_chat_id
    student_profile.save(update_fields=["telegram_chat_id", "updated_at"])

    send_telegram_message(
        matched_chat_id,
        (
            f"<b>CampusTrack Connected!</b>\n"
            f"Hi {student_profile.user.full_name} ({student_profile.registration_number}), "
            f"you will now receive instant alerts when you are marked Absent or when correction requests are reviewed."
        ),
    )
    return True, "Telegram alerts connected successfully!"


def notify_absent_students(session, records) -> int:
    """Send Telegram absentee alerts for any ABSENT records whose student linked Telegram."""
    if not getattr(settings, "TELEGRAM_BOT_TOKEN", "").strip():
        return 0

    sent_count = 0
    subject = session.allocation.subject
    section = session.allocation.section

    for rec in records:
        if rec.status != "ABSENT":
            continue
        chat_id = getattr(rec.student, "telegram_chat_id", "")
        if not chat_id:
            continue

        time_part = f" at {session.time_display}" if session.time_display else ""
        msg = (
            f"<b>CampusTrack Absence Alert</b>\n"
            f"Student: {rec.student.user.full_name} ({rec.student.registration_number})\n"
            f"Subject: <b>{subject.code} - {subject.name}</b>\n"
            f"Section: {section.semester.course.code} Sec {section.name}\n"
            f"Date & Time: {session.date}{time_part} ({session.period_label})\n"
            f"Status: <b>ABSENT</b>"
        )
        if rec.remarks:
            msg += f"\nRemarks: {rec.remarks}"
        if send_telegram_message(chat_id, msg):
            sent_count += 1
    return sent_count


def notify_correction_reviewed(correction) -> bool:
    """Notify a student on Telegram when faculty approves or rejects their correction request."""
    if not getattr(settings, "TELEGRAM_BOT_TOKEN", "").strip():
        return False

    chat_id = getattr(correction.student, "telegram_chat_id", "")
    if not chat_id:
        return False

    subject = correction.record.session.allocation.subject
    msg = (
        f"<b>CampusTrack Correction Update</b>\n"
        f"Subject: <b>{subject.code} - {subject.name}</b>\n"
        f"Class Date: {correction.record.session.date} ({correction.record.session.period_label})\n"
        f"Decision: <b>{correction.status}</b>\n"
        f"Updated Status: <b>{correction.record.status.replace('_', ' ')}</b>"
    )
    if correction.review_remarks:
        msg += f"\nFaculty Remarks: {correction.review_remarks}"
    return send_telegram_message(chat_id, msg)
