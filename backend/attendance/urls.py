"""URL routes for CampusTrack Attendance API."""

from django.urls import path

from .views import (
    AdminAnalyticsView,
    AdminAttendanceMonitorView,
    AdminReportExportView,
    FacultyAllocationsListView,
    FacultyAllocationStudentsView,
    FacultyCorrectionRequestListView,
    FacultyCorrectionReviewView,
    FacultyReportExportView,
    FacultyReportSummaryView,
    FacultySessionDetailView,
    FacultySessionListCreateView,
    NotificationsView,
    StudentAttendanceHistoryView,
    StudentAttendanceSummaryView,
    StudentCorrectionRequestListCreateView,
    StudentReportExportView,
    StudentTelegramDisconnectView,
    StudentTelegramStatusView,
    StudentTelegramVerifyView,
)

urlpatterns = [
    # Notifications
    path("notifications/", NotificationsView.as_view(), name="attendance-notifications"),
    # Admin monitoring & analytics
    path("admin/monitor/", AdminAttendanceMonitorView.as_view(), name="admin-monitor"),
    path("admin/analytics/", AdminAnalyticsView.as_view(), name="admin-analytics"),
    path(
        "admin/reports/export/",
        AdminReportExportView.as_view(),
        name="admin-report-export",
    ),
    # Faculty endpoints
    path("faculty/allocations/", FacultyAllocationsListView.as_view(), name="faculty-allocations"),
    path(
        "faculty/allocations/<int:allocation_id>/students/",
        FacultyAllocationStudentsView.as_view(),
        name="faculty-allocation-students",
    ),
    path(
        "faculty/sessions/",
        FacultySessionListCreateView.as_view(),
        name="faculty-sessions",
    ),
    path(
        "faculty/sessions/<int:session_id>/",
        FacultySessionDetailView.as_view(),
        name="faculty-session-detail",
    ),
    path(
        "faculty/correction-requests/",
        FacultyCorrectionRequestListView.as_view(),
        name="faculty-correction-requests",
    ),
    path(
        "faculty/correction-requests/<int:request_id>/review/",
        FacultyCorrectionReviewView.as_view(),
        name="faculty-correction-review",
    ),
    path(
        "faculty/reports/summary/",
        FacultyReportSummaryView.as_view(),
        name="faculty-report-summary",
    ),
    path(
        "faculty/reports/export/",
        FacultyReportExportView.as_view(),
        name="faculty-report-export",
    ),
    # Student endpoints
    path(
        "student/summary/",
        StudentAttendanceSummaryView.as_view(),
        name="student-summary",
    ),
    path(
        "student/history/",
        StudentAttendanceHistoryView.as_view(),
        name="student-history",
    ),
    path(
        "student/correction-requests/",
        StudentCorrectionRequestListCreateView.as_view(),
        name="student-correction-requests",
    ),
    path(
        "student/reports/export/",
        StudentReportExportView.as_view(),
        name="student-report-export",
    ),
    path(
        "student/telegram/",
        StudentTelegramStatusView.as_view(),
        name="student-telegram-status",
    ),
    path(
        "student/telegram/verify/",
        StudentTelegramVerifyView.as_view(),
        name="student-telegram-verify",
    ),
    path(
        "student/telegram/disconnect/",
        StudentTelegramDisconnectView.as_view(),
        name="student-telegram-disconnect",
    ),
]
