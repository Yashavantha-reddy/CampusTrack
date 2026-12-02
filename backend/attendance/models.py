"""Attendance session, record, modification audit log, and correction request models."""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from academics.models import FacultyAllocation, StudentProfile


class AttendanceSession(models.Model):
    allocation = models.ForeignKey(
        FacultyAllocation,
        on_delete=models.PROTECT,
        related_name="attendance_sessions",
    )
    date = models.DateField(db_index=True)
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    period_label = models.CharField(max_length=40, default="Session 1")
    topic = models.CharField(max_length=200, blank=True)
    marked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="marked_attendance_sessions",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-date", "-start_time", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["allocation", "date", "period_label"],
                name="uniq_attendance_session_per_period",
            )
        ]

    @property
    def time_display(self) -> str:
        if self.start_time and self.end_time:
            return f"{self.start_time.strftime('%H:%M')} - {self.end_time.strftime('%H:%M')}"
        if self.start_time:
            return self.start_time.strftime("%H:%M")
        return ""

    def clean(self):
        if self.start_time and self.end_time and self.end_time <= self.start_time:
            raise ValidationError("End time must be after start time.")

    def save(self, *args, **kwargs):
        self.period_label = (self.period_label or "Session 1").strip()
        self.topic = (self.topic or "").strip()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.allocation.subject.code} ({self.date} - {self.period_label})"


class AttendanceRecord(models.Model):
    class Status(models.TextChoices):
        PRESENT = "PRESENT", "Present"
        ABSENT = "ABSENT", "Absent"
        ON_DUTY = "ON_DUTY", "On Duty"

    session = models.ForeignKey(
        AttendanceSession,
        on_delete=models.CASCADE,
        related_name="records",
    )
    student = models.ForeignKey(
        StudentProfile,
        on_delete=models.PROTECT,
        related_name="attendance_records",
    )
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.PRESENT,
        db_index=True,
    )
    remarks = models.CharField(max_length=200, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["student__registration_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["session", "student"],
                name="uniq_attendance_record_per_student_session",
            )
        ]

    def __str__(self) -> str:
        return f"{self.student.registration_number} - {self.status}"


class AttendanceAuditLog(models.Model):
    record = models.ForeignKey(
        AttendanceRecord,
        on_delete=models.CASCADE,
        related_name="audit_logs",
    )
    previous_status = models.CharField(max_length=15, blank=True)
    new_status = models.CharField(max_length=15)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="attendance_audit_logs",
    )
    reason = models.CharField(max_length=255, blank=True)
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-changed_at"]

    def __str__(self) -> str:
        return f"Record #{self.record_id}: {self.previous_status or 'NEW'} -> {self.new_status}"


class CorrectionRequest(models.Model):
    class RequestStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    record = models.ForeignKey(
        AttendanceRecord,
        on_delete=models.CASCADE,
        related_name="correction_requests",
    )
    student = models.ForeignKey(
        StudentProfile,
        on_delete=models.CASCADE,
        related_name="correction_requests",
    )
    requested_status = models.CharField(
        max_length=15,
        choices=AttendanceRecord.Status.choices,
    )
    reason = models.TextField()
    status = models.CharField(
        max_length=15,
        choices=RequestStatus.choices,
        default=RequestStatus.PENDING,
        db_index=True,
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reviewed_correction_requests",
    )
    review_remarks = models.TextField(blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Req #{self.id} ({self.student.registration_number} -> {self.requested_status})"
