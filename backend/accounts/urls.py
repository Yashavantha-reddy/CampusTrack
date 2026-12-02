"""URL routes for CampusTrack Phase 1 Foundation API."""

from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    AdminDashboardOverviewView,
    AdminFacultySessionLogListView,
    AdminFacultySessionReviewView,
    ChangePasswordView,
    FacultyAttendanceStatusView,
    FacultyDashboardOverviewView,
    FacultyFaceCheckInView,
    FacultyFaceCheckOutView,
    FacultySelfFaceEnrollView,
    FacultySessionLogListView,
    HealthCheckView,
    LoginView,
    LogoutView,
    MeView,
    StudentDashboardOverviewView,
    SystemSettingsView,
)

urlpatterns = [
    # Health
    path("health/", HealthCheckView.as_view(), name="api-health"),
    # Authentication (password-based)
    path("auth/login/", LoginView.as_view(), name="auth-login"),
    path("auth/refresh/", TokenRefreshView.as_view(), name="auth-refresh"),
    path("auth/logout/", LogoutView.as_view(), name="auth-logout"),
    path("auth/me/", MeView.as_view(), name="auth-me"),
    path("auth/change-password/", ChangePasswordView.as_view(), name="auth-change-password"),
    # Faculty Facial Attendance (separate from portal auth & student attendance)
    path(
        "auth/faculty/enroll-face/",
        FacultySelfFaceEnrollView.as_view(),
        name="auth-faculty-enroll-face",
    ),
    path(
        "auth/faculty/attendance-status/",
        FacultyAttendanceStatusView.as_view(),
        name="auth-faculty-attendance-status",
    ),
    path(
        "auth/faculty/check-in/",
        FacultyFaceCheckInView.as_view(),
        name="auth-faculty-check-in",
    ),
    path(
        "auth/faculty/check-out/",
        FacultyFaceCheckOutView.as_view(),
        name="auth-faculty-check-out",
    ),
    path(
        "auth/faculty/session-logs/",
        FacultySessionLogListView.as_view(),
        name="faculty-session-logs",
    ),
    path(
        "auth/admin/faculty-logs/",
        AdminFacultySessionLogListView.as_view(),
        name="admin-faculty-logs",
    ),
    path(
        "auth/admin/faculty-logs/<int:log_id>/review/",
        AdminFacultySessionReviewView.as_view(),
        name="admin-faculty-log-review",
    ),
    # Settings
    path("settings/", SystemSettingsView.as_view(), name="system-settings"),
    # Role Dashboards
    path("dashboard/admin/", AdminDashboardOverviewView.as_view(), name="dashboard-admin"),
    path("dashboard/faculty/", FacultyDashboardOverviewView.as_view(), name="dashboard-faculty"),
    path("dashboard/student/", StudentDashboardOverviewView.as_view(), name="dashboard-student"),
]
