"""Utilities for faculty facial descriptor validation, matching, and shift logging."""

from datetime import datetime, time, timedelta
import math

from django.contrib.auth.models import update_last_login
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken

from .models import FacultySessionLog, SystemSettings

FACE_DESCRIPTOR_LENGTH = 128
FACE_TOKEN_SALT = "campustrack.faculty.face.auth"
FACE_TOKEN_MAX_AGE_SECONDS = 300
MAX_SNAPSHOT_LENGTH = 250_000


def validate_face_descriptor(raw_descriptor) -> list[float]:
    """Validate and normalize a 128-dimensional face descriptor vector."""
    if not isinstance(raw_descriptor, list) or len(raw_descriptor) != FACE_DESCRIPTOR_LENGTH:
        raise ValueError(
            f"Face descriptor must be a list of {FACE_DESCRIPTOR_LENGTH} numeric values."
        )

    normalized: list[float] = []
    for idx, val in enumerate(raw_descriptor):
        if isinstance(val, bool) or not isinstance(val, (int, float)):
            raise ValueError(f"Face descriptor value at index {idx} must be a number.")
        fval = float(val)
        if not math.isfinite(fval) or abs(fval) > 10.0:
            raise ValueError(f"Face descriptor value at index {idx} is out of valid range.")
        normalized.append(fval)
    return normalized


def validate_face_snapshot(raw_snapshot: str | None) -> str:
    """Validate an optional small base64 image preview."""
    if not raw_snapshot:
        return ""
    snapshot = str(raw_snapshot).strip()
    if len(snapshot) > MAX_SNAPSHOT_LENGTH:
        raise ValueError("Face snapshot preview is too large.")
    if not (
        snapshot.startswith("data:image/jpeg;base64,")
        or snapshot.startswith("data:image/png;base64,")
        or snapshot.startswith("data:image/webp;base64,")
    ):
        raise ValueError("Face snapshot must be a valid base64 image data URL.")
    return snapshot


def euclidean_distance(desc_a: list[float], desc_b: list[float]) -> float:
    """Compute Euclidean distance between two 128-d facial descriptors."""
    return math.sqrt(sum((a - b) ** 2 for a, b in zip(desc_a, desc_b)))


def verify_face_descriptor(
    submitted: list[float], stored: list[float], threshold: float
) -> tuple[bool, float]:
    """Return (matched, rounded_distance) for two 128-d face descriptors."""
    distance = euclidean_distance(submitted, stored)
    return distance <= threshold, round(distance, 4)


def create_face_verification_token(user_id: int, purpose: str) -> str:
    """Create a short-lived signed token binding password auth to face verification."""
    signer = TimestampSigner(salt=FACE_TOKEN_SALT)
    return signer.sign_object({"user_id": user_id, "purpose": purpose})


def decode_face_verification_token(token: str, expected_purpose: str | None = None) -> dict:
    """Decode and validate a short-lived face verification token."""
    signer = TimestampSigner(salt=FACE_TOKEN_SALT)
    try:
        payload = signer.unsign_object(token, max_age=FACE_TOKEN_MAX_AGE_SECONDS)
    except SignatureExpired as exc:
        raise ValueError("Verification session expired. Please enter your credentials again.") from exc
    except BadSignature as exc:
        raise ValueError("Invalid verification token. Please sign in again.") from exc

    if not isinstance(payload, dict) or "user_id" not in payload:
        raise ValueError("Malformed verification token.")
    if expected_purpose and payload.get("purpose") != expected_purpose:
        raise ValueError("Verification token purpose mismatch.")
    return payload


def get_faculty_shift_times(faculty_profile, settings_obj: SystemSettings) -> tuple[time, time]:
    """Return effective (shift_start_time, shift_end_time) for a faculty member."""
    start = (
        faculty_profile.shift_start_time
        if faculty_profile and faculty_profile.shift_start_time
        else settings_obj.faculty_shift_start_time
    )
    end = (
        faculty_profile.shift_end_time
        if faculty_profile and faculty_profile.shift_end_time
        else settings_obj.faculty_shift_end_time
    )
    return start, end


def compute_expected_logout_at(
    login_dt: datetime, faculty_profile, settings_obj: SystemSettings
) -> datetime:
    """Compute the expected timezone-aware logout datetime for the login day."""
    local_login = timezone.localtime(login_dt)
    shift_start, shift_end = get_faculty_shift_times(faculty_profile, settings_obj)
    target_date = local_login.date()
    if shift_end <= shift_start:
        target_date = target_date + timedelta(days=1)
    naive_end = datetime.combine(target_date, shift_end)
    return timezone.make_aware(naive_end, timezone.get_current_timezone())


def record_faculty_login_session(
    user,
    faculty_profile,
    *,
    face_verified: bool,
    face_distance: float | None = None,
) -> FacultySessionLog:
    """Create a FacultySessionLog entry recording login time and expected logout time."""
    now = timezone.now()
    local_now = timezone.localtime(now)
    settings_obj = SystemSettings.get_solo()
    expected_logout_at = compute_expected_logout_at(now, faculty_profile, settings_obj)

    return FacultySessionLog.objects.create(
        user=user,
        faculty_profile=faculty_profile,
        session_date=local_now.date(),
        login_time=now,
        expected_logout_at=expected_logout_at,
        login_face_verified=face_verified,
        login_face_distance=face_distance,
    )


def issue_jwt_payload(user, serialized_user: dict, session_log: FacultySessionLog | None = None) -> dict:
    """Issue access & refresh JWT tokens and update last_login."""
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    refresh["username"] = user.username
    update_last_login(None, user)

    payload = {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
        "user": serialized_user,
    }
    if session_log is not None:
        payload["session_log"] = {
            "id": session_log.id,
            "session_date": session_log.session_date.isoformat(),
            "login_time": session_log.login_time.isoformat(),
            "expected_logout_at": session_log.expected_logout_at.isoformat(),
            "login_face_verified": session_log.login_face_verified,
        }
    return payload
