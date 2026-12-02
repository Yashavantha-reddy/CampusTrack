"""Idempotent management command to seed initial Admin, Faculty, Student, and starter academic records."""

from datetime import date
from django.core.management.base import BaseCommand

from academics.models import (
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
from accounts.models import SystemSettings, User


DEMO_USERS = [
    {
        "username": "admin",
        "email": "admin@campustrack.edu",
        "first_name": "Campus",
        "last_name": "Administrator",
        "role": User.Role.ADMIN,
        "password": "Admin@12345",
        "is_staff": True,
        "is_superuser": True,
    },
    {
        "username": "faculty1",
        "email": "faculty@campustrack.edu",
        "first_name": "Ananya",
        "last_name": "Sharma",
        "role": User.Role.FACULTY,
        "password": "Faculty@12345",
        "is_staff": False,
        "is_superuser": False,
    },
    {
        "username": "student1",
        "email": "student@campustrack.edu",
        "first_name": "Rohan",
        "last_name": "Verma",
        "role": User.Role.STUDENT,
        "password": "Student@12345",
        "is_staff": False,
        "is_superuser": False,
    },
]


class Command(BaseCommand):
    help = "Create initial Admin, Faculty, Student accounts and starter academic structure if missing."

    def handle(self, *args, **options):
        SystemSettings.get_solo()
        created_users = {}

        for item in DEMO_USERS:
            user, created = User.objects.get_or_create(
                username=item["username"],
                defaults={
                    "email": item["email"],
                    "first_name": item["first_name"],
                    "last_name": item["last_name"],
                    "role": item["role"],
                    "is_staff": item["is_staff"],
                    "is_superuser": item["is_superuser"],
                    "is_active": True,
                },
            )
            if created:
                user.set_password(item["password"])
                user.save()
                self.stdout.write(
                    self.style.SUCCESS(
                        f"Created {item['role']} user '{item['username']}' ({item['email']})"
                    )
                )
            created_users[item["username"]] = user

        # Ensure starter academic records exist when database has no departments yet
        if Department.objects.count() == 0:
            dept = Department.objects.create(
                code="CSE",
                name="Computer Science & Engineering",
                description="Department of Computer Science and Engineering",
            )
            course = Course.objects.create(
                department=dept,
                code="BTECH-CSE",
                name="B.Tech Computer Science",
                duration_years=4,
                total_semesters=8,
            )
            ay, _ = AcademicYear.objects.get_or_create(
                name="2026-2027",
                defaults={
                    "start_date": date(2026, 7, 1),
                    "end_date": date(2027, 5, 31),
                    "is_current": True,
                },
            )
            sem = Semester.objects.create(
                course=course, academic_year=ay, number=1, name="Semester 1"
            )
            sec = Section.objects.create(semester=sem, name="A", capacity=60)
            subject = Subject.objects.create(
                department=dept,
                course=course,
                semester_number=1,
                code="CS101",
                name="Programming Fundamentals",
                credits=4,
                subject_type=Subject.SubjectType.THEORY,
            )

            fac_user = created_users.get("faculty1")
            if fac_user and not hasattr(fac_user, "faculty_profile"):
                fac_profile = FacultyProfile.objects.create(
                    user=fac_user,
                    employee_id="FAC202601",
                    department=dept,
                    designation="Assistant Professor",
                )
                FacultyAllocation.objects.create(
                    faculty=fac_profile, subject=subject, section=sec
                )

            stu_user = created_users.get("student1")
            if stu_user and not hasattr(stu_user, "student_profile"):
                StudentProfile.objects.create(
                    user=stu_user,
                    registration_number="26CS001",
                    roll_number="01",
                    department=dept,
                    course=course,
                    section=sec,
                    admission_year=2026,
                )
            self.stdout.write(
                self.style.SUCCESS("Seeded starter CSE academic structure and profiles.")
            )
        else:
            self.stdout.write("Academic structure already present (skipped starter seed).")
