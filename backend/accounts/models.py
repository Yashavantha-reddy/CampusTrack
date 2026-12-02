"""User, Role, System Settings, and Faculty Session Log models for CampusTrack."""

from datetime import time
from django.conf import settings
from django.contrib.auth.models import AbstractUser, UserManager
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class CampusTrackUserManager(UserManager):
    """Custom manager ensuring superusers always receive the ADMIN role."""

    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields["role"] = User.Role.ADMIN
        return super().create_superuser(username, email=email, password=password, **extra_fields)


class User(AbstractUser):
    """Custom user model supporting Admin, Faculty, and Student roles."""

    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Admin"
        FACULTY = "FACULTY", "Faculty"
        STUDENT = "STUDENT", "Student"

    email = models.EmailField(unique=True)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.STUDENT,
        db_index=True,
    )
    phone = models.CharField(max_length=20, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = CampusTrackUserManager()

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "User"
        verbose_name_plural = "Users"

    @property
    def full_name(self) -> str:
        name = f"{self.first_name} {self.last_name}".strip()
        return name or self.username

    def save(self, *args, **kwargs):
        if self.email:
            self.email = self.email.strip().lower()
        if self.role == self.Role.ADMIN and self.is_superuser:
            self.is_staff = True
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.username} ({self.role})"


class SystemSettings(models.Model):
    """Institution-wide configuration stored in PostgreSQL."""

    institution_name = models.CharField(max_length=150, default="CampusTrack Institution")
    attendance_threshold = models.PositiveSmallIntegerField(
        default=75,
        validators=[MinValueValidator(1), MaxValueValidator(100)],
        help_text="Minimum required attendance percentage (default: 75%).",
    )
    faculty_shift_start_time = models.TimeField(
        default=time(9, 0),
        help_text="Default daily start time for faculty shifts.",
    )
    faculty_shift_end_time = models.TimeField(
        default=time(17, 0),
        help_text="Default daily end time for faculty shifts; logouts before this require a reason.",
    )
    face_match_threshold = models.FloatField(
        default=0.55,
        validators=[MinValueValidator(0.30), MaxValueValidator(0.80)],
        help_text="Maximum Euclidean distance for facial recognition match (lower is stricter).",
    )
    updated_at = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="updated_system_settings",
    )

    class Meta:
        verbose_name = "System Settings"
        verbose_name_plural = "System Settings"

    @classmethod
    def get_solo(cls) -> "SystemSettings":
        obj, _ = cls.objects.get_or_create(
            pk=1,
            defaults={
                "institution_name": "CampusTrack Institution",
                "attendance_threshold": getattr(settings, "DEFAULT_ATTENDANCE_THRESHOLD", 75),
            },
        )
        return obj

    def __str__(self) -> str:
        return f"{self.institution_name} (Threshold: {self.attendance_threshold}%)"


class FacultySessionLog(models.Model):
    """Records faculty facial-verified check-in/out timestamps, early-logout reasons, and admin approvals."""

    class SessionStatus(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        COMPLETED = "COMPLETED", "Completed"
        EARLY_LOGOUT = "EARLY_LOGOUT", "Early Logout"

    class ApprovalStatus(models.TextChoices):
        NOT_APPLICABLE = "NOT_APPLICABLE", "N/A"
        PENDING = "PENDING", "Pending Admin Approval"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="faculty_session_logs",
    )
    faculty_profile = models.ForeignKey(
        "academics.FacultyProfile",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="session_logs",
    )
    session_date = models.DateField(db_index=True)
    login_time = models.DateTimeField(db_index=True)
    logout_time = models.DateTimeField(null=True, blank=True, db_index=True)
    expected_logout_at = models.DateTimeField()
    login_face_verified = models.BooleanField(default=False)
    login_face_distance = models.FloatField(null=True, blank=True)
    logout_face_verified = models.BooleanField(default=False)
    logout_face_distance = models.FloatField(null=True, blank=True)
    is_early_logout = models.BooleanField(default=False, db_index=True)
    early_logout_reason = models.TextField(blank=True)
    approval_status = models.CharField(
        max_length=20,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.NOT_APPLICABLE,
        db_index=True,
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reviewed_faculty_sessions",
    )
    approval_remarks = models.TextField(blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-login_time"]
        verbose_name = "Faculty Session Log"
        verbose_name_plural = "Faculty Session Logs"

    @property
    def status(self) -> str:
        if self.logout_time is None:
            return self.SessionStatus.ACTIVE
        if self.is_early_logout:
            return self.SessionStatus.EARLY_LOGOUT
        return self.SessionStatus.COMPLETED

    @property
    def duration_minutes(self):
        if not self.logout_time or not self.login_time:
            return None
        delta = self.logout_time - self.login_time
        return max(0, int(delta.total_seconds() // 60))

    def __str__(self) -> str:
        return f"{self.user.username} ({self.session_date} - {self.status})"
