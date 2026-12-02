"""Serializers for authentication, user profiles, institution settings, and faculty session logs."""

from django.contrib.auth import password_validation
from django.db.models import Q
from rest_framework import serializers

from .face_utils import get_faculty_shift_times, issue_jwt_payload
from .models import FacultySessionLog, SystemSettings, User


class UserSerializer(serializers.ModelSerializer):
    """Public-safe representation of an authenticated user."""

    full_name = serializers.CharField(read_only=True)
    face_enrolled = serializers.SerializerMethodField()
    employee_id = serializers.SerializerMethodField()
    shift_start_time = serializers.SerializerMethodField()
    shift_end_time = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "phone",
            "is_active",
            "last_login",
            "created_at",
            "face_enrolled",
            "employee_id",
            "shift_start_time",
            "shift_end_time",
        )
        read_only_fields = (
            "id",
            "username",
            "role",
            "is_active",
            "last_login",
            "created_at",
            "face_enrolled",
            "employee_id",
            "shift_start_time",
            "shift_end_time",
        )

    def _get_faculty_profile(self, obj):
        if obj.role != User.Role.FACULTY:
            return None
        return getattr(obj, "faculty_profile", None)

    def get_face_enrolled(self, obj) -> bool:
        profile = self._get_faculty_profile(obj)
        return bool(profile and profile.has_face_enrolled)

    def get_employee_id(self, obj):
        profile = self._get_faculty_profile(obj)
        return profile.employee_id if profile else None

    def get_shift_start_time(self, obj):
        if obj.role != User.Role.FACULTY:
            return None
        profile = self._get_faculty_profile(obj)
        start, _ = get_faculty_shift_times(profile, SystemSettings.get_solo())
        return start.strftime("%H:%M")

    def get_shift_end_time(self, obj):
        if obj.role != User.Role.FACULTY:
            return None
        profile = self._get_faculty_profile(obj)
        _, end = get_faculty_shift_times(profile, SystemSettings.get_solo())
        return end.strftime("%H:%M")


class LoginSerializer(serializers.Serializer):
    """Authenticates Admin, Faculty, or Student accounts using username/email and password."""

    identifier = serializers.CharField(required=False, allow_blank=False, trim_whitespace=True)
    username = serializers.CharField(required=False, allow_blank=False, trim_whitespace=True)
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        login_id = (attrs.get("identifier") or attrs.get("username") or "").strip()
        password = attrs.get("password") or ""

        if not login_id:
            raise serializers.ValidationError({"identifier": "Username or email is required."})
        if not password:
            raise serializers.ValidationError({"password": "Password is required."})

        user = User.objects.filter(
            Q(username__iexact=login_id) | Q(email__iexact=login_id)
        ).first()

        if user is None or not user.check_password(password):
            raise serializers.ValidationError(
                {"detail": "Invalid username/email or password."}
            )

        if not user.is_active:
            raise serializers.ValidationError(
                {"detail": "This account has been deactivated. Contact the administrator."}
            )

        return issue_jwt_payload(user, UserSerializer(user).data)


class ProfileUpdateSerializer(serializers.ModelSerializer):
    """Allows an authenticated user to update basic personal contact details."""

    class Meta:
        model = User
        fields = ("first_name", "last_name", "email", "phone")

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        qs = User.objects.filter(email__iexact=normalized).exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return normalized


class ChangePasswordSerializer(serializers.Serializer):
    """Validates current password and updates to a strong new password."""

    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_current_password(self, value: str) -> str:
        user = self.context["request"].user
        if not user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError(
                {"confirm_password": "New password and confirmation do not match."}
            )
        password_validation.validate_password(
            attrs["new_password"], user=self.context["request"].user
        )
        return attrs

    def save(self, **kwargs):
        user = self.context["request"].user
        user.set_password(self.validated_data["new_password"])
        user.save(update_fields=["password", "updated_at"])
        return user


class SystemSettingsSerializer(serializers.ModelSerializer):
    """Serializer for institution-wide attendance and faculty shift settings."""

    updated_by_name = serializers.CharField(
        source="updated_by.full_name", read_only=True, default=None
    )

    class Meta:
        model = SystemSettings
        fields = (
            "id",
            "institution_name",
            "attendance_threshold",
            "faculty_shift_start_time",
            "faculty_shift_end_time",
            "face_match_threshold",
            "updated_at",
            "updated_by_name",
        )
        read_only_fields = ("id", "updated_at", "updated_by_name")

    def validate(self, attrs):
        start = attrs.get(
            "faculty_shift_start_time",
            getattr(self.instance, "faculty_shift_start_time", None),
        )
        end = attrs.get(
            "faculty_shift_end_time",
            getattr(self.instance, "faculty_shift_end_time", None),
        )
        if start and end and end <= start:
            raise serializers.ValidationError(
                {"faculty_shift_end_time": "Faculty shift end time must be after start time."}
            )
        return attrs


class FacultySessionLogSerializer(serializers.ModelSerializer):
    """Serializer for faculty login/logout facial attendance logs and admin approvals."""

    username = serializers.CharField(source="user.username", read_only=True)
    faculty_name = serializers.CharField(source="user.full_name", read_only=True)
    employee_id = serializers.CharField(
        source="faculty_profile.employee_id", read_only=True, default=None
    )
    department_code = serializers.CharField(
        source="faculty_profile.department.code", read_only=True, default=None
    )
    department_name = serializers.CharField(
        source="faculty_profile.department.name", read_only=True, default=None
    )
    approved_by_name = serializers.CharField(
        source="approved_by.full_name", read_only=True, default=None
    )
    status = serializers.CharField(read_only=True)
    duration_minutes = serializers.IntegerField(read_only=True)

    class Meta:
        model = FacultySessionLog
        fields = (
            "id",
            "user",
            "username",
            "faculty_name",
            "employee_id",
            "department_code",
            "department_name",
            "session_date",
            "login_time",
            "logout_time",
            "expected_logout_at",
            "login_face_verified",
            "login_face_distance",
            "logout_face_verified",
            "logout_face_distance",
            "is_early_logout",
            "early_logout_reason",
            "approval_status",
            "approved_by_name",
            "approval_remarks",
            "reviewed_at",
            "status",
            "duration_minutes",
            "created_at",
        )
