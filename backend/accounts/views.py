"""API views for health checks, JWT authentication, and role dashboards."""

from django.db import DatabaseError, connection
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .face_utils import (
    compute_expected_logout_at,
    get_faculty_shift_times,
    record_faculty_login_session,
    validate_face_descriptor,
    validate_face_snapshot,
    verify_face_descriptor,
)
from .models import FacultySessionLog, SystemSettings, User
from .permissions import IsAdminRole, IsFacultyRole, IsStudentRole
from .serializers import (
    ChangePasswordSerializer,
    FacultySessionLogSerializer,
    LoginSerializer,
    ProfileUpdateSerializer,
    SystemSettingsSerializer,
    UserSerializer,
)


class HealthCheckView(APIView):
    """Verifies API availability and live PostgreSQL connectivity."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        db_status = "connected"
        db_engine = "postgresql"
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1;")
                cursor.fetchone()
        except DatabaseError as exc:
            return Response(
                {
                    "status": "degraded",
                    "service": "CampusTrack API",
                    "database": "disconnected",
                    "detail": str(exc),
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {
                "status": "ok",
                "service": "CampusTrack API",
                "tagline": "Powering the Future of Campus.",
                "database": db_status,
                "engine": db_engine,
            },
            status=status.HTTP_200_OK,
        )


class LoginView(APIView):
    """Authenticates Admin, Faculty, or Student accounts and issues JWT tokens."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.validated_data, status=status.HTTP_200_OK)


