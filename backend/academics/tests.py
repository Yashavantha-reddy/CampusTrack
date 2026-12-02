"""Phase 2 tests for Admin academic structure, faculty/student management, and allocations."""

from rest_framework import status
from rest_framework.test import APITestCase

from academics.models import Department
from accounts.models import User


class Phase2AdminAcademicsTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin_p2",
            email="admin_p2@test.edu",
            password="StrongPass@123",
            first_name="Admin",
            last_name="One",
            role=User.Role.ADMIN,
        )
        self.non_admin = User.objects.create_user(
            username="student_p2",
            email="student_p2@test.edu",
            password="StrongPass@123",
            first_name="Student",
            last_name="One",
            role=User.Role.STUDENT,
        )
        login_res = self.client.post(
            "/api/auth/login/",
            {"identifier": "admin_p2", "password": "StrongPass@123"},
            format="json",
        )
        self.admin_token = login_res.data["access"]

        non_admin_res = self.client.post(
            "/api/auth/login/",
            {"identifier": "student_p2", "password": "StrongPass@123"},
            format="json",
        )
        self.student_token = non_admin_res.data["access"]

    def _auth_admin(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")

    def test_non_admin_forbidden_from_academic_endpoints(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.student_token}")
        res = self.client.get("/api/academics/departments/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_full_academic_structure_and_allocation_workflow(self):
        self._auth_admin()

        # 1. Department
        dept_res = self.client.post(
            "/api/academics/departments/",
            {"code": "cse", "name": "Computer Science & Engineering"},
            format="json",
        )
        self.assertEqual(dept_res.status_code, status.HTTP_201_CREATED)
        dept_id = dept_res.data["id"]
        self.assertEqual(dept_res.data["code"], "CSE")

        # 2. Course
        course_res = self.client.post(
            "/api/academics/courses/",
            {
                "department": dept_id,
                "code": "btech-cse",
                "name": "B.Tech CSE",
                "duration_years": 4,
                "total_semesters": 8,
            },
            format="json",
        )
        self.assertEqual(course_res.status_code, status.HTTP_201_CREATED)
        course_id = course_res.data["id"]

        # 3. Academic Year
        ay_res = self.client.post(
            "/api/academics/academic-years/",
            {
                "name": "2026-2027",
                "start_date": "2026-07-01",
                "end_date": "2027-05-31",
                "is_current": True,
            },
            format="json",
        )
        self.assertEqual(ay_res.status_code, status.HTTP_201_CREATED)
        ay_id = ay_res.data["id"]

        # 4. Semester & Section
        sem_res = self.client.post(
            "/api/academics/semesters/",
            {"course": course_id, "academic_year": ay_id, "number": 3},
            format="json",
        )
        self.assertEqual(sem_res.status_code, status.HTTP_201_CREATED)
        sem_id = sem_res.data["id"]

        sec_res = self.client.post(
            "/api/academics/sections/",
            {"semester": sem_id, "name": "a", "capacity": 60},
            format="json",
        )
        self.assertEqual(sec_res.status_code, status.HTTP_201_CREATED)
        sec_id = sec_res.data["id"]
        self.assertEqual(sec_res.data["name"], "A")

        # 5. Protected delete fails cleanly when referenced
        del_dept = self.client.delete(f"/api/academics/departments/{dept_id}/")
        self.assertEqual(del_dept.status_code, status.HTTP_400_BAD_REQUEST)

        # 6. Create Faculty (atomically creates User + FacultyProfile)
        fac_res = self.client.post(
            "/api/academics/faculty/",
            {
                "username": "prof_arjun",
                "email": "arjun@campustrack.edu",
                "first_name": "Arjun",
                "last_name": "Mehta",
                "password": "FacultyPass@123",
                "employee_id": "FAC101",
                "department": dept_id,
                "designation": "Associate Professor",
            },
            format="json",
        )
        self.assertEqual(fac_res.status_code, status.HTTP_201_CREATED)
        fac_id = fac_res.data["id"]

        # Verify newly created faculty can authenticate
        fac_login = self.client.post(
            "/api/auth/login/",
            {"identifier": "prof_arjun", "password": "FacultyPass@123"},
            format="json",
        )
        self.assertEqual(fac_login.status_code, status.HTTP_200_OK)
        self.assertEqual(fac_login.data["user"]["role"], User.Role.FACULTY)

        # 7. Create Student (atomically creates User + StudentProfile)
        self._auth_admin()
        stu_res = self.client.post(
            "/api/academics/students/",
            {
                "username": "stu_kavya",
                "email": "kavya@campustrack.edu",
                "first_name": "Kavya",
                "last_name": "Rao",
                "password": "StudentPass@123",
                "registration_number": "24CS001",
                "roll_number": "01",
                "department": dept_id,
                "course": course_id,
                "section": sec_id,
                "admission_year": 2024,
            },
            format="json",
        )
        self.assertEqual(stu_res.status_code, status.HTTP_201_CREATED)

        # 8. Create Subject and Faculty Allocation
        sub_res = self.client.post(
            "/api/academics/subjects/",
            {
                "department": dept_id,
                "course": course_id,
                "semester_number": 3,
                "code": "CS301",
                "name": "Data Structures",
                "credits": 4,
                "subject_type": "THEORY",
            },
            format="json",
        )
        self.assertEqual(sub_res.status_code, status.HTTP_201_CREATED)
        sub_id = sub_res.data["id"]

        alloc_res = self.client.post(
            "/api/academics/allocations/",
            {"faculty": fac_id, "subject": sub_id, "section": sec_id},
            format="json",
        )
        self.assertEqual(alloc_res.status_code, status.HTTP_201_CREATED)

        # Duplicate allocation for same subject + section is rejected
        dup_alloc = self.client.post(
            "/api/academics/allocations/",
            {"faculty": fac_id, "subject": sub_id, "section": sec_id},
            format="json",
        )
        self.assertEqual(dup_alloc.status_code, status.HTTP_400_BAD_REQUEST)

        # Admin overview reflects real counts
        overview_res = self.client.get("/api/dashboard/admin/")
        self.assertEqual(overview_res.status_code, status.HTTP_200_OK)
        self.assertEqual(overview_res.data["metrics"]["departments_count"], 1)
        self.assertEqual(overview_res.data["metrics"]["faculty_count"], 1)
        self.assertEqual(overview_res.data["metrics"]["student_count"], 1)
        self.assertEqual(overview_res.data["metrics"]["allocations_count"], 1)

    def test_semester_and_section_department_filtering(self):
        self._auth_admin()
        dept = Department.objects.create(code="ENG", name="Engineering")
        from academics.models import AcademicYear, Course, Section, Semester

        c1 = Course.objects.create(department=dept, code="CSE-B", name="B.Tech CSE")
        ay = AcademicYear.objects.create(
            name="2026-2027",
            start_date="2026-07-01",
            end_date="2027-05-31",
            is_current=True,
        )
        sem = Semester.objects.create(course=c1, academic_year=ay, number=1)
        Section.objects.create(semester=sem, name="A", capacity=60)

        # Verify department metadata & ?department= filtering
        sec_list = self.client.get(f"/api/academics/sections/?department={dept.id}")
        self.assertEqual(sec_list.status_code, status.HTTP_200_OK)
        self.assertEqual(sec_list.data["count"], 1)
        self.assertEqual(sec_list.data["results"][0]["department_code"], "ENG")

    def test_student_multi_course_enrollment_in_same_department(self):
        self._auth_admin()
        from datetime import date
        from academics.models import (
            AcademicYear,
            Course,
            FacultyAllocation,
            FacultyProfile,
            Section,
            Semester,
            Subject,
        )

        dept1 = Department.objects.create(code="CS", name="Computer Science")
        dept2 = Department.objects.create(code="ME", name="Mechanical")
        c1 = Course.objects.create(department=dept1, code="CSE", name="CSE")
        c2 = Course.objects.create(department=dept1, code="AIML", name="AI & ML")
        c_other = Course.objects.create(department=dept2, code="MECH", name="Mechanical")

        ay = AcademicYear.objects.create(
            name="2026-2027",
            start_date=date(2026, 7, 1),
            end_date=date(2027, 5, 31),
            is_current=True,
        )
        sem1 = Semester.objects.create(course=c1, academic_year=ay, number=1)
        sem2 = Semester.objects.create(course=c2, academic_year=ay, number=1)
        sem_other = Semester.objects.create(course=c_other, academic_year=ay, number=1)
        sec1 = Section.objects.create(semester=sem1, name="A")
        sec2 = Section.objects.create(semester=sem2, name="A")
        sec_other = Section.objects.create(semester=sem_other, name="A")

        # Reject course from a different department
        bad_stu = self.client.post(
            "/api/academics/students/",
            {
                "username": "bad_multi",
                "email": "bad_multi@test.edu",
                "first_name": "Bad",
                "password": "StudentPass@123",
                "registration_number": "26CS999",
                "department": dept1.id,
                "enrollments": [
                    {"course": c1.id, "section": sec1.id},
                    {"course": c_other.id, "section": sec_other.id},
                ],
                "admission_year": 2026,
            },
            format="json",
        )
        self.assertEqual(bad_stu.status_code, status.HTTP_400_BAD_REQUEST)

        # Enroll in both courses in dept1
        stu_res = self.client.post(
            "/api/academics/students/",
            {
                "username": "multi_stu",
                "email": "multi@test.edu",
                "first_name": "Multi",
                "last_name": "Course",
                "password": "StudentPass@123",
                "registration_number": "26CS101",
                "department": dept1.id,
                "enrollments": [
                    {"course": c1.id, "section": sec1.id},
                    {"course": c2.id, "section": sec2.id},
                ],
                "admission_year": 2026,
            },
            format="json",
        )
        self.assertEqual(stu_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(stu_res.data["enrolled_items"]), 2)

        # Course filter matches either enrolled course
        filter_c2 = self.client.get(f"/api/academics/students/?course={c2.id}")
        self.assertEqual(filter_c2.status_code, status.HTTP_200_OK)
        self.assertEqual(filter_c2.data["count"], 1)

        # Create faculty + allocations in BOTH courses and verify student appears in both rosters
        fac_user = User.objects.create_user(
            username="fac_multi",
            email="fac_multi@test.edu",
            password="FacultyPass@123",
            first_name="Dr",
            last_name="Multi",
            role=User.Role.FACULTY,
        )
        fac = FacultyProfile.objects.create(user=fac_user, employee_id="FAC777", department=dept1)
        sub1 = Subject.objects.create(department=dept1, course=c1, semester_number=1, code="CS101", name="OS")
        sub2 = Subject.objects.create(department=dept1, course=c2, semester_number=1, code="AI101", name="ML")
        alloc1 = FacultyAllocation.objects.create(faculty=fac, subject=sub1, section=sec1)
        alloc2 = FacultyAllocation.objects.create(faculty=fac, subject=sub2, section=sec2)

        fac_login = self.client.post(
            "/api/auth/login/",
            {"identifier": "fac_multi", "password": "FacultyPass@123"},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {fac_login.data['access']}")
        r1 = self.client.get(f"/api/attendance/faculty/allocations/{alloc1.id}/students/")
        r2 = self.client.get(f"/api/attendance/faculty/allocations/{alloc2.id}/students/")
        self.assertEqual(len(r1.data["students"]), 1)
        self.assertEqual(len(r2.data["students"]), 1)

        # Student dashboard sees subjects from both courses
        stu_login = self.client.post(
            "/api/auth/login/",
            {"identifier": "multi_stu", "password": "StudentPass@123"},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {stu_login.data['access']}")
        dash = self.client.get("/api/dashboard/student/")
        self.assertEqual(dash.status_code, status.HTTP_200_OK)
        self.assertEqual(dash.data["metrics"]["enrolled_subjects"], 2)
        self.assertEqual(len(dash.data["student_profile"]["enrolled_courses"]), 2)
