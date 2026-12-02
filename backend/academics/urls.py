"""URL routes for CampusTrack Academics & Admin Management API."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AcademicYearViewSet,
    CourseViewSet,
    DepartmentViewSet,
    FacultyAllocationViewSet,
    FacultyViewSet,
    SectionViewSet,
    SemesterViewSet,
    StudentViewSet,
    SubjectViewSet,
)

router = DefaultRouter()
router.register(r"departments", DepartmentViewSet, basename="department")
router.register(r"courses", CourseViewSet, basename="course")
router.register(r"academic-years", AcademicYearViewSet, basename="academic-year")
router.register(r"semesters", SemesterViewSet, basename="semester")
router.register(r"sections", SectionViewSet, basename="section")
router.register(r"faculty", FacultyViewSet, basename="faculty")
router.register(r"students", StudentViewSet, basename="student")
router.register(r"subjects", SubjectViewSet, basename="subject")
router.register(r"allocations", FacultyAllocationViewSet, basename="allocation")

urlpatterns = [
    path("", include(router.urls)),
]
