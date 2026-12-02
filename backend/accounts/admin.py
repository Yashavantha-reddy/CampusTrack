from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import FacultySessionLog, SystemSettings, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("username", "email", "first_name", "last_name", "role", "is_active")
    list_filter = ("role", "is_active", "is_staff")
    search_fields = ("username", "email", "first_name", "last_name")
    fieldsets = BaseUserAdmin.fieldsets + (
        ("CampusTrack Role", {"fields": ("role", "phone")}),
    )
    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        ("CampusTrack Role", {"fields": ("email", "role", "phone")}),
    )


@admin.register(SystemSettings)
class SystemSettingsAdmin(admin.ModelAdmin):
    list_display = (
        "institution_name",
        "attendance_threshold",
        "faculty_shift_start_time",
        "faculty_shift_end_time",
        "face_match_threshold",
        "updated_at",
        "updated_by",
    )


@admin.register(FacultySessionLog)
class FacultySessionLogAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "session_date",
        "login_time",
        "logout_time",
        "is_early_logout",
        "approval_status",
        "login_face_verified",
        "logout_face_verified",
    )
    list_filter = (
        "session_date",
        "is_early_logout",
        "approval_status",
        "login_face_verified",
        "logout_face_verified",
    )
    search_fields = ("user__username", "user__first_name", "user__last_name", "early_logout_reason")
