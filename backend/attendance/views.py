"""API views for Faculty allocations, manual attendance marking, history, and correction review."""

from django.conf import settings
from django.db.models import Count, Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from academics.models import Department, FacultyAllocation, FacultyProfile, StudentProfile
from accounts.models import SystemSettings, User
from accounts.permissions import IsAdminRole, IsFacultyRole, IsStudentRole
from .models import AttendanceAuditLog, AttendanceRecord, AttendanceSession, CorrectionRequest
from .reports import generate_excel_report, generate_pdf_report
from .serializers import (
    AttendanceAuditLogSerializer,
    AttendanceRecordDetailSerializer,
    AttendanceSessionCreateSerializer,
    AttendanceSessionListSerializer,
    AttendanceSessionUpdateSerializer,
    CorrectionReviewInputSerializer,
    FacultyAllocationSummarySerializer,
    FacultyCorrectionRequestSerializer,
    SectionStudentRosterSerializer,
    StudentAttendanceHistorySerializer,
    StudentCorrectionCreateSerializer,
    StudentCorrectionRequestSerializer,
)
from .services import (
    build_student_attendance_summary,
    build_student_roster_attendance_rows,
    calculate_attendance_stats,
)
from .telegram_service import verify_student_telegram_link


class AttendancePagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 200


def get_faculty_profile_or_none(user):
    return FacultyProfile.objects.filter(user=user).select_related("department").first()


def annotate_session_counts(qs):
    return qs.annotate(
        present_count=Count(
            "records", filter=Q(records__status=AttendanceRecord.Status.PRESENT)
        ),
        absent_count=Count(
            "records", filter=Q(records__status=AttendanceRecord.Status.ABSENT)
        ),
        on_duty_count=Count(
            "records", filter=Q(records__status=AttendanceRecord.Status.ON_DUTY)
        ),
        total_count=Count("records"),
    ).order_by("-date", "-start_time", "-created_at")


class FacultyAllocationsListView(APIView):
    """Lists active subject/section allocations for the logged-in faculty member."""

    permission_classes = [IsFacultyRole]

    def get(self, request):
        profile = get_faculty_profile_or_none(request.user)
        if not profile:
            return Response({"results": []}, status=status.HTTP_200_OK)

        allocations = FacultyAllocation.objects.filter(
            faculty=profile, is_active=True
        ).select_related(
            "subject",
            "section",
            "section__semester",
            "section__semester__course",
            "section__semester__academic_year",
        )
        serializer = FacultyAllocationSummarySerializer(allocations, many=True)
        return Response({"results": serializer.data}, status=status.HTTP_200_OK)


