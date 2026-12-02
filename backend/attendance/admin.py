from django.contrib import admin

from .models import AttendanceAuditLog, AttendanceRecord, AttendanceSession, CorrectionRequest


@admin.register(AttendanceSession)
class AttendanceSessionAdmin(admin.ModelAdmin):
    list_display = ("allocation", "date", "period_label", "marked_by", "created_at")
    list_filter = ("date",)


@admin.register(AttendanceRecord)
class AttendanceRecordAdmin(admin.ModelAdmin):
    list_display = ("session", "student", "status", "updated_at")
    list_filter = ("status",)


@admin.register(AttendanceAuditLog)
class AttendanceAuditLogAdmin(admin.ModelAdmin):
    list_display = ("record", "previous_status", "new_status", "changed_by", "changed_at")


@admin.register(CorrectionRequest)
class CorrectionRequestAdmin(admin.ModelAdmin):
    list_display = ("id", "student", "record", "requested_status", "status", "created_at")
    list_filter = ("status",)
