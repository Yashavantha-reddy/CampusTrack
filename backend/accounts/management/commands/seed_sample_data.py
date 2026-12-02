"""Idempotent management command to populate realistic sample campus data in PostgreSQL."""

from datetime import date, time, timedelta
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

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
from accounts.models import User
from attendance.models import (
    AttendanceAuditLog,
    AttendanceRecord,
    AttendanceSession,
    CorrectionRequest,
)


class Command(BaseCommand):
    help = "Populate realistic sample departments, courses, faculty, students, sessions, and requests."

    @transaction.atomic
    def handle(self, *args, **options):
        call_command("seed_demo_users", verbosity=0)

        # 1. Departments
        cse, _ = Department.objects.get_or_create(
            code="CSE",
            defaults={
                "name": "Computer Science & Engineering",
                "description": "Department of Computer Science and Engineering",
            },
        )
        ece, _ = Department.objects.get_or_create(
            code="ECE",
            defaults={
                "name": "Electronics & Communication Engineering",
                "description": "Department of Electronics and Communication",
            },
        )
        mech, _ = Department.objects.get_or_create(
            code="MECH",
            defaults={
                "name": "Mechanical Engineering",
                "description": "Department of Mechanical Engineering",
            },
        )

        # 2. Courses
        btech_cse, _ = Course.objects.get_or_create(
            code="BTECH-CSE",
            defaults={"department": cse, "name": "B.Tech Computer Science", "duration_years": 4, "total_semesters": 8},
        )
        btech_ece, _ = Course.objects.get_or_create(
            code="BTECH-ECE",
            defaults={"department": ece, "name": "B.Tech Electronics & Communication", "duration_years": 4, "total_semesters": 8},
        )
        Course.objects.get_or_create(
            code="BTECH-MECH",
            defaults={"department": mech, "name": "B.Tech Mechanical Engineering", "duration_years": 4, "total_semesters": 8},
        )

        # 3. Academic Year, Semesters, Sections
        ay, _ = AcademicYear.objects.get_or_create(
            name="2026-2027",
            defaults={"start_date": date(2026, 7, 1), "end_date": date(2027, 5, 31), "is_current": True},
        )
        cse_sem1, _ = Semester.objects.get_or_create(
            course=btech_cse, academic_year=ay, number=1, defaults={"name": "Semester 1"}
        )
        ece_sem1, _ = Semester.objects.get_or_create(
            course=btech_ece, academic_year=ay, number=1, defaults={"name": "Semester 1"}
        )
        cse_sec_a, _ = Section.objects.get_or_create(semester=cse_sem1, name="A", defaults={"capacity": 60})
        Section.objects.get_or_create(semester=cse_sem1, name="B", defaults={"capacity": 60})
        ece_sec_a, _ = Section.objects.get_or_create(semester=ece_sem1, name="A", defaults={"capacity": 60})

        # 4. Faculty
        fac1 = FacultyProfile.objects.get(employee_id="FAC202601")
        fac2 = self._ensure_faculty("faculty2", "faculty2@campustrack.edu", "Vikram", "Nair", "FAC202602", cse, "Associate Professor")
        fac3 = self._ensure_faculty("faculty3", "faculty3@campustrack.edu", "Priya", "Iyer", "FAC202603", ece, "Assistant Professor")

        # 5. Students
        stu1 = StudentProfile.objects.get(registration_number="26CS001")
        stu2 = self._ensure_student("student2", "student2@campustrack.edu", "Sneha", "Patel", "26CS002", "02", cse, btech_cse, cse_sec_a)
        stu3 = self._ensure_student("student3", "student3@campustrack.edu", "Karthik", "Reddy", "26CS003", "03", cse, btech_cse, cse_sec_a)
        stu4 = self._ensure_student("student4", "student4@campustrack.edu", "Divya", "Menon", "26CS004", "04", cse, btech_cse, cse_sec_a)
        stu5 = self._ensure_student("student5", "student5@campustrack.edu", "Arjun", "Kulkarni", "26CS005", "05", cse, btech_cse, cse_sec_a)
        stu6 = self._ensure_student("student6", "student6@campustrack.edu", "Neha", "Gupta", "26EC001", "01", ece, btech_ece, ece_sec_a)
        stu7 = self._ensure_student("student7", "student7@campustrack.edu", "Aditya", "Rao", "26EC002", "02", ece, btech_ece, ece_sec_a)

        # 6. Subjects & Allocations
        cs101, _ = Subject.objects.get_or_create(
            code="CS101",
            defaults={"department": cse, "course": btech_cse, "semester_number": 1, "name": "Programming Fundamentals", "credits": 4, "subject_type": Subject.SubjectType.THEORY},
        )
        cs102, _ = Subject.objects.get_or_create(
            code="CS102",
            defaults={"department": cse, "course": btech_cse, "semester_number": 1, "name": "Discrete Mathematics", "credits": 4, "subject_type": Subject.SubjectType.THEORY},
        )
        cs103, _ = Subject.objects.get_or_create(
            code="CS103",
            defaults={"department": cse, "course": btech_cse, "semester_number": 1, "name": "Digital Logic Lab", "credits": 2, "subject_type": Subject.SubjectType.LAB},
        )
        ec101, _ = Subject.objects.get_or_create(
            code="EC101",
            defaults={"department": ece, "course": btech_ece, "semester_number": 1, "name": "Basic Electronics", "credits": 4, "subject_type": Subject.SubjectType.THEORY},
        )

        alloc_cs101, _ = FacultyAllocation.objects.get_or_create(subject=cs101, section=cse_sec_a, defaults={"faculty": fac1})
        alloc_cs102, _ = FacultyAllocation.objects.get_or_create(subject=cs102, section=cse_sec_a, defaults={"faculty": fac2})
        alloc_cs103, _ = FacultyAllocation.objects.get_or_create(subject=cs103, section=cse_sec_a, defaults={"faculty": fac1})
        alloc_ec101, _ = FacultyAllocation.objects.get_or_create(subject=ec101, section=ece_sec_a, defaults={"faculty": fac3})

        # 7. Attendance Sessions & Records (only if none exist yet)
        if AttendanceSession.objects.count() == 0:
            today = date(2026, 11, 20)
            cse_students = [stu1, stu2, stu3, stu4, stu5]

            # CS101: 6 sessions (stu1=5/6 83.3%, stu2=4/6 66.7%, stu3=6/6, stu4=3/6, stu5=5/6)
            cs101_matrix = [
                ("PRESENT", "PRESENT", "PRESENT", "ABSENT", "PRESENT"),
                ("PRESENT", "ABSENT", "PRESENT", "PRESENT", "PRESENT"),
                ("PRESENT", "PRESENT", "PRESENT", "ABSENT", "PRESENT"),
                ("ABSENT", "ABSENT", "PRESENT", "ABSENT", "ABSENT"),
                ("PRESENT", "PRESENT", "PRESENT", "PRESENT", "PRESENT"),
                ("PRESENT", "PRESENT", "PRESENT", "PRESENT", "PRESENT"),
            ]
            cs101_sessions = self._create_sessions(
                alloc_cs101,
                fac1.user,
                today - timedelta(days=14),
                ["Variables & Loops", "Functions", "Arrays", "Pointers", "Recursion", "Structures"],
                cse_students,
                cs101_matrix,
            )

            # CS102: 5 sessions (stu1=2/5 40% shortage!, stu2=5/5, stu3=4/5, stu4=4/5, stu5=2/5)
            cs102_matrix = [
                ("PRESENT", "PRESENT", "PRESENT", "PRESENT", "ABSENT"),
                ("ABSENT", "PRESENT", "PRESENT", "PRESENT", "PRESENT"),
                ("ABSENT", "PRESENT", "ABSENT", "PRESENT", "ABSENT"),
                ("PRESENT", "PRESENT", "PRESENT", "ABSENT", "PRESENT"),
                ("ABSENT", "PRESENT", "PRESENT", "PRESENT", "ABSENT"),
            ]
            cs102_sessions = self._create_sessions(
                alloc_cs102,
                fac2.user,
                today - timedelta(days=10),
                ["Propositional Logic", "Set Theory", "Relations", "Functions & Graphs", "Combinatorics"],
                cse_students,
                cs102_matrix,
            )

            # CS103: 4 sessions (stu1=3P + 1 OD = 100%)
            cs103_matrix = [
                ("PRESENT", "PRESENT", "PRESENT", "PRESENT", "PRESENT"),
                ("PRESENT", "ABSENT", "PRESENT", "PRESENT", "PRESENT"),
                ("ON_DUTY", "PRESENT", "ABSENT", "PRESENT", "PRESENT"),
                ("PRESENT", "PRESENT", "PRESENT", "ABSENT", "PRESENT"),
            ]
            cs103_sessions = self._create_sessions(
                alloc_cs103,
                fac1.user,
                today - timedelta(days=7),
                ["Logic Gates", "Combinational Circuits", "Flip-Flops", "Counters"],
                cse_students,
                cs103_matrix,
            )

            # EC101: 4 sessions (stu6=4/4 100%, stu7=2/4 50% shortage)
            self._create_sessions(
                alloc_ec101,
                fac3.user,
                today - timedelta(days=6),
                ["Semiconductors", "PN Junction", "Rectifiers", "BJT Basics"],
                [stu6, stu7],
                [
                    ("PRESENT", "PRESENT"),
                    ("PRESENT", "ABSENT"),
                    ("PRESENT", "ABSENT"),
                    ("PRESENT", "PRESENT"),
                ],
            )

            # 8. Correction Requests & Audit Trail
            # Pending request for faculty1 (from stu2 on CS101 session 4)
            rec_stu2_cs101 = AttendanceRecord.objects.get(session=cs101_sessions[3], student=stu2)
            CorrectionRequest.objects.create(
                record=rec_stu2_cs101,
                student=stu2,
                requested_status=AttendanceRecord.Status.ON_DUTY,
                reason="Participated in inter-college coding contest (OD letter submitted).",
            )

            # Pending request for faculty2 (from stu1 on CS102 session 5)
            rec_stu1_cs102 = AttendanceRecord.objects.get(session=cs102_sessions[4], student=stu1)
            CorrectionRequest.objects.create(
                record=rec_stu1_cs102,
                student=stu1,
                requested_status=AttendanceRecord.Status.PRESENT,
                reason="Entered class 5 minutes after roll call due to lab handover.",
            )

            # Approved historical correction on CS103 session 3 for stu1 + extra audit log
            rec_stu1_cs103 = AttendanceRecord.objects.get(session=cs103_sessions[2], student=stu1)
            CorrectionRequest.objects.create(
                record=rec_stu1_cs103,
                student=stu1,
                requested_status=AttendanceRecord.Status.ON_DUTY,
                reason="Attended Smart India Hackathon workshop.",
                status=CorrectionRequest.RequestStatus.APPROVED,
                reviewed_by=fac1.user,
                review_remarks="Workshop certificate verified.",
                reviewed_at=timezone.now(),
            )
            AttendanceAuditLog.objects.create(
                record=rec_stu1_cs103,
                previous_status=AttendanceRecord.Status.ABSENT,
                new_status=AttendanceRecord.Status.ON_DUTY,
                changed_by=fac1.user,
                reason="Correction request approved: Workshop certificate verified.",
            )

            self.stdout.write(self.style.SUCCESS("Sample attendance sessions, records, and requests seeded!"))
        else:
            self.stdout.write("Attendance sessions already present (skipped session seeding).")

        self.stdout.write(
            self.style.SUCCESS(
                f"Done! Departments={Department.objects.count()}, Faculty={FacultyProfile.objects.count()}, "
                f"Students={StudentProfile.objects.count()}, Sessions={AttendanceSession.objects.count()}"
            )
        )

    def _ensure_faculty(self, username, email, first_name, last_name, emp_id, dept, designation):
        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                "email": email,
                "first_name": first_name,
                "last_name": last_name,
                "role": User.Role.FACULTY,
                "is_active": True,
            },
        )
        if created:
            user.set_password("Faculty@12345")
            user.save()
        profile, _ = FacultyProfile.objects.get_or_create(
            user=user,
            defaults={"employee_id": emp_id, "department": dept, "designation": designation},
        )
        return profile

    def _ensure_student(self, username, email, first_name, last_name, reg_no, roll_no, dept, course, section):
        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                "email": email,
                "first_name": first_name,
                "last_name": last_name,
                "role": User.Role.STUDENT,
                "is_active": True,
            },
        )
        if created:
            user.set_password("Student@12345")
            user.save()
        profile, _ = StudentProfile.objects.get_or_create(
            user=user,
            defaults={
                "registration_number": reg_no,
                "roll_number": roll_no,
                "department": dept,
                "course": course,
                "section": section,
                "admission_year": 2026,
            },
        )
        return profile

    def _create_sessions(self, allocation, marked_by, start_date, topics, students, matrix):
        sessions = []
        for idx, (topic, row) in enumerate(zip(topics, matrix)):
            sess = AttendanceSession.objects.create(
                allocation=allocation,
                date=start_date + timedelta(days=idx * 2),
                start_time=time(9 + (idx % 4), 0),
                end_time=time(10 + (idx % 4), 0),
                period_label="Period 1",
                topic=topic,
                marked_by=marked_by,
            )
            recs = AttendanceRecord.objects.bulk_create(
                [
                    AttendanceRecord(session=sess, student=stu, status=st)
                    for stu, st in zip(students, row)
                ]
            )
            AttendanceAuditLog.objects.bulk_create(
                [
                    AttendanceAuditLog(
                        record=r,
                        previous_status="",
                        new_status=r.status,
                        changed_by=marked_by,
                        reason="Initial attendance marking",
                    )
                    for r in recs
                ]
            )
            sessions.append(sess)
        return sessions
