"""Normalized academic structure, profiles, subjects, and allocations for CampusTrack."""

import secrets
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, transaction


class Department(models.Model):
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=150, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["code", "name"]

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        self.name = self.name.strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.code} - {self.name}"


class Course(models.Model):
    department = models.ForeignKey(
        Department, on_delete=models.PROTECT, related_name="courses"
    )
    code = models.CharField(max_length=30, unique=True)
    name = models.CharField(max_length=150)
    duration_years = models.PositiveSmallIntegerField(
        default=4, validators=[MinValueValidator(1), MaxValueValidator(6)]
    )
    total_semesters = models.PositiveSmallIntegerField(
        default=8, validators=[MinValueValidator(1), MaxValueValidator(12)]
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["code", "name"]

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        self.name = self.name.strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.code} - {self.name}"


class AcademicYear(models.Model):
    name = models.CharField(max_length=30, unique=True)
    start_date = models.DateField()
    end_date = models.DateField()
    is_current = models.BooleanField(default=False, db_index=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-start_date", "-name"]

    def clean(self):
        if self.start_date and self.end_date and self.end_date <= self.start_date:
            raise ValidationError("End date must be after start date.")

    def save(self, *args, **kwargs):
        self.name = self.name.strip()
        self.full_clean()
        with transaction.atomic():
            if self.is_current:
                AcademicYear.objects.exclude(pk=self.pk).filter(is_current=True).update(
                    is_current=False
                )
            super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class Semester(models.Model):
    course = models.ForeignKey(
        Course, on_delete=models.CASCADE, related_name="semesters"
    )
    academic_year = models.ForeignKey(
        AcademicYear, on_delete=models.PROTECT, related_name="semesters"
    )
    number = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(12)]
    )
    name = models.CharField(max_length=60, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["course__code", "academic_year__name", "number"]
        constraints = [
            models.UniqueConstraint(
                fields=["course", "academic_year", "number"],
                name="uniq_semester_course_year_number",
            )
        ]

    def save(self, *args, **kwargs):
        if not self.name:
            self.name = f"Semester {self.number}"
        else:
            self.name = self.name.strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.course.code} - {self.name} ({self.academic_year.name})"


class Section(models.Model):
    semester = models.ForeignKey(
        Semester, on_delete=models.CASCADE, related_name="sections"
    )
    name = models.CharField(max_length=20)
    capacity = models.PositiveSmallIntegerField(
        default=60, validators=[MinValueValidator(1), MaxValueValidator(300)]
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["semester__course__code", "semester__number", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["semester", "name"],
                name="uniq_section_per_semester",
            )
        ]

    def save(self, *args, **kwargs):
        self.name = self.name.strip().upper()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.semester.course.code} Sem {self.semester.number} - Sec {self.name}"


class FacultyProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="faculty_profile",
    )
    employee_id = models.CharField(max_length=40, unique=True, db_index=True)
    department = models.ForeignKey(
        Department, on_delete=models.PROTECT, related_name="faculty_members"
    )
    designation = models.CharField(max_length=100, default="Assistant Professor")
    qualification = models.CharField(max_length=120, blank=True)
    joining_date = models.DateField(null=True, blank=True)
    face_descriptor = models.JSONField(
        null=True,
        blank=True,
        help_text="128-dimensional facial embedding vector for login/logout verification.",
    )
    face_snapshot = models.TextField(
        blank=True,
        help_text="Optional base64 JPEG preview captured during face enrollment.",
    )
    face_enrolled_at = models.DateTimeField(null=True, blank=True)
    shift_start_time = models.TimeField(
        null=True,
        blank=True,
        help_text="Optional per-faculty shift start override.",
    )
    shift_end_time = models.TimeField(
        null=True,
        blank=True,
        help_text="Optional per-faculty shift end override.",
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["employee_id"]

    @property
    def has_face_enrolled(self) -> bool:
        return isinstance(self.face_descriptor, list) and len(self.face_descriptor) == 128

    def save(self, *args, **kwargs):
        self.employee_id = self.employee_id.strip().upper()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.employee_id} - {self.user.full_name}"


class StudentProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="student_profile",
    )
    registration_number = models.CharField(max_length=40, unique=True, db_index=True)
    roll_number = models.CharField(max_length=30, blank=True)
    department = models.ForeignKey(
        Department, on_delete=models.PROTECT, related_name="students"
    )
    course = models.ForeignKey(
        Course, on_delete=models.PROTECT, related_name="students"
    )
    section = models.ForeignKey(
        Section, on_delete=models.PROTECT, related_name="students"
    )
    enrolled_courses = models.ManyToManyField(
        Course,
        blank=True,
        related_name="enrolled_students",
        help_text="All courses in the student's department that the student is enrolled in.",
    )
    enrolled_sections = models.ManyToManyField(
        Section,
        blank=True,
        related_name="enrolled_students",
        help_text="All course sections that the student attends.",
    )
    admission_year = models.PositiveSmallIntegerField(
        default=2025, validators=[MinValueValidator(2000), MaxValueValidator(2100)]
    )
    telegram_chat_id = models.CharField(max_length=64, blank=True, db_index=True)
    telegram_link_token = models.CharField(max_length=64, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def ensure_telegram_link_token(self) -> str:
        if not self.telegram_link_token:
            self.telegram_link_token = f"ct_{self.id}_{secrets.token_urlsafe(8)}"
            self.save(update_fields=["telegram_link_token", "updated_at"])
        return self.telegram_link_token

    class Meta:
        ordering = ["registration_number"]

    @property
    def all_course_ids(self) -> list[int]:
        ids = list(self.enrolled_courses.values_list("id", flat=True))
        if self.course_id and self.course_id not in ids:
            ids.insert(0, self.course_id)
        return ids

    @property
    def all_section_ids(self) -> list[int]:
        ids = list(self.enrolled_sections.values_list("id", flat=True))
        if self.section_id and self.section_id not in ids:
            ids.insert(0, self.section_id)
        return ids

    def get_enrolled_items(self) -> list[dict]:
        """Return normalized list of course + section enrollments for this student."""
        sections = list(
            self.enrolled_sections.select_related(
                "semester", "semester__course", "semester__academic_year"
            ).all()
        )
        if self.section_id and all(s.id != self.section_id for s in sections):
            sections.insert(0, self.section)

        return [
            {
                "course_id": s.semester.course_id,
                "course_code": s.semester.course.code,
                "course_name": s.semester.course.name,
                "section_id": s.id,
                "section_name": s.name,
                "semester_number": s.semester.number,
                "academic_year_name": s.semester.academic_year.name,
                "label": f"{s.semester.course.code} Sem {s.semester.number} - Sec {s.name}",
            }
            for s in sections
        ]

    def clean(self):
        if self.course_id and self.department_id and self.course.department_id != self.department_id:
            raise ValidationError("Selected course does not belong to the selected department.")
        if self.section_id and self.course_id and self.section.semester.course_id != self.course_id:
            raise ValidationError("Selected section does not belong to the selected course.")

    def save(self, *args, **kwargs):
        self.registration_number = self.registration_number.strip().upper()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.registration_number} - {self.user.full_name}"


class Subject(models.Model):
    class SubjectType(models.TextChoices):
        THEORY = "THEORY", "Theory"
        LAB = "LAB", "Laboratory"
        ELECTIVE = "ELECTIVE", "Elective"

    department = models.ForeignKey(
        Department, on_delete=models.PROTECT, related_name="subjects"
    )
    course = models.ForeignKey(
        Course, on_delete=models.PROTECT, related_name="subjects"
    )
    semester_number = models.PositiveSmallIntegerField(
        default=1, validators=[MinValueValidator(1), MaxValueValidator(12)]
    )
    code = models.CharField(max_length=30, unique=True)
    name = models.CharField(max_length=150)
    credits = models.PositiveSmallIntegerField(
        default=4, validators=[MinValueValidator(1), MaxValueValidator(10)]
    )
    subject_type = models.CharField(
        max_length=20, choices=SubjectType.choices, default=SubjectType.THEORY
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["course__code", "semester_number", "code"]

    def clean(self):
        if self.course_id and self.department_id and self.course.department_id != self.department_id:
            raise ValidationError("Subject course must belong to the selected department.")

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        self.name = self.name.strip()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.code} - {self.name}"


class FacultyAllocation(models.Model):
    faculty = models.ForeignKey(
        FacultyProfile, on_delete=models.PROTECT, related_name="allocations"
    )
    subject = models.ForeignKey(
        Subject, on_delete=models.PROTECT, related_name="allocations"
    )
    section = models.ForeignKey(
        Section, on_delete=models.PROTECT, related_name="allocations"
    )
    is_active = models.BooleanField(default=True)
    assigned_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-assigned_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["subject", "section"],
                name="uniq_subject_section_allocation",
            )
        ]

    def clean(self):
        if self.subject_id and self.section_id:
            if self.subject.course_id != self.section.semester.course_id:
                raise ValidationError(
                    "Subject course must match the section's course."
                )
            if self.subject.semester_number != self.section.semester.number:
                raise ValidationError(
                    "Subject semester number must match the section's semester."
                )

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.faculty.user.full_name} -> {self.subject.code} ({self.section})"
