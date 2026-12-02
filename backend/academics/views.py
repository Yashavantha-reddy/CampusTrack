"""ViewSets for Admin academic structure, faculty, students, subjects, and allocations."""

from django.db.models import ProtectedError, Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from accounts.face_utils import validate_face_descriptor, validate_face_snapshot
from accounts.permissions import IsAdminRole
from .models import (
    AcademicYear,
    Course,
    Department,
    FacultyAllocation,
    FacultyProfile,
    Section,
    Semester,
    StudentProfile,
    Subject,
)
from .serializers import (
    AcademicYearSerializer,
    CourseSerializer,
    DepartmentSerializer,
    FacultyAllocationSerializer,
    FacultyProfileSerializer,
    SectionSerializer,
    SemesterSerializer,
    StudentProfileSerializer,
    SubjectSerializer,
)


class StandardResultsPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 200


class ProtectedDeleteMixin:
    """Returns a friendly 400 error if deleting a referenced record is blocked by PROTECT."""

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response(
                {
                    "detail": (
                        "Cannot delete this record because other dependent records "
                        "(courses, sections, students, subjects, or allocations) still reference it."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )


class BaseAdminAcademicViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    pagination_class = StandardResultsPagination
    filter_backends = [SearchFilter, OrderingFilter]


class DepartmentViewSet(BaseAdminAcademicViewSet):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    search_fields = ["code", "name", "description"]
    ordering_fields = ["code", "name", "created_at"]


class CourseViewSet(BaseAdminAcademicViewSet):
    queryset = Course.objects.select_related("department").all()
    serializer_class = CourseSerializer
    search_fields = ["code", "name", "department__code", "department__name"]
    ordering_fields = ["code", "name", "created_at"]

    def get_queryset(self):
        qs = super().get_queryset()
        dept = self.request.query_params.get("department")
        if dept:
            qs = qs.filter(department_id=dept)
        return qs


class AcademicYearViewSet(BaseAdminAcademicViewSet):
    queryset = AcademicYear.objects.all()
    serializer_class = AcademicYearSerializer
    search_fields = ["name"]
    ordering_fields = ["start_date", "name"]


class SemesterViewSet(BaseAdminAcademicViewSet):
    queryset = Semester.objects.select_related(
        "course", "course__department", "academic_year"
    ).all()
    serializer_class = SemesterSerializer
    search_fields = [
        "name",
        "course__code",
        "course__name",
        "course__department__code",
        "course__department__name",
        "academic_year__name",
    ]
    ordering_fields = ["number", "created_at"]

    def get_queryset(self):
        qs = super().get_queryset()
        dept = self.request.query_params.get("department")
        course = self.request.query_params.get("course")
        year = self.request.query_params.get("academic_year")
        if dept:
            qs = qs.filter(course__department_id=dept)
        if course:
            qs = qs.filter(course_id=course)
        if year:
            qs = qs.filter(academic_year_id=year)
        return qs


class SectionViewSet(BaseAdminAcademicViewSet):
    queryset = Section.objects.select_related(
        "semester",
        "semester__course",
        "semester__course__department",
        "semester__academic_year",
    ).all()
    serializer_class = SectionSerializer
    search_fields = [
        "name",
        "semester__name",
        "semester__course__code",
        "semester__course__department__code",
    ]
    ordering_fields = ["name", "created_at"]

    def get_queryset(self):
        qs = super().get_queryset()
        dept = self.request.query_params.get("department")
        semester = self.request.query_params.get("semester")
        course = self.request.query_params.get("course")
        if dept:
            qs = qs.filter(semester__course__department_id=dept)
        if semester:
            qs = qs.filter(semester_id=semester)
        if course:
            qs = qs.filter(semester__course_id=course)
        return qs


class FacultyViewSet(BaseAdminAcademicViewSet):
    queryset = FacultyProfile.objects.select_related("user", "department").all()
    serializer_class = FacultyProfileSerializer
    search_fields = [
        "employee_id",
        "user__username",
        "user__first_name",
        "user__last_name",
        "user__email",
        "department__code",
        "designation",
    ]
    ordering_fields = ["employee_id", "created_at"]

    def get_queryset(self):
        qs = super().get_queryset()
        dept = self.request.query_params.get("department")
        if dept:
            qs = qs.filter(department_id=dept)
        return qs

    def perform_destroy(self, instance):
        user = instance.user
        instance.delete()
        user.delete()

    @action(detail=True, methods=["post", "delete"], url_path="enroll-face")
    def enroll_face(self, request, pk=None):
        """Admin action to enroll/update or reset a faculty member's facial data."""
        faculty = self.get_object()
        if request.method == "DELETE":
            faculty.face_descriptor = None
            faculty.face_snapshot = ""
            faculty.face_enrolled_at = None
            faculty.save(
                update_fields=["face_descriptor", "face_snapshot", "face_enrolled_at", "updated_at"]
            )
            return Response(FacultyProfileSerializer(faculty).data, status=status.HTTP_200_OK)

        try:
            descriptor = validate_face_descriptor(request.data.get("face_descriptor"))
            snapshot = validate_face_snapshot(request.data.get("face_snapshot", ""))
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        faculty.face_descriptor = descriptor
        if snapshot:
            faculty.face_snapshot = snapshot
        faculty.face_enrolled_at = timezone.now()
        faculty.save(
            update_fields=["face_descriptor", "face_snapshot", "face_enrolled_at", "updated_at"]
        )
        return Response(FacultyProfileSerializer(faculty).data, status=status.HTTP_200_OK)


class StudentViewSet(BaseAdminAcademicViewSet):
    queryset = (
        StudentProfile.objects.select_related(
            "user",
            "department",
            "course",
            "section",
            "section__semester",
            "section__semester__academic_year",
        )
        .prefetch_related(
            "enrolled_courses",
            "enrolled_sections",
            "enrolled_sections__semester",
            "enrolled_sections__semester__course",
            "enrolled_sections__semester__academic_year",
        )
        .all()
    )
    serializer_class = StudentProfileSerializer
    search_fields = [
        "registration_number",
        "roll_number",
        "user__username",
        "user__first_name",
        "user__last_name",
        "user__email",
        "course__code",
        "enrolled_courses__code",
    ]
    ordering_fields = ["registration_number", "created_at"]

    def get_queryset(self):
        qs = super().get_queryset()
        dept = self.request.query_params.get("department")
        course = self.request.query_params.get("course")
        section = self.request.query_params.get("section")
        if dept:
            qs = qs.filter(department_id=dept)
        if course:
            qs = qs.filter(Q(course_id=course) | Q(enrolled_courses__id=course)).distinct()
        if section:
            qs = qs.filter(Q(section_id=section) | Q(enrolled_sections__id=section)).distinct()
        return qs

    def perform_destroy(self, instance):
        user = instance.user
        instance.delete()
        user.delete()


class SubjectViewSet(BaseAdminAcademicViewSet):
    queryset = Subject.objects.select_related("department", "course").all()
    serializer_class = SubjectSerializer
    search_fields = ["code", "name", "course__code", "department__code"]
    ordering_fields = ["code", "semester_number", "name"]

    def get_queryset(self):
        qs = super().get_queryset()
        course = self.request.query_params.get("course")
        semester_number = self.request.query_params.get("semester_number")
        if course:
            qs = qs.filter(course_id=course)
        if semester_number:
            qs = qs.filter(semester_number=semester_number)
        return qs


class FacultyAllocationViewSet(BaseAdminAcademicViewSet):
    queryset = FacultyAllocation.objects.select_related(
        "faculty",
        "faculty__user",
        "subject",
        "section",
        "section__semester",
        "section__semester__course",
        "section__semester__academic_year",
    ).all()
    serializer_class = FacultyAllocationSerializer
    search_fields = [
        "faculty__employee_id",
        "faculty__user__first_name",
        "faculty__user__last_name",
        "subject__code",
        "subject__name",
        "section__name",
        "section__semester__course__code",
    ]
    ordering_fields = ["assigned_at", "subject__code"]

    def get_queryset(self):
        qs = super().get_queryset()
        faculty = self.request.query_params.get("faculty")
        section = self.request.query_params.get("section")
        if faculty:
            qs = qs.filter(faculty_id=faculty)
        if section:
            qs = qs.filter(section_id=section)
        return qs
