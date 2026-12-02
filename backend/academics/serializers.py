"""Serializers for academic structure, faculty/student profiles, subjects, and allocations."""

from django.db import transaction
from rest_framework import serializers

from accounts.face_utils import validate_face_descriptor, validate_face_snapshot
from accounts.models import User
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


class DepartmentSerializer(serializers.ModelSerializer):
    courses_count = serializers.IntegerField(source="courses.count", read_only=True)
    faculty_count = serializers.IntegerField(source="faculty_members.count", read_only=True)
    students_count = serializers.IntegerField(source="students.count", read_only=True)

    class Meta:
        model = Department
        fields = (
            "id",
            "code",
            "name",
            "description",
            "is_active",
            "courses_count",
            "faculty_count",
            "students_count",
            "created_at",
            "updated_at",
        )


class CourseSerializer(serializers.ModelSerializer):
    department_code = serializers.CharField(source="department.code", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    semesters_count = serializers.IntegerField(source="semesters.count", read_only=True)

    class Meta:
        model = Course
        fields = (
            "id",
            "department",
            "department_code",
            "department_name",
            "code",
            "name",
            "duration_years",
            "total_semesters",
            "semesters_count",
            "is_active",
            "created_at",
            "updated_at",
        )


class AcademicYearSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicYear
        fields = (
            "id",
            "name",
            "start_date",
            "end_date",
            "is_current",
            "is_active",
            "created_at",
            "updated_at",
        )

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end <= start:
            raise serializers.ValidationError(
                {"end_date": "End date must be after start date."}
            )
        return attrs


class SemesterSerializer(serializers.ModelSerializer):
    department_id = serializers.IntegerField(source="course.department_id", read_only=True)
    department_code = serializers.CharField(source="course.department.code", read_only=True)
    department_name = serializers.CharField(source="course.department.name", read_only=True)
    course_code = serializers.CharField(source="course.code", read_only=True)
    course_name = serializers.CharField(source="course.name", read_only=True)
    academic_year_name = serializers.CharField(source="academic_year.name", read_only=True)
    sections_count = serializers.IntegerField(source="sections.count", read_only=True)

    class Meta:
        model = Semester
        fields = (
            "id",
            "department_id",
            "department_code",
            "department_name",
            "course",
            "course_code",
            "course_name",
            "academic_year",
            "academic_year_name",
            "number",
            "name",
            "sections_count",
            "is_active",
            "created_at",
            "updated_at",
        )


class SectionSerializer(serializers.ModelSerializer):
    department_id = serializers.IntegerField(
        source="semester.course.department_id", read_only=True
    )
    department_code = serializers.CharField(
        source="semester.course.department.code", read_only=True
    )
    department_name = serializers.CharField(
        source="semester.course.department.name", read_only=True
    )
    semester_name = serializers.CharField(source="semester.name", read_only=True)
    semester_number = serializers.IntegerField(source="semester.number", read_only=True)
    course_id = serializers.IntegerField(source="semester.course_id", read_only=True)
    course_code = serializers.CharField(source="semester.course.code", read_only=True)
    academic_year_name = serializers.CharField(
        source="semester.academic_year.name", read_only=True
    )
    students_count = serializers.IntegerField(source="students.count", read_only=True)
    label = serializers.SerializerMethodField()

    class Meta:
        model = Section
        fields = (
            "id",
            "department_id",
            "department_code",
            "department_name",
            "semester",
            "semester_name",
            "semester_number",
            "course_id",
            "course_code",
            "academic_year_name",
            "name",
            "label",
            "capacity",
            "students_count",
            "is_active",
            "created_at",
            "updated_at",
        )

    def get_label(self, obj) -> str:
        return f"{obj.semester.course.code} - Sem {obj.semester.number} ({obj.semester.academic_year.name}) - Sec {obj.name}"


class FacultyProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username")
    email = serializers.EmailField(source="user.email")
    first_name = serializers.CharField(source="user.first_name")
    last_name = serializers.CharField(source="user.last_name", required=False, allow_blank=True)
    phone = serializers.CharField(source="user.phone", required=False, allow_blank=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    department_code = serializers.CharField(source="department.code", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    allocations_count = serializers.IntegerField(source="allocations.count", read_only=True)
    face_enrolled = serializers.BooleanField(source="has_face_enrolled", read_only=True)
    face_descriptor = serializers.ListField(
        child=serializers.FloatField(),
        write_only=True,
        required=False,
        allow_null=True,
    )
    face_snapshot = serializers.CharField(required=False, allow_blank=True)

    class Meta:
        model = FacultyProfile
        fields = (
            "id",
            "user_id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "phone",
            "password",
            "employee_id",
            "department",
            "department_code",
            "department_name",
            "designation",
            "qualification",
            "joining_date",
            "shift_start_time",
            "shift_end_time",
            "face_enrolled",
            "face_enrolled_at",
            "face_snapshot",
            "face_descriptor",
            "allocations_count",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "user_id",
            "full_name",
            "face_enrolled",
            "face_enrolled_at",
            "created_at",
            "updated_at",
        )

    def validate(self, attrs):
        user_data = attrs.get("user", {})
        username = user_data.get("username")
        email = user_data.get("email")
        user_instance = getattr(self.instance, "user", None)

        if username:
            qs = User.objects.filter(username__iexact=username.strip())
            if user_instance:
                qs = qs.exclude(pk=user_instance.pk)
            if qs.exists():
                raise serializers.ValidationError({"username": "This username is already taken."})

        if email:
            qs = User.objects.filter(email__iexact=email.strip().lower())
            if user_instance:
                qs = qs.exclude(pk=user_instance.pk)
            if qs.exists():
                raise serializers.ValidationError({"email": "This email is already registered."})

        if not self.instance and not attrs.get("password"):
            raise serializers.ValidationError(
                {"password": "Initial password is required when creating a faculty account."}
            )

        shift_start = attrs.get(
            "shift_start_time", getattr(self.instance, "shift_start_time", None)
        )
        shift_end = attrs.get(
            "shift_end_time", getattr(self.instance, "shift_end_time", None)
        )
        if shift_start and shift_end and shift_end <= shift_start:
            raise serializers.ValidationError(
                {"shift_end_time": "Shift end time must be after shift start time."}
            )

        if "face_descriptor" in attrs and attrs["face_descriptor"] is not None:
            try:
                attrs["face_descriptor"] = validate_face_descriptor(attrs["face_descriptor"])
            except ValueError as exc:
                raise serializers.ValidationError({"face_descriptor": str(exc)})

        if "face_snapshot" in attrs and attrs["face_snapshot"]:
            try:
                attrs["face_snapshot"] = validate_face_snapshot(attrs["face_snapshot"])
            except ValueError as exc:
                raise serializers.ValidationError({"face_snapshot": str(exc)})

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        from django.utils import timezone

        user_data = validated_data.pop("user")
        password = validated_data.pop("password")
        if validated_data.get("face_descriptor"):
            validated_data["face_enrolled_at"] = timezone.now()
        user = User.objects.create_user(
            username=user_data["username"].strip(),
            email=user_data["email"].strip().lower(),
            password=password,
            first_name=user_data.get("first_name", "").strip(),
            last_name=user_data.get("last_name", "").strip(),
            phone=user_data.get("phone", "").strip(),
            role=User.Role.FACULTY,
            is_active=validated_data.get("is_active", True),
        )
        return FacultyProfile.objects.create(user=user, **validated_data)

    @transaction.atomic
    def update(self, instance, validated_data):
        from django.utils import timezone

        user_data = validated_data.pop("user", {})
        password = validated_data.pop("password", None)
        user = instance.user

        for field in ("username", "email", "first_name", "last_name", "phone"):
            if field in user_data:
                val = user_data[field].strip()
                setattr(user, field, val.lower() if field == "email" else val)
        if "is_active" in validated_data:
            user.is_active = validated_data["is_active"]
        if password:
            user.set_password(password)
        user.save()

        if "face_descriptor" in validated_data:
            if validated_data["face_descriptor"] is None:
                validated_data["face_enrolled_at"] = None
                validated_data["face_snapshot"] = ""
            else:
                validated_data["face_enrolled_at"] = timezone.now()

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        return instance


class StudentProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username")
    email = serializers.EmailField(source="user.email")
    first_name = serializers.CharField(source="user.first_name")
    last_name = serializers.CharField(source="user.last_name", required=False, allow_blank=True)
    phone = serializers.CharField(source="user.phone", required=False, allow_blank=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    department_code = serializers.CharField(source="department.code", read_only=True)
    course = serializers.PrimaryKeyRelatedField(
        queryset=Course.objects.all(), required=False
    )
    section = serializers.PrimaryKeyRelatedField(
        queryset=Section.objects.all(), required=False
    )
    course_code = serializers.CharField(source="course.code", read_only=True)
    course_name = serializers.CharField(source="course.name", read_only=True)
    section_name = serializers.CharField(source="section.name", read_only=True)
    semester_number = serializers.IntegerField(source="section.semester.number", read_only=True)
    academic_year_name = serializers.CharField(
        source="section.semester.academic_year.name", read_only=True
    )
    enrollments = serializers.ListField(
        child=serializers.DictField(), required=False, write_only=True
    )
    enrolled_items = serializers.SerializerMethodField()

    class Meta:
        model = StudentProfile
        fields = (
            "id",
            "user_id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "phone",
            "password",
            "registration_number",
            "roll_number",
            "department",
            "department_code",
            "course",
            "course_code",
            "course_name",
            "section",
            "section_name",
            "semester_number",
            "academic_year_name",
            "enrollments",
            "enrolled_items",
            "admission_year",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "user_id",
            "full_name",
            "enrolled_items",
            "created_at",
            "updated_at",
        )

    def get_enrolled_items(self, obj) -> list[dict]:
        return obj.get_enrolled_items()

    def validate(self, attrs):
        user_data = attrs.get("user", {})
        username = user_data.get("username")
        email = user_data.get("email")
        user_instance = getattr(self.instance, "user", None)

        if username:
            qs = User.objects.filter(username__iexact=username.strip())
            if user_instance:
                qs = qs.exclude(pk=user_instance.pk)
            if qs.exists():
                raise serializers.ValidationError({"username": "This username is already taken."})

        if email:
            qs = User.objects.filter(email__iexact=email.strip().lower())
            if user_instance:
                qs = qs.exclude(pk=user_instance.pk)
            if qs.exists():
                raise serializers.ValidationError({"email": "This email is already registered."})

        if not self.instance and not attrs.get("password"):
            raise serializers.ValidationError(
                {"password": "Initial password is required when creating a student account."}
            )

        department = attrs.get("department", getattr(self.instance, "department", None))
        raw_enrollments = attrs.pop("enrollments", None)

        if raw_enrollments is not None:
            if not raw_enrollments:
                raise serializers.ValidationError(
                    {"enrollments": "Select at least one course and section for enrollment."}
                )

            resolved = []
            seen_course_ids = set()
            for idx, entry in enumerate(raw_enrollments):
                course_id = entry.get("course")
                section_id = entry.get("section")
                if not course_id or not section_id:
                    raise serializers.ValidationError(
                        {"enrollments": f"Enrollment row {idx + 1} must specify both course and section."}
                    )
                course_obj = Course.objects.filter(pk=course_id).first()
                section_obj = (
                    Section.objects.select_related("semester", "semester__course")
                    .filter(pk=section_id)
                    .first()
                )
                if not course_obj or not section_obj:
                    raise serializers.ValidationError(
                        {"enrollments": f"Invalid course or section in enrollment row {idx + 1}."}
                    )
                if department and course_obj.department_id != department.id:
                    raise serializers.ValidationError(
                        {
                            "enrollments": (
                                f"Course {course_obj.code} does not belong to department {department.code}."
                            )
                        }
                    )
                if section_obj.semester.course_id != course_obj.id:
                    raise serializers.ValidationError(
                        {
                            "enrollments": (
                                f"Section {section_obj.name} does not belong to course {course_obj.code}."
                            )
                        }
                    )
                if course_obj.id in seen_course_ids:
                    raise serializers.ValidationError(
                        {
                            "enrollments": (
                                f"Course {course_obj.code} is selected more than once."
                            )
                        }
                    )
                seen_course_ids.add(course_obj.id)
                resolved.append((course_obj, section_obj))

            attrs["course"] = resolved[0][0]
            attrs["section"] = resolved[0][1]
            attrs["_resolved_enrollments"] = resolved
        else:
            course = attrs.get("course", getattr(self.instance, "course", None))
            section = attrs.get("section", getattr(self.instance, "section", None))
            if not course or not section:
                raise serializers.ValidationError(
                    {"course": "Course and section (or enrollments list) are required."}
                )
            if department and course.department_id != department.id:
                raise serializers.ValidationError(
                    {"course": "Selected course does not belong to the selected department."}
                )
            if section.semester.course_id != course.id:
                raise serializers.ValidationError(
                    {"section": "Selected section does not belong to the selected course."}
                )
            if self.instance is None or "course" in attrs or "section" in attrs:
                attrs["_resolved_enrollments"] = [(course, section)]

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        user_data = validated_data.pop("user")
        password = validated_data.pop("password")
        resolved_enrollments = validated_data.pop("_resolved_enrollments", [])

        user = User.objects.create_user(
            username=user_data["username"].strip(),
            email=user_data["email"].strip().lower(),
            password=password,
            first_name=user_data.get("first_name", "").strip(),
            last_name=user_data.get("last_name", "").strip(),
            phone=user_data.get("phone", "").strip(),
            role=User.Role.STUDENT,
            is_active=validated_data.get("is_active", True),
        )
        student = StudentProfile.objects.create(user=user, **validated_data)
        if resolved_enrollments:
            student.enrolled_courses.set([c for c, _ in resolved_enrollments])
            student.enrolled_sections.set([s for _, s in resolved_enrollments])
        return student

    @transaction.atomic
    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", {})
        password = validated_data.pop("password", None)
        resolved_enrollments = validated_data.pop("_resolved_enrollments", None)
        user = instance.user

        for field in ("username", "email", "first_name", "last_name", "phone"):
            if field in user_data:
                val = user_data[field].strip()
                setattr(user, field, val.lower() if field == "email" else val)
        if "is_active" in validated_data:
            user.is_active = validated_data["is_active"]
        if password:
            user.set_password(password)
        user.save()

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if resolved_enrollments is not None:
            instance.enrolled_courses.set([c for c, _ in resolved_enrollments])
            instance.enrolled_sections.set([s for _, s in resolved_enrollments])
        return instance


class SubjectSerializer(serializers.ModelSerializer):
    department_code = serializers.CharField(source="department.code", read_only=True)
    course_code = serializers.CharField(source="course.code", read_only=True)
    course_name = serializers.CharField(source="course.name", read_only=True)

    class Meta:
        model = Subject
        fields = (
            "id",
            "department",
            "department_code",
            "course",
            "course_code",
            "course_name",
            "semester_number",
            "code",
            "name",
            "credits",
            "subject_type",
            "is_active",
            "created_at",
            "updated_at",
        )

    def validate(self, attrs):
        department = attrs.get("department", getattr(self.instance, "department", None))
        course = attrs.get("course", getattr(self.instance, "course", None))
        if department and course and course.department_id != department.id:
            raise serializers.ValidationError(
                {"course": "Selected course must belong to the selected department."}
            )
        return attrs


class FacultyAllocationSerializer(serializers.ModelSerializer):
    faculty_name = serializers.CharField(source="faculty.user.full_name", read_only=True)
    faculty_employee_id = serializers.CharField(source="faculty.employee_id", read_only=True)
    subject_code = serializers.CharField(source="subject.code", read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    section_name = serializers.CharField(source="section.name", read_only=True)
    semester_number = serializers.IntegerField(source="section.semester.number", read_only=True)
    course_code = serializers.CharField(source="section.semester.course.code", read_only=True)
    academic_year_name = serializers.CharField(
        source="section.semester.academic_year.name", read_only=True
    )

    class Meta:
        model = FacultyAllocation
        fields = (
            "id",
            "faculty",
            "faculty_name",
            "faculty_employee_id",
            "subject",
            "subject_code",
            "subject_name",
            "section",
            "section_name",
            "semester_number",
            "course_code",
            "academic_year_name",
            "is_active",
            "assigned_at",
            "updated_at",
        )

    def validate(self, attrs):
        subject = attrs.get("subject", getattr(self.instance, "subject", None))
        section = attrs.get("section", getattr(self.instance, "section", None))

        if subject and section:
            if subject.course_id != section.semester.course_id:
                raise serializers.ValidationError(
                    {"section": "Section course must match the selected subject's course."}
                )
            if subject.semester_number != section.semester.number:
                raise serializers.ValidationError(
                    {
                        "section": (
                            f"Subject is for Semester {subject.semester_number}, "
                            f"but selected section is in Semester {section.semester.number}."
                        )
                    }
                )
            qs = FacultyAllocation.objects.filter(subject=subject, section=section)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {
                        "detail": "A faculty member is already allocated to this subject and section."
                    }
                )
        return attrs