class FacultyAllocationStudentsView(APIView):
    """Lists students enrolled in the allocation's section with search by name or reg number."""

    permission_classes = [IsFacultyRole]

    def get(self, request, allocation_id):
        profile = get_faculty_profile_or_none(request.user)
        if not profile:
            return Response(
                {"detail": "Faculty profile is not configured for your account."},
                status=status.HTTP_404_NOT_FOUND,
            )

        allocation = get_object_or_404(
            FacultyAllocation.objects.select_related("section", "subject"),
            pk=allocation_id,
            faculty=profile,
        )

        students = (
            StudentProfile.objects.filter(
                Q(section=allocation.section) | Q(enrolled_sections=allocation.section),
                is_active=True,
            )
            .select_related("user")
            .distinct()
        )

        search = (request.query_params.get("search") or "").strip()
        if search:
            students = students.filter(
                Q(registration_number__icontains=search)
                | Q(roll_number__icontains=search)
                | Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(user__username__icontains=search)
            )

        return Response(
            {
                "allocation": FacultyAllocationSummarySerializer(allocation).data,
                "students": SectionStudentRosterSerializer(students, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class FacultySessionListCreateView(APIView):
    """List past attendance sessions or manually record a new attendance session."""

    permission_classes = [IsFacultyRole]

    def get(self, request):
        profile = get_faculty_profile_or_none(request.user)
        if not profile:
            return Response(
                {"count": 0, "next": None, "previous": None, "results": []},
                status=status.HTTP_200_OK,
            )

        qs = annotate_session_counts(
            AttendanceSession.objects.filter(
                allocation__faculty=profile
            ).select_related(
                "allocation",
                "allocation__subject",
                "allocation__section",
                "allocation__section__semester",
                "allocation__section__semester__course",
                "allocation__faculty__user",
            )
        )

        allocation_id = request.query_params.get("allocation")
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        search = (request.query_params.get("search") or "").strip()

        if allocation_id:
            qs = qs.filter(allocation_id=allocation_id)
        if date_from:
            qs = qs.filter(date__gte=date_from)
        if date_to:
            qs = qs.filter(date__lte=date_to)
        if search:
            qs = qs.filter(
                Q(allocation__subject__code__icontains=search)
                | Q(allocation__subject__name__icontains=search)
                | Q(topic__icontains=search)
                | Q(period_label__icontains=search)
            )

        paginator = AttendancePagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = AttendanceSessionListSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    def post(self, request):
        serializer = AttendanceSessionCreateSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        session = serializer.save()
        annotated = annotate_session_counts(
            AttendanceSession.objects.filter(pk=session.pk).select_related(
                "allocation",
                "allocation__subject",
                "allocation__section",
                "allocation__section__semester",
                "allocation__section__semester__course",
                "allocation__faculty__user",
            )
        ).first()
        return Response(
            AttendanceSessionListSerializer(annotated).data,
            status=status.HTTP_201_CREATED,
        )


class FacultySessionDetailView(APIView):
    """Retrieve or update a specific attendance session along with its audit trail."""

    permission_classes = [IsFacultyRole]

    def _get_session(self, request, session_id):
        profile = get_faculty_profile_or_none(request.user)
        if not profile:
            return None
        return get_object_or_404(
            annotate_session_counts(
                AttendanceSession.objects.select_related(
                    "allocation",
                    "allocation__subject",
                    "allocation__section",
                    "allocation__section__semester",
                    "allocation__section__semester__course",
                    "allocation__faculty__user",
                )
            ),
            pk=session_id,
            allocation__faculty=profile,
        )

    def get(self, request, session_id):
        session = self._get_session(request, session_id)
        if session is None:
            return Response(
                {"detail": "Faculty profile is not configured."},
                status=status.HTTP_404_NOT_FOUND,
            )

        records = session.records.select_related("student", "student__user").all()
        search = (request.query_params.get("search") or "").strip()
        if search:
            records = records.filter(
                Q(student__registration_number__icontains=search)
                | Q(student__user__first_name__icontains=search)
                | Q(student__user__last_name__icontains=search)
            )

        audit_logs = AttendanceAuditLog.objects.filter(
            record__session=session
        ).select_related("record__student__user", "changed_by")[:50]

        return Response(
            {
                "session": AttendanceSessionListSerializer(session).data,
                "records": AttendanceRecordDetailSerializer(records, many=True).data,
                "audit_logs": AttendanceAuditLogSerializer(audit_logs, many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    def patch(self, request, session_id):
        session = self._get_session(request, session_id)
        if session is None:
            return Response(
                {"detail": "Faculty profile is not configured."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = AttendanceSessionUpdateSerializer(
            instance=session, data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()

        refreshed = self._get_session(request, session_id)
        records = refreshed.records.select_related("student", "student__user").all()
        audit_logs = AttendanceAuditLog.objects.filter(
            record__session=refreshed
        ).select_related("record__student__user", "changed_by")[:50]

        return Response(
            {
                "session": AttendanceSessionListSerializer(refreshed).data,
                "records": AttendanceRecordDetailSerializer(records, many=True).data,
                "audit_logs": AttendanceAuditLogSerializer(audit_logs, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class FacultyCorrectionRequestListView(APIView):
    """Lists student correction requests for sessions owned by the logged-in faculty."""

    permission_classes = [IsFacultyRole]

    def get(self, request):
        profile = get_faculty_profile_or_none(request.user)
        if not profile:
            return Response(
                {"count": 0, "next": None, "previous": None, "results": []},
                status=status.HTTP_200_OK,
            )

        qs = CorrectionRequest.objects.filter(
            record__session__allocation__faculty=profile
        ).select_related(
            "student__user",
            "record",
            "record__session",
            "record__session__allocation__subject",
            "record__session__allocation__section",
            "reviewed_by",
        )

        req_status = request.query_params.get("status")
        search = (request.query_params.get("search") or "").strip()
        if req_status:
            qs = qs.filter(status=req_status)
        if search:
            qs = qs.filter(
                Q(student__registration_number__icontains=search)
                | Q(student__user__first_name__icontains=search)
                | Q(student__user__last_name__icontains=search)
                | Q(record__session__allocation__subject__code__icontains=search)
            )

        paginator = AttendancePagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = FacultyCorrectionRequestSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class FacultyCorrectionReviewView(APIView):
    """Approve or reject a pending student attendance correction request."""

    permission_classes = [IsFacultyRole]

    def post(self, request, request_id):
        profile = get_faculty_profile_or_none(request.user)
        if not profile:
            return Response(
                {"detail": "Faculty profile is not configured."},
                status=status.HTTP_404_NOT_FOUND,
            )

        correction = get_object_or_404(
            CorrectionRequest.objects.select_related(
                "record",
                "record__session__allocation",
                "student__user",
            ),
            pk=request_id,
            record__session__allocation__faculty=profile,
        )

        serializer = CorrectionReviewInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = serializer.apply_review(correction, request.user)
        return Response(
            FacultyCorrectionRequestSerializer(updated).data,
            status=status.HTTP_200_OK,
        )


def get_student_profile_or_none(user):
    return (
        StudentProfile.objects.filter(user=user)
        .select_related("department", "course", "section", "section__semester")
        .first()
    )


class StudentAttendanceSummaryView(APIView):
    """Returns overall and subject-wise attendance breakdown with shortage predictions."""

    permission_classes = [IsStudentRole]

    def get(self, request):
        profile = get_student_profile_or_none(request.user)
        if not profile:
            return Response(
                {"detail": "Student profile is not configured for your account."},
                status=status.HTTP_404_NOT_FOUND,
            )
        threshold = SystemSettings.get_solo().attendance_threshold
        summary = build_student_attendance_summary(profile, threshold=threshold)
        return Response(summary, status=status.HTTP_200_OK)


class StudentAttendanceHistoryView(APIView):
    """Paginated chronological attendance records for the logged-in student."""

    permission_classes = [IsStudentRole]

    def get(self, request):
        profile = get_student_profile_or_none(request.user)
        if not profile:
            return Response(
                {"count": 0, "next": None, "previous": None, "results": []},
                status=status.HTTP_200_OK,
            )

        qs = (
            AttendanceRecord.objects.filter(student=profile)
            .select_related(
                "session",
                "session__allocation__subject",
                "session__allocation__faculty__user",
            )
            .prefetch_related("correction_requests")
            .order_by("-session__date", "-session__created_at")
        )

        subject_id = request.query_params.get("subject")
        rec_status = request.query_params.get("status")
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        search = (request.query_params.get("search") or "").strip()

        if subject_id:
            qs = qs.filter(session__allocation__subject_id=subject_id)
        if rec_status:
            qs = qs.filter(status=rec_status)
        if date_from:
            qs = qs.filter(session__date__gte=date_from)
        if date_to:
            qs = qs.filter(session__date__lte=date_to)
        if search:
            qs = qs.filter(
                Q(session__allocation__subject__code__icontains=search)
                | Q(session__allocation__subject__name__icontains=search)
                | Q(session__topic__icontains=search)
            )

        paginator = AttendancePagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = StudentAttendanceHistorySerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class StudentCorrectionRequestListCreateView(APIView):
    """List or submit attendance correction requests for the logged-in student."""

    permission_classes = [IsStudentRole]

    def get(self, request):
        profile = get_student_profile_or_none(request.user)
        if not profile:
            return Response(
                {"count": 0, "next": None, "previous": None, "results": []},
                status=status.HTTP_200_OK,
            )

        qs = CorrectionRequest.objects.filter(student=profile).select_related(
            "record",
            "record__session",
            "record__session__allocation__subject",
            "record__session__allocation__faculty__user",
            "reviewed_by",
        )
        req_status = request.query_params.get("status")
        if req_status:
            qs = qs.filter(status=req_status)

        paginator = AttendancePagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = StudentCorrectionRequestSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    def post(self, request):
        profile = get_student_profile_or_none(request.user)
        if not profile:
            return Response(
                {"detail": "Student profile is not configured for your account."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = StudentCorrectionCreateSerializer(
            data=request.data, context={"student_profile": profile}
        )
        serializer.is_valid(raise_exception=True)
        created = serializer.save()
        return Response(
            StudentCorrectionRequestSerializer(created).data,
            status=status.HTTP_201_CREATED,
        )


def _export_http_response(
    export_format: str,
    filename_base: str,
    title: str,
    subtitle: str,
    headers: list[str],
    rows: list[list],
    summary_items: list[tuple[str, str]] | None = None,
) -> HttpResponse:
    fmt = (export_format or "pdf").strip().lower()
    if fmt in ("xlsx", "excel"):
        content = generate_excel_report(
            title=title,
            sheet_name=filename_base,
            headers=headers,
            rows=rows,
            summary_items=summary_items,
        )
        resp = HttpResponse(
            content,
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        resp["Content-Disposition"] = f'attachment; filename="{filename_base}.xlsx"'
        return resp

    content = generate_pdf_report(
        title=title,
        subtitle=subtitle,
        headers=headers,
        rows=rows,
        summary_items=summary_items,
    )
    resp = HttpResponse(content, content_type="application/pdf")
    resp["Content-Disposition"] = f'attachment; filename="{filename_base}.pdf"'
    return resp


def _filter_admin_students_and_records(request):
    dept_id = request.query_params.get("department")
    course_id = request.query_params.get("course")
    section_id = request.query_params.get("section")
    date_from = request.query_params.get("date_from")
    date_to = request.query_params.get("date_to")

    students = StudentProfile.objects.filter(is_active=True)
    records = AttendanceRecord.objects.all()

    if dept_id:
        students = students.filter(department_id=dept_id)
        records = records.filter(student__department_id=dept_id)
    if course_id:
        students = students.filter(
            Q(course_id=course_id) | Q(enrolled_courses__id=course_id)
        ).distinct()
        records = records.filter(session__allocation__section__semester__course_id=course_id)
    if section_id:
        students = students.filter(
            Q(section_id=section_id) | Q(enrolled_sections__id=section_id)
        ).distinct()
        records = records.filter(session__allocation__section_id=section_id)
    if date_from:
        records = records.filter(session__date__gte=date_from)
    if date_to:
        records = records.filter(session__date__lte=date_to)

    return students, records


class AdminAttendanceMonitorView(APIView):
    """Institution-wide session monitoring and modification audit trail for Admin."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        sessions_qs = annotate_session_counts(
            AttendanceSession.objects.select_related(
                "allocation",
                "allocation__subject",
                "allocation__section",
                "allocation__section__semester",
                "allocation__section__semester__course",
                "allocation__faculty__user",
            )
        )

        dept_id = request.query_params.get("department")
        course_id = request.query_params.get("course")
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        search = (request.query_params.get("search") or "").strip()

        if dept_id:
            sessions_qs = sessions_qs.filter(allocation__subject__department_id=dept_id)
        if course_id:
            sessions_qs = sessions_qs.filter(allocation__section__semester__course_id=course_id)
        if date_from:
            sessions_qs = sessions_qs.filter(date__gte=date_from)
        if date_to:
            sessions_qs = sessions_qs.filter(date__lte=date_to)
        if search:
            sessions_qs = sessions_qs.filter(
                Q(allocation__subject__code__icontains=search)
                | Q(allocation__subject__name__icontains=search)
                | Q(allocation__faculty__user__first_name__icontains=search)
                | Q(allocation__faculty__user__last_name__icontains=search)
            )

        paginator = AttendancePagination()
        page = paginator.paginate_queryset(sessions_qs, request)

        audit_logs = AttendanceAuditLog.objects.select_related(
            "record__student__user",
            "changed_by",
        )[:40]

        return Response(
            {
                "count": paginator.page.paginator.count,
                "results": AttendanceSessionListSerializer(page, many=True).data,
                "audit_logs": AttendanceAuditLogSerializer(audit_logs, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class AdminAnalyticsView(APIView):
    """Institution-wide attendance distribution, department rates, and shortage watchlist."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        threshold = SystemSettings.get_solo().attendance_threshold
        students_qs, records_qs = _filter_admin_students_and_records(request)

        agg = records_qs.aggregate(
            present=Count("id", filter=Q(status=AttendanceRecord.Status.PRESENT)),
            absent=Count("id", filter=Q(status=AttendanceRecord.Status.ABSENT)),
            on_duty=Count("id", filter=Q(status=AttendanceRecord.Status.ON_DUTY)),
        )
        overall = calculate_attendance_stats(
            agg["present"], agg["absent"], agg["on_duty"], threshold=threshold
        )

        dept_stats = []
        for dept in Department.objects.all():
            dept_rec = records_qs.filter(student__department=dept).aggregate(
                present=Count("id", filter=Q(status=AttendanceRecord.Status.PRESENT)),
                absent=Count("id", filter=Q(status=AttendanceRecord.Status.ABSENT)),
                on_duty=Count("id", filter=Q(status=AttendanceRecord.Status.ON_DUTY)),
            )
            st = calculate_attendance_stats(
                dept_rec["present"], dept_rec["absent"], dept_rec["on_duty"], threshold=threshold
            )
            dept_stats.append(
                {
                    "id": dept.id,
                    "code": dept.code,
                    "name": dept.name,
                    **st,
                }
            )

        roster_rows = build_student_roster_attendance_rows(
            students_qs, records_qs, threshold=threshold
        )
        shortage_students = [
            r for r in roster_rows if r["total"] > 0 and not r["is_eligible"]
        ]
        shortage_students.sort(key=lambda r: r["percentage"] or 0)

        pending_corrections = CorrectionRequest.objects.filter(
            status=CorrectionRequest.RequestStatus.PENDING
        ).count()

        return Response(
            {
                "threshold": threshold,
                "overall": overall,
                "department_attendance": dept_stats,
                "shortage_students": shortage_students,
                "pending_corrections": pending_corrections,
                "total_students_evaluated": len(roster_rows),
            },
            status=status.HTTP_200_OK,
        )


class AdminReportExportView(APIView):
    """Exports institution-wide or filtered student attendance report as PDF or Excel."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        settings_obj = SystemSettings.get_solo()
        threshold = settings_obj.attendance_threshold
        students_qs, records_qs = _filter_admin_students_and_records(request)
        roster_rows = build_student_roster_attendance_rows(
            students_qs, records_qs, threshold=threshold
        )

        headers = [
            "Reg. No",
            "Student Name",
            "Dept",
            "Course & Sec",
            "Present",
            "Absent",
            "On Duty",
            "Total",
            "Attendance %",
            "Eligibility",
        ]
        table_rows = [
            [
                r["registration_number"],
                r["full_name"],
                r["department_code"],
                f"{r['course_code']} S{r['semester_number']}-{r['section_name']}",
                r["present"],
                r["absent"],
                r["on_duty"],
                r["total"],
                f"{r['percentage']}%" if r["percentage"] is not None else "N/A",
                "Eligible" if r["is_eligible"] else f"Shortage (Need {r['classes_needed']})",
            ]
            for r in roster_rows
        ]
        shortage_count = sum(1 for r in roster_rows if r["total"] > 0 and not r["is_eligible"])
        return _export_http_response(
            export_format=request.query_params.get("export_format", "pdf"),
            filename_base="campustrack_admin_attendance_report",
            title="Institution Attendance Report",
            subtitle=f"{settings_obj.institution_name} (Threshold: {threshold}%)",
            headers=headers,
            rows=table_rows,
            summary_items=[
                ("Students", str(len(roster_rows))),
                ("Threshold", f"{threshold}%"),
                ("Shortage Cases", str(shortage_count)),
            ],
        )


def _faculty_report_context(request):
    profile = get_faculty_profile_or_none(request.user)
    if not profile:
        return None, None, None, []

    allocation_id = request.query_params.get("allocation")
    date_from = request.query_params.get("date_from")
    date_to = request.query_params.get("date_to")

    allocations = FacultyAllocation.objects.filter(
        faculty=profile, is_active=True
    ).select_related("subject", "section", "section__semester", "section__semester__course")

    if allocation_id:
        alloc = get_object_or_404(allocations, pk=allocation_id)
    else:
        alloc = allocations.first()

    if not alloc:
        return profile, None, None, []

    students_qs = StudentProfile.objects.filter(
        Q(section=alloc.section) | Q(enrolled_sections=alloc.section),
        is_active=True,
    ).distinct()
    records_qs = AttendanceRecord.objects.filter(session__allocation=alloc)
    if date_from:
        records_qs = records_qs.filter(session__date__gte=date_from)
    if date_to:
        records_qs = records_qs.filter(session__date__lte=date_to)

    threshold = SystemSettings.get_solo().attendance_threshold
    rows = build_student_roster_attendance_rows(students_qs, records_qs, threshold=threshold)
    return profile, alloc, threshold, rows


class FacultyReportSummaryView(APIView):
    """Returns student-wise attendance summary for a faculty member's allocated class."""

    permission_classes = [IsFacultyRole]

    def get(self, request):
        profile, alloc, threshold, rows = _faculty_report_context(request)
        if not profile or not alloc:
            return Response(
                {"allocation": None, "threshold": SystemSettings.get_solo().attendance_threshold, "rows": []},
                status=status.HTTP_200_OK,
            )

        return Response(
            {
                "allocation": FacultyAllocationSummarySerializer(alloc).data,
                "threshold": threshold,
                "rows": rows,
            },
            status=status.HTTP_200_OK,
        )


class FacultyReportExportView(APIView):
    """Exports subject/section attendance summary as PDF or Excel for Faculty."""

    permission_classes = [IsFacultyRole]

    def get(self, request):
        profile, alloc, threshold, rows = _faculty_report_context(request)
        if not profile or not alloc:
            return Response(
                {"detail": "No active allocation found to generate report."},
                status=status.HTTP_404_NOT_FOUND,
            )

        headers = [
            "Reg. No",
            "Student Name",
            "Present",
            "Absent",
            "On Duty",
            "Total",
            "Attendance %",
            "Status",
        ]
        table_rows = [
            [
                r["registration_number"],
                r["full_name"],
                r["present"],
                r["absent"],
                r["on_duty"],
                r["total"],
                f"{r['percentage']}%" if r["percentage"] is not None else "N/A",
                "Eligible" if r["is_eligible"] else f"Shortage (Need {r['classes_needed']})",
            ]
            for r in rows
        ]
        return _export_http_response(
            export_format=request.query_params.get("export_format", "pdf"),
            filename_base=f"campustrack_{alloc.subject.code}_sec_{alloc.section.name}",
            title=f"{alloc.subject.code} - {alloc.subject.name}",
            subtitle=(
                f"Faculty: {request.user.full_name} | "
                f"{alloc.section.semester.course.code} Sem {alloc.section.semester.number} "
                f"Sec {alloc.section.name}"
            ),
            headers=headers,
            rows=table_rows,
            summary_items=[
                ("Students", str(len(rows))),
                ("Threshold", f"{threshold}%"),
            ],
        )


class StudentReportExportView(APIView):
    """Exports the logged-in student's official attendance report as PDF or Excel."""

    permission_classes = [IsStudentRole]

    def get(self, request):
        profile = get_student_profile_or_none(request.user)
        if not profile:
            return Response(
                {"detail": "Student profile is not configured."},
                status=status.HTTP_404_NOT_FOUND,
            )

        threshold = SystemSettings.get_solo().attendance_threshold
        summary = build_student_attendance_summary(profile, threshold=threshold)
        overall = summary["overall"]

        headers = [
            "Subject Code",
            "Subject Name",
            "Faculty",
            "Present",
            "Absent",
            "On Duty",
            "Total",
            "Attendance %",
            "Eligibility",
        ]
        table_rows = [
            [
                s["subject_code"],
                s["subject_name"],
                s["faculty_name"],
                s["present"],
                s["absent"],
                s["on_duty"],
                s["total"],
                f"{s['percentage']}%" if s["percentage"] is not None else "N/A",
                "Eligible" if s["is_eligible"] else f"Need {s['classes_needed']} classes",
            ]
            for s in summary["subjects"]
        ]

        overall_str = f"{overall['percentage']}%" if overall["percentage"] is not None else "N/A"
        enrolled_labels = ", ".join(
            item["label"] for item in profile.get_enrolled_items()
        ) or f"{profile.course.code} Sem {profile.section.semester.number} Sec {profile.section.name}"
        return _export_http_response(
            export_format=request.query_params.get("export_format", "pdf"),
            filename_base=f"campustrack_{profile.registration_number}_attendance",
            title=f"Student Attendance Report — {request.user.full_name}",
            subtitle=f"Reg No: {profile.registration_number} | {enrolled_labels}",
            headers=headers,
            rows=table_rows,
            summary_items=[
                ("Overall", overall_str),
                ("Attended", f"{overall['attended']}/{overall['total']}"),
                ("Threshold", f"{threshold}%"),
            ],
        )


class NotificationsView(APIView):
    """Role-specific live notifications derived directly from PostgreSQL state."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        items = []
        threshold = SystemSettings.get_solo().attendance_threshold

        if request.user.role == User.Role.ADMIN:
            from accounts.models import FacultySessionLog

            pending_reqs = CorrectionRequest.objects.filter(
                status=CorrectionRequest.RequestStatus.PENDING
            ).count()
            if pending_reqs > 0:
                items.append(
                    {
                        "id": "admin-pending-req",
                        "tone": "warning",
                        "title": f"{pending_reqs} pending correction request(s)",
                        "message": "Faculty review is pending for student attendance correction requests.",
                        "link": "/admin/attendance",
                    }
                )
            pending_early = FacultySessionLog.objects.filter(
                approval_status=FacultySessionLog.ApprovalStatus.PENDING
            ).count()
            if pending_early > 0:
                items.append(
                    {
                        "id": "admin-pending-faculty-early",
                        "tone": "warning",
                        "title": f"{pending_early} early faculty logout(s) awaiting approval",
                        "message": "Review early check-out reasons in Faculty Attendance & Approvals.",
                        "link": "/admin/faculty-logs",
                    }
                )
        elif request.user.role == User.Role.FACULTY:
            profile = get_faculty_profile_or_none(request.user)
            if profile:
                pending_reqs = CorrectionRequest.objects.filter(
                    record__session__allocation__faculty=profile,
                    status=CorrectionRequest.RequestStatus.PENDING,
                ).count()
                if pending_reqs > 0:
                    items.append(
                        {
                            "id": "fac-pending-req",
                            "tone": "warning",
                            "title": f"{pending_reqs} correction request(s) awaiting review",
                            "message": "Review pending student attendance correction requests.",
                            "link": "/faculty/requests",
                        }
                    )
        elif request.user.role == User.Role.STUDENT:
            profile = get_student_profile_or_none(request.user)
            if profile:
                summary = build_student_attendance_summary(profile, threshold=threshold)
                overall = summary["overall"]
                if overall["total"] > 0 and not overall["is_eligible"]:
                    items.append(
                        {
                            "id": "stu-overall-shortage",
                            "tone": "danger",
                            "title": f"Overall attendance below {threshold}% ({overall['percentage']}%)",
                            "message": f"Attend {overall['classes_needed']} consecutive class(es) to reach {threshold}%.",
                            "link": "/student/subjects",
                        }
                    )
                for sub in summary["shortage_subjects"]:
                    items.append(
                        {
                            "id": f"stu-sub-{sub['subject_id']}",
                            "tone": "warning",
                            "title": f"{sub['subject_code']} shortage ({sub['percentage']}%)",
                            "message": f"Attend {sub['classes_needed']} more class(es) for eligibility.",
                            "link": "/student/subjects",
                        }
                    )
                recent_reviewed = CorrectionRequest.objects.filter(
                    student=profile,
                    status__in=[
                        CorrectionRequest.RequestStatus.APPROVED,
                        CorrectionRequest.RequestStatus.REJECTED,
                    ],
                ).select_related("record__session__allocation__subject")[:3]
                for req in recent_reviewed:
                    items.append(
                        {
                            "id": f"stu-req-{req.id}",
                            "tone": "success" if req.status == "APPROVED" else "secondary",
                            "title": f"{req.record.session.allocation.subject.code} request {req.status.lower()}",
                            "message": req.review_remarks or f"Updated on {req.record.session.date}.",
                            "link": "/student/requests",
                        }
                    )

        return Response({"count": len(items), "results": items}, status=status.HTTP_200_OK)


def _serialize_telegram_status(profile):
    bot_username = getattr(settings, "TELEGRAM_BOT_USERNAME", "CampusTrackAlerts_bot")
    token = profile.ensure_telegram_link_token()
    return {
        "bot_configured": bool(getattr(settings, "TELEGRAM_BOT_TOKEN", "").strip()),
        "bot_username": bot_username,
        "is_connected": bool(profile.telegram_chat_id),
        "telegram_link_token": token,
        "link_url": f"https://t.me/{bot_username}?start={token}",
    }


class StudentTelegramStatusView(APIView):
    """Returns the student's Telegram notification link status and deep-link URL."""

    permission_classes = [IsStudentRole]

    def get(self, request):
        profile = get_student_profile_or_none(request.user)
        if not profile:
            return Response(
                {"detail": "Student profile is not configured."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(_serialize_telegram_status(profile), status=status.HTTP_200_OK)


class StudentTelegramVerifyView(APIView):
    """Checks Telegram Bot updates for the student's /start token and binds chat ID."""

    permission_classes = [IsStudentRole]

    def post(self, request):
        profile = get_student_profile_or_none(request.user)
        if not profile:
            return Response(
                {"detail": "Student profile is not configured."},
                status=status.HTTP_404_NOT_FOUND,
            )
        ok, message = verify_student_telegram_link(profile)
        payload = _serialize_telegram_status(profile)
        payload["detail"] = message
        return Response(
            payload,
            status=status.HTTP_200_OK if ok else status.HTTP_400_BAD_REQUEST,
        )


class StudentTelegramDisconnectView(APIView):
    """Unlinks Telegram notifications from the student's profile."""

    permission_classes = [IsStudentRole]

    def post(self, request):
        profile = get_student_profile_or_none(request.user)
        if not profile:
            return Response(
                {"detail": "Student profile is not configured."},
                status=status.HTTP_404_NOT_FOUND,
            )
        profile.telegram_chat_id = ""
        profile.save(update_fields=["telegram_chat_id", "updated_at"])
        payload = _serialize_telegram_status(profile)
        payload["detail"] = "Telegram notifications disconnected."
        return Response(payload, status=status.HTTP_200_OK)


