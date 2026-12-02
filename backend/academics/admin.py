from django.contrib import admin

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


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "is_active")
    search_fields = ("code", "name")


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "department", "duration_years", "total_semesters", "is_active")
    list_filter = ("department", "is_active")
    search_fields = ("code", "name")


@admin.register(AcademicYear)
class AcademicYearAdmin(admin.ModelAdmin):
    list_display = ("name", "start_date", "end_date", "is_current", "is_active")


@admin.register(Semester)
class SemesterAdmin(admin.ModelAdmin):
    list_display = ("course", "academic_year", "number", "name", "is_active")
    list_filter = ("academic_year", "course")


@admin.register(Section)
class SectionAdmin(admin.ModelAdmin):
    list_display = ("semester", "name", "capacity", "is_active")


@admin.register(FacultyProfile)
class FacultyProfileAdmin(admin.ModelAdmin):
    list_display = ("employee_id", "user", "department", "designation", "is_active")
    search_fields = ("employee_id", "user__username", "user__first_name", "user__last_name")


@admin.register(StudentProfile)
class StudentProfileAdmin(admin.ModelAdmin):
    list_display = ("registration_number", "user", "course", "section", "admission_year", "is_active")
    search_fields = ("registration_number", "user__username", "user__first_name", "user__last_name")


@admin.register(Subject)
class SubjectAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "course", "semester_number", "credits", "subject_type", "is_active")
    list_filter = ("course", "subject_type", "semester_number")


@admin.register(FacultyAllocation)
class FacultyAllocationAdmin(admin.ModelAdmin):
    list_display = ("faculty", "subject", "section", "is_active", "assigned_at")