class FacultySelfFaceEnrollView(APIView):
    """Allows an authenticated faculty member to inspect or update their enrolled face."""

    permission_classes = [IsFacultyRole]

    def get(self, request):
        from academics.models import FacultyProfile

        profile = FacultyProfile.objects.filter(user=request.user).first()
        settings_obj = SystemSettings.get_solo()
        start_time, end_time = get_faculty_shift_times(profile, settings_obj)
        return Response(
            {
                "has_face_enrolled": bool(profile and profile.has_face_enrolled),
                "face_enrolled_at": profile.face_enrolled_at if profile else None,
                "face_snapshot": profile.face_snapshot if profile else "",
                "shift_start_time": start_time.strftime("%H:%M"),
                "shift_end_time": end_time.strftime("%H:%M"),
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        from academics.models import FacultyProfile

        profile = FacultyProfile.objects.filter(user=request.user).first()
        if not profile:
            return Response(
                {"detail": "Faculty profile not found. Contact administrator."},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            descriptor = validate_face_descriptor(request.data.get("face_descriptor"))
            snapshot = validate_face_snapshot(request.data.get("face_snapshot", ""))
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        profile.face_descriptor = descriptor
        if snapshot:
            profile.face_snapshot = snapshot
        profile.face_enrolled_at = timezone.now()
        profile.save(
            update_fields=["face_descriptor", "face_snapshot", "face_enrolled_at", "updated_at"]
        )
        return Response(
            {
                "detail": "Facial profile updated successfully.",
                "has_face_enrolled": True,
                "face_enrolled_at": profile.face_enrolled_at,
                "face_snapshot": profile.face_snapshot,
            },
            status=status.HTTP_200_OK,
        )


class FacultyAttendanceStatusView(APIView):
    """Returns faculty face enrollment status, current open check-in, and today's attendance."""

    permission_classes = [IsFacultyRole]

    def get(self, request):
        from academics.models import FacultyProfile

        profile = FacultyProfile.objects.filter(user=request.user).first()
        settings_obj = SystemSettings.get_solo()
        start_time, end_time = get_faculty_shift_times(profile, settings_obj)

        active_session = (
            FacultySessionLog.objects.filter(user=request.user, logout_time__isnull=True)
            .order_by("-login_time")
            .first()
        )
        now = timezone.now()
        local_today = timezone.localtime(now).date()
        expected_logout_at = (
            active_session.expected_logout_at
            if active_session
            else compute_expected_logout_at(now, profile, settings_obj)
        )
        is_early_logout = now < expected_logout_at
        today_logs = FacultySessionLog.objects.filter(
            user=request.user, session_date=local_today
        ).order_by("-login_time")

        return Response(
            {
                "has_face_enrolled": bool(profile and profile.has_face_enrolled),
                "face_enrolled_at": profile.face_enrolled_at if profile else None,
                "face_snapshot": profile.face_snapshot if profile else "",
                "active_session_id": active_session.id if active_session else None,
                "active_session": (
                    FacultySessionLogSerializer(active_session).data
                    if active_session
                    else None
                ),
                "login_time": active_session.login_time if active_session else None,
                "expected_logout_at": expected_logout_at,
                "server_now": now,
                "is_early_logout": is_early_logout,
                "shift_start_time": start_time.strftime("%H:%M"),
                "shift_end_time": end_time.strftime("%H:%M"),
                "today_logs": FacultySessionLogSerializer(today_logs, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class FacultyFaceCheckInView(APIView):
    """Records a faculty member's facial-verified attendance check-in (login time)."""

    permission_classes = [IsFacultyRole]

    def post(self, request):
        from academics.models import FacultyProfile

        profile = FacultyProfile.objects.filter(user=request.user).first()
        if not profile:
            return Response(
                {"detail": "Faculty profile not found. Contact administrator."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if not profile.has_face_enrolled:
            return Response(
                {"detail": "Please enroll your face first before marking attendance."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing_open = FacultySessionLog.objects.filter(
            user=request.user, logout_time__isnull=True
        ).first()
        if existing_open:
            return Response(
                {"detail": "You are already checked in. Please check out first."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            descriptor = validate_face_descriptor(request.data.get("face_descriptor"))
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        settings_obj = SystemSettings.get_solo()
        matched, distance = verify_face_descriptor(
            descriptor, profile.face_descriptor, settings_obj.face_match_threshold
        )
        if not matched:
            return Response(
                {
                    "detail": (
                        f"Facial verification failed (distance {distance:.2f} > "
                        f"{settings_obj.face_match_threshold:.2f}). Check-in rejected."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        session_log = record_faculty_login_session(
            request.user, profile, face_verified=True, face_distance=distance
        )
        return Response(
            {
                "detail": "Check-in recorded successfully.",
                "session_log": FacultySessionLogSerializer(session_log).data,
            },
            status=status.HTTP_201_CREATED,
        )


class FacultyFaceCheckOutView(APIView):
    """Records a faculty member's facial-verified check-out, flagging early check-outs for Admin approval."""

    permission_classes = [IsFacultyRole]

    def post(self, request):
        from academics.models import FacultyProfile

        profile = FacultyProfile.objects.filter(user=request.user).first()
        if not profile or not profile.has_face_enrolled:
            return Response(
                {"detail": "Enrolled facial profile is required for check-out."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        active_session = (
            FacultySessionLog.objects.filter(user=request.user, logout_time__isnull=True)
            .order_by("-login_time")
            .first()
        )
        if not active_session:
            return Response(
                {"detail": "No active check-in found. Please check in first."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            descriptor = validate_face_descriptor(request.data.get("face_descriptor"))
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        settings_obj = SystemSettings.get_solo()
        matched, distance = verify_face_descriptor(
            descriptor, profile.face_descriptor, settings_obj.face_match_threshold
        )
        if not matched:
            return Response(
                {
                    "detail": (
                        f"Facial verification failed (distance {distance:.2f} > "
                        f"{settings_obj.face_match_threshold:.2f}). Check-out rejected."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        expected_logout_at = active_session.expected_logout_at
        is_early = now < expected_logout_at
        reason = (request.data.get("early_logout_reason") or "").strip()

        if is_early and len(reason) < 5:
            local_expected = timezone.localtime(expected_logout_at).strftime("%I:%M %p")
            return Response(
                {
                    "detail": (
                        f"You are checking out before your scheduled end time ({local_expected}). "
                        "Please provide a reason (at least 5 characters) for Admin approval."
                    ),
                    "early_logout_reason": [
                        "Reason is required when checking out before scheduled shift end time."
                    ],
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        active_session.logout_time = now
        active_session.logout_face_verified = True
        active_session.logout_face_distance = distance
        active_session.is_early_logout = is_early
        active_session.early_logout_reason = reason
        active_session.approval_status = (
            FacultySessionLog.ApprovalStatus.PENDING
            if is_early
            else FacultySessionLog.ApprovalStatus.APPROVED
        )
        active_session.save(
            update_fields=[
                "logout_time",
                "logout_face_verified",
                "logout_face_distance",
                "is_early_logout",
                "early_logout_reason",
                "approval_status",
                "updated_at",
            ]
        )

        msg = (
            "Early check-out recorded. Sent to Admin for attendance approval."
            if is_early
            else "Check-out recorded and approved."
        )
        return Response(
            {
                "detail": msg,
                "session_log": FacultySessionLogSerializer(active_session).data,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    """Blacklists the submitted refresh token on portal sign out (password-based auth)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return Response(
                {"detail": "Refresh token is required to log out."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
        except TokenError:
            return Response(
                {"detail": "Invalid or expired refresh token."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"detail": "Logged out successfully."}, status=status.HTTP_200_OK)


class FacultySessionLogListView(APIView):
    """Returns the authenticated faculty member's login/logout history."""

    permission_classes = [IsFacultyRole]

    def get(self, request):
        qs = FacultySessionLog.objects.filter(user=request.user).select_related(
            "faculty_profile", "faculty_profile__department", "user"
        )
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        early_only = request.query_params.get("early_only")
        if date_from:
            qs = qs.filter(session_date__gte=date_from)
        if date_to:
            qs = qs.filter(session_date__lte=date_to)
        if early_only in ("1", "true", "True"):
            qs = qs.filter(is_early_logout=True)

        serializer = FacultySessionLogSerializer(qs[:100], many=True)
        return Response({"results": serializer.data}, status=status.HTTP_200_OK)


class AdminFacultySessionLogListView(APIView):
    """Admin view of all faculty facial attendance logs, early-logout reasons, and approvals."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = FacultySessionLog.objects.select_related(
            "faculty_profile", "faculty_profile__department", "user", "approved_by"
        ).all()

        department_id = request.query_params.get("department")
        faculty_id = request.query_params.get("faculty")
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        early_only = request.query_params.get("early_only")
        status_filter = request.query_params.get("status")
        approval_filter = request.query_params.get("approval_status")
        search = (request.query_params.get("search") or "").strip()

        if department_id:
            qs = qs.filter(faculty_profile__department_id=department_id)
        if faculty_id:
            qs = qs.filter(faculty_profile_id=faculty_id)
        if date_from:
            qs = qs.filter(session_date__gte=date_from)
        if date_to:
            qs = qs.filter(session_date__lte=date_to)
        if early_only in ("1", "true", "True"):
            qs = qs.filter(is_early_logout=True)
        if status_filter == FacultySessionLog.SessionStatus.ACTIVE:
            qs = qs.filter(logout_time__isnull=True)
        elif status_filter == FacultySessionLog.SessionStatus.EARLY_LOGOUT:
            qs = qs.filter(logout_time__isnull=False, is_early_logout=True)
        elif status_filter == FacultySessionLog.SessionStatus.COMPLETED:
            qs = qs.filter(logout_time__isnull=False, is_early_logout=False)
        if approval_filter in (
            FacultySessionLog.ApprovalStatus.PENDING,
            FacultySessionLog.ApprovalStatus.APPROVED,
            FacultySessionLog.ApprovalStatus.REJECTED,
            FacultySessionLog.ApprovalStatus.NOT_APPLICABLE,
        ):
            qs = qs.filter(approval_status=approval_filter)
        if search:
            qs = qs.filter(
                Q(user__username__icontains=search)
                | Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(faculty_profile__employee_id__icontains=search)
                | Q(early_logout_reason__icontains=search)
            )

        summary = {
            "total_logs": qs.count(),
            "active_now": qs.filter(logout_time__isnull=True).count(),
            "early_logouts": qs.filter(is_early_logout=True).count(),
            "completed_on_time": qs.filter(
                logout_time__isnull=False, is_early_logout=False
            ).count(),
            "pending_approvals": qs.filter(
                approval_status=FacultySessionLog.ApprovalStatus.PENDING
            ).count(),
            "approved_early": qs.filter(
                is_early_logout=True,
                approval_status=FacultySessionLog.ApprovalStatus.APPROVED,
            ).count(),
            "rejected_early": qs.filter(
                is_early_logout=True,
                approval_status=FacultySessionLog.ApprovalStatus.REJECTED,
            ).count(),
            "face_verified_logins": qs.filter(login_face_verified=True).count(),
        }
        serializer = FacultySessionLogSerializer(qs[:200], many=True)
        return Response(
            {"summary": summary, "results": serializer.data},
            status=status.HTTP_200_OK,
        )


class AdminFacultySessionReviewView(APIView):
    """Allows Admin to approve or reject faculty attendance when they checked out early."""

    permission_classes = [IsAdminRole]

    def post(self, request, log_id: int):
        session_log = (
            FacultySessionLog.objects.select_related(
                "faculty_profile", "faculty_profile__department", "user", "approved_by"
            )
            .filter(pk=log_id)
            .first()
        )
        if not session_log:
            return Response(
                {"detail": "Faculty attendance record not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if session_log.logout_time is None:
            return Response(
                {"detail": "Cannot review an active session before the faculty member checks out."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not session_log.is_early_logout:
            return Response(
                {"detail": "Only early check-out attendance requires admin approval."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        action_val = (request.data.get("action") or "").strip().upper()
        remarks = (request.data.get("remarks") or "").strip()

        if action_val not in ("APPROVE", "REJECT"):
            return Response(
                {"detail": "Action must be APPROVE or REJECT."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if action_val == "REJECT" and not remarks:
            return Response(
                {"remarks": ["Please provide remarks when rejecting an early check-out."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        session_log.approval_status = (
            FacultySessionLog.ApprovalStatus.APPROVED
            if action_val == "APPROVE"
            else FacultySessionLog.ApprovalStatus.REJECTED
        )
        session_log.approved_by = request.user
        session_log.approval_remarks = remarks
        session_log.reviewed_at = timezone.now()
        session_log.save(
            update_fields=[
                "approval_status",
                "approved_by",
                "approval_remarks",
                "reviewed_at",
                "updated_at",
            ]
        )

        return Response(
            {
                "detail": f"Faculty attendance {action_val.lower()}d successfully.",
                "session_log": FacultySessionLogSerializer(session_log).data,
            },
            status=status.HTTP_200_OK,
        )


class MeView(APIView):
    """Retrieve or update the currently authenticated user's profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(
            request.user, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)


class ChangePasswordView(APIView):
    """Allows the authenticated user to change their password."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            {"detail": "Password updated successfully."}, status=status.HTTP_200_OK
        )


class SystemSettingsView(APIView):
    """Retrieve or update institution-wide settings (Admin only for writes)."""

    def get_permissions(self):
        if self.request.method in ("PUT", "PATCH"):
            return [IsAdminRole()]
        return [IsAuthenticated()]

    def get(self, request):
        settings_obj = SystemSettings.get_solo()
        return Response(SystemSettingsSerializer(settings_obj).data, status=status.HTTP_200_OK)

    def patch(self, request):
        settings_obj = SystemSettings.get_solo()
        serializer = SystemSettingsSerializer(
            settings_obj, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save(updated_by=request.user)
        return Response(serializer.data, status=status.HTTP_200_OK)


class AdminDashboardOverviewView(APIView):
    """Live overview metrics and academic breakdown for the Admin dashboard."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        from academics.models import (
            AcademicYear,
            Course,
            Department,
            FacultyAllocation,
            FacultyProfile,
            Section,
            StudentProfile,
            Subject,
        )

        role_counts = dict(
            User.objects.values_list("role").annotate(total=Count("id"))
        )
        settings_obj = SystemSettings.get_solo()
        current_year = AcademicYear.objects.filter(is_current=True).first()
        department_breakdown = list(
            Department.objects.annotate(
                students_total=Count("students", distinct=True),
                faculty_total=Count("faculty_members", distinct=True),
                courses_total=Count("courses", distinct=True),
            ).values("id", "code", "name", "students_total", "faculty_total", "courses_total")
        )

        return Response(
            {
                "role": "ADMIN",
                "user": UserSerializer(request.user).data,
                "settings": SystemSettingsSerializer(settings_obj).data,
                "current_academic_year": current_year.name if current_year else None,
                "metrics": {
                    "total_users": User.objects.count(),
                    "active_users": User.objects.filter(is_active=True).count(),
                    "admin_count": role_counts.get(User.Role.ADMIN, 0),
                    "faculty_count": FacultyProfile.objects.count(),
                    "student_count": StudentProfile.objects.count(),
                    "departments_count": Department.objects.count(),
                    "courses_count": Course.objects.count(),
                    "sections_count": Section.objects.count(),
                    "subjects_count": Subject.objects.count(),
                    "allocations_count": FacultyAllocation.objects.count(),
                },
                "department_breakdown": department_breakdown,
                "phase_status": {
                    "current_phase": 2,
                    "label": "Admin Academic Structure & Allocations",
                    "next_phase": "Faculty Allocations & Manual Attendance (Phase 3)",
                },
            },
            status=status.HTTP_200_OK,
        )


class FacultyDashboardOverviewView(APIView):
    """Live overview metrics for the Faculty dashboard."""

    permission_classes = [IsFacultyRole]

    def get(self, request):
        from academics.models import FacultyAllocation, FacultyProfile
        from attendance.models import AttendanceSession, CorrectionRequest

        settings_obj = SystemSettings.get_solo()
        faculty_profile = FacultyProfile.objects.filter(user=request.user).first()

        if not faculty_profile:
            return Response(
                {
                    "role": "FACULTY",
                    "user": UserSerializer(request.user).data,
                    "settings": SystemSettingsSerializer(settings_obj).data,
                    "faculty_profile": None,
                    "metrics": {
                        "assigned_subjects": 0,
                        "assigned_sections": 0,
                        "pending_corrections": 0,
                        "sessions_marked": 0,
                    },
                    "recent_sessions": [],
                    "phase_status": {
                        "current_phase": 3,
                        "label": "Faculty Attendance & Correction Workflows",
                        "next_phase": "Student Attendance Analytics (Phase 4)",
                    },
                },
                status=status.HTTP_200_OK,
            )

        allocations = FacultyAllocation.objects.filter(
            faculty=faculty_profile, is_active=True
        ).select_related("subject", "section", "section__semester", "section__semester__course")

        sessions_qs = AttendanceSession.objects.filter(
            allocation__faculty=faculty_profile
        ).select_related("allocation__subject", "allocation__section")

        pending_corrections = CorrectionRequest.objects.filter(
            record__session__allocation__faculty=faculty_profile,
            status=CorrectionRequest.RequestStatus.PENDING,
        ).count()

        recent_sessions = [
            {
                "id": s.id,
                "date": s.date,
                "time_display": s.time_display,
                "period_label": s.period_label,
                "subject_code": s.allocation.subject.code,
                "subject_name": s.allocation.subject.name,
                "section_name": s.allocation.section.name,
                "topic": s.topic,
            }
            for s in sessions_qs[:5]
        ]

        active_session = (
            FacultySessionLog.objects.filter(user=request.user, logout_time__isnull=True)
            .order_by("-login_time")
            .first()
        )
        start_time, end_time = get_faculty_shift_times(faculty_profile, settings_obj)

        return Response(
            {
                "role": "FACULTY",
                "user": UserSerializer(request.user).data,
                "settings": SystemSettingsSerializer(settings_obj).data,
                "faculty_profile": {
                    "employee_id": faculty_profile.employee_id,
                    "department_code": faculty_profile.department.code,
                    "department_name": faculty_profile.department.name,
                    "designation": faculty_profile.designation,
                    "has_face_enrolled": faculty_profile.has_face_enrolled,
                    "shift_start_time": start_time.strftime("%H:%M"),
                    "shift_end_time": end_time.strftime("%H:%M"),
                },
                "active_session": (
                    FacultySessionLogSerializer(active_session).data
                    if active_session
                    else None
                ),
                "metrics": {
                    "assigned_subjects": allocations.values("subject_id").distinct().count(),
                    "assigned_sections": allocations.values("section_id").distinct().count(),
                    "pending_corrections": pending_corrections,
                    "sessions_marked": sessions_qs.count(),
                },
                "recent_sessions": recent_sessions,
                "phase_status": {
                    "current_phase": 3,
                    "label": "Faculty Attendance & Correction Workflows",
                    "next_phase": "Student Attendance Analytics (Phase 4)",
                },
            },
            status=status.HTTP_200_OK,
        )


class StudentDashboardOverviewView(APIView):
    """Live attendance summary, shortage warnings, and profile for the Student dashboard."""

    permission_classes = [IsStudentRole]

    def get(self, request):
        from academics.models import StudentProfile
        from attendance.models import CorrectionRequest
        from attendance.services import build_student_attendance_summary

        settings_obj = SystemSettings.get_solo()
        student_profile = (
            StudentProfile.objects.filter(user=request.user)
            .select_related(
                "department",
                "course",
                "section",
                "section__semester",
                "section__semester__academic_year",
            )
            .first()
        )

        if not student_profile:
            return Response(
                {
                    "role": "STUDENT",
                    "user": UserSerializer(request.user).data,
                    "settings": SystemSettingsSerializer(settings_obj).data,
                    "student_profile": None,
                    "metrics": {
                        "attendance_threshold": settings_obj.attendance_threshold,
                        "overall_percentage": None,
                        "enrolled_subjects": 0,
                        "pending_requests": 0,
                    },
                    "overall": None,
                    "subjects": [],
                    "shortage_subjects": [],
                    "phase_status": {
                        "current_phase": 4,
                        "label": "Student Attendance & Shortage Analytics",
                        "next_phase": "Reports, Monitoring & Exports (Phase 5)",
                    },
                },
                status=status.HTTP_200_OK,
            )

        summary = build_student_attendance_summary(
            student_profile, threshold=settings_obj.attendance_threshold
        )
        pending_requests = CorrectionRequest.objects.filter(
            student=student_profile,
            status=CorrectionRequest.RequestStatus.PENDING,
        ).count()

        return Response(
            {
                "role": "STUDENT",
                "user": UserSerializer(request.user).data,
                "settings": SystemSettingsSerializer(settings_obj).data,
                "student_profile": {
                    "registration_number": student_profile.registration_number,
                    "roll_number": student_profile.roll_number,
                    "department_code": student_profile.department.code,
                    "course_code": student_profile.course.code,
                    "course_name": student_profile.course.name,
                    "semester_number": student_profile.section.semester.number,
                    "section_name": student_profile.section.name,
                    "academic_year_name": student_profile.section.semester.academic_year.name,
                    "enrolled_courses": student_profile.get_enrolled_items(),
                },
                "metrics": {
                    "attendance_threshold": settings_obj.attendance_threshold,
                    "overall_percentage": summary["overall"]["percentage"],
                    "enrolled_subjects": len(summary["subjects"]),
                    "pending_requests": pending_requests,
                },
                "overall": summary["overall"],
                "subjects": summary["subjects"],
                "shortage_subjects": summary["shortage_subjects"],
                "phase_status": {
                    "current_phase": 4,
                    "label": "Student Attendance & Shortage Analytics",
                    "next_phase": "Reports, Monitoring & Exports (Phase 5)",
                },
            },
            status=status.HTTP_200_OK,
        )
