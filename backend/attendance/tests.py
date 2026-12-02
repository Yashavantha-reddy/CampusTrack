"""Phase 3 tests for Faculty allocations, manual attendance marking, audit logs, and correction review."""

from datetime import date
from unittest.mock import patch
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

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
from attendance.models import AttendanceAuditLog, AttendanceRecord, CorrectionRequest


class Phase3FacultyAttendanceTests(APITestCase):
    def setUp(self):
        self.dept = Department.objects.create(code="CSE", name="Computer Science")
        self.course = Course.objects.create(
            department=self.dept, code="BTECH-CSE", name="B.Tech CSE"
        )
        self.ay = AcademicYear.objects.create(
            name="2026-2027",
            start_date=date(2026, 7, 1),
            end_date=date(2027, 5, 31),
            is_current=True,
        )
        self.sem = Semester.objects.create(
            course=self.course, academic_year=self.ay, number=1
        )
        self.sec = Section.objects.create(semester=self.sem, name="A", capacity=60)
        self.subject = Subject.objects.create(
            department=self.dept,
            course=self.course,
            semester_number=1,
            code="CS101",
            name="Programming Fundamentals",
        )

        self.fac_user = User.objects.create_user(
            username="fac_p3",
            email="fac_p3@test.edu",
            password="StrongPass@123",
            first_name="Ananya",
            last_name="Sharma",
            role=User.Role.FACULTY,
        )
        self.fac_profile = FacultyProfile.objects.create(
            user=self.fac_user, employee_id="FAC301", department=self.dept
        )
        self.other_fac_user = User.objects.create_user(
            username="fac_other",
            email="fac_other@test.edu",
            password="StrongPass@123",
            first_name="Other",
            last_name="Faculty",
            role=User.Role.FACULTY,
        )
        FacultyProfile.objects.create(
            user=self.other_fac_user, employee_id="FAC302", department=self.dept
        )

        self.allocation = FacultyAllocation.objects.create(
            faculty=self.fac_profile, subject=self.subject, section=self.sec
        )

        self.stu1_user = User.objects.create_user(
            username="stu1_p3",
            email="stu1_p3@test.edu",
            password="StrongPass@123",
            first_name="Rohan",
            last_name="Verma",
            role=User.Role.STUDENT,
        )
        self.stu1 = StudentProfile.objects.create(
            user=self.stu1_user,
            registration_number="26CS001",
            roll_number="01",
            department=self.dept,
            course=self.course,
            section=self.sec,
        )

        self.stu2_user = User.objects.create_user(
            username="stu2_p3",
            email="stu2_p3@test.edu",
            password="StrongPass@123",
            first_name="Meera",
            last_name="Nair",
            role=User.Role.STUDENT,
        )
        self.stu2 = StudentProfile.objects.create(
            user=self.stu2_user,
            registration_number="26CS002",
            roll_number="02",
            department=self.dept,
            course=self.course,
            section=self.sec,
        )

        self.fac_token = self.client.post(
            "/api/auth/login/",
            {"identifier": "fac_p3", "password": "StrongPass@123"},
            format="json",
        ).data["access"]
        self.other_fac_token = self.client.post(
            "/api/auth/login/",
            {"identifier": "fac_other", "password": "StrongPass@123"},
            format="json",
        ).data["access"]

    def test_faculty_allocations_roster_search_and_marking_audit_trail(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.fac_token}")

        # 1. View assigned allocations
        alloc_res = self.client.get("/api/attendance/faculty/allocations/")
        self.assertEqual(alloc_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(alloc_res.data["results"]), 1)
        self.assertEqual(alloc_res.data["results"][0]["student_count"], 2)

        # 2. Search student roster by registration number
        roster_res = self.client.get(
            f"/api/attendance/faculty/allocations/{self.allocation.id}/students/",
            {"search": "26CS002"},
        )
        self.assertEqual(roster_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(roster_res.data["students"]), 1)
        self.assertEqual(roster_res.data["students"][0]["registration_number"], "26CS002")

        # 3. Other faculty cannot mark attendance for this allocation
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.other_fac_token}")
        unauth_mark = self.client.post(
            "/api/attendance/faculty/sessions/",
            {
                "allocation": self.allocation.id,
                "date": "2026-08-10",
                "period_label": "Period 1",
                "records": [{"student": self.stu1.id, "status": "PRESENT"}],
            },
            format="json",
        )
        self.assertEqual(unauth_mark.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Assigned faculty marks manual attendance (Present, Absent)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.fac_token}")
        mark_res = self.client.post(
            "/api/attendance/faculty/sessions/",
            {
                "allocation": self.allocation.id,
                "date": "2026-08-10",
                "period_label": "Period 1",
                "topic": "Variables and Types",
                "records": [
                    {"student": self.stu1.id, "status": "PRESENT"},
                    {"student": self.stu2.id, "status": "ABSENT"},
                ],
            },
            format="json",
        )
        self.assertEqual(mark_res.status_code, status.HTTP_201_CREATED)
        session_id = mark_res.data["id"]
        self.assertEqual(mark_res.data["present_count"], 1)
        self.assertEqual(mark_res.data["absent_count"], 1)
        self.assertEqual(AttendanceAuditLog.objects.count(), 2)

        # Duplicate identical session rejected
        dup_res = self.client.post(
            "/api/attendance/faculty/sessions/",
            {
                "allocation": self.allocation.id,
                "date": "2026-08-10",
                "period_label": "Period 1",
                "records": [{"student": self.stu1.id, "status": "PRESENT"}],
            },
            format="json",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

        # 5. Edit session record to ON_DUTY and confirm audit trail records previous->new
        patch_res = self.client.patch(
            f"/api/attendance/faculty/sessions/{session_id}/",
            {
                "reason": "Student submitted hackathon OD letter",
                "records": [
                    {"student": self.stu2.id, "status": "ON_DUTY", "remarks": "Hackathon"}
                ],
            },
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["session"]["on_duty_count"], 1)
        self.assertEqual(patch_res.data["audit_logs"][0]["previous_status"], "ABSENT")
        self.assertEqual(patch_res.data["audit_logs"][0]["new_status"], "ON_DUTY")

    def test_correction_request_approval_updates_record_and_audit(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.fac_token}")
        session_res = self.client.post(
            "/api/attendance/faculty/sessions/",
            {
                "allocation": self.allocation.id,
                "date": "2026-08-12",
                "period_label": "Lab 1",
                "records": [{"student": self.stu1.id, "status": "ABSENT"}],
            },
            format="json",
        )
        session_id = session_res.data["id"]
        rec = AttendanceRecord.objects.get(session_id=session_id, student=self.stu1)

        req = CorrectionRequest.objects.create(
            record=rec,
            student=self.stu1,
            requested_status=AttendanceRecord.Status.PRESENT,
            reason="Was present at the lab bench; missed roll call.",
        )

        review_res = self.client.post(
            f"/api/attendance/faculty/correction-requests/{req.id}/review/",
            {"decision": "APPROVED", "review_remarks": "Verified lab submission."},
            format="json",
        )
        self.assertEqual(review_res.status_code, status.HTTP_200_OK)
        self.assertEqual(review_res.data["status"], "APPROVED")

        rec.refresh_from_db()
        self.assertEqual(rec.status, AttendanceRecord.Status.PRESENT)
        self.assertTrue(
            AttendanceAuditLog.objects.filter(
                record=rec, previous_status="ABSENT", new_status="PRESENT"
            ).exists()
        )

        # Re-reviewing is rejected
        second_review = self.client.post(
            f"/api/attendance/faculty/correction-requests/{req.id}/review/",
            {"decision": "REJECTED"},
            format="json",
        )
        self.assertEqual(second_review.status_code, status.HTTP_400_BAD_REQUEST)


class Phase4StudentAttendanceTests(APITestCase):
    def setUp(self):
        self.dept = Department.objects.create(code="CSE", name="Computer Science")
        self.course = Course.objects.create(
            department=self.dept, code="BTECH-CSE", name="B.Tech CSE"
        )
        self.ay = AcademicYear.objects.create(
            name="2026-2027",
            start_date=date(2026, 7, 1),
            end_date=date(2027, 5, 31),
            is_current=True,
        )
        self.sem = Semester.objects.create(
            course=self.course, academic_year=self.ay, number=1
        )
        self.sec = Section.objects.create(semester=self.sem, name="A", capacity=60)
        self.subject = Subject.objects.create(
            department=self.dept,
            course=self.course,
            semester_number=1,
            code="CS101",
            name="Programming Fundamentals",
        )
        self.fac_user = User.objects.create_user(
            username="fac_p4",
            email="fac_p4@test.edu",
            password="StrongPass@123",
            first_name="Faculty",
            last_name="P4",
            role=User.Role.FACULTY,
        )
        self.fac_profile = FacultyProfile.objects.create(
            user=self.fac_user, employee_id="FAC401", department=self.dept
        )
        self.allocation = FacultyAllocation.objects.create(
            faculty=self.fac_profile, subject=self.subject, section=self.sec
        )

        self.stu_user = User.objects.create_user(
            username="stu_p4",
            email="stu_p4@test.edu",
            password="StrongPass@123",
            first_name="Rohan",
            last_name="Verma",
            role=User.Role.STUDENT,
        )
        self.stu = StudentProfile.objects.create(
            user=self.stu_user,
            registration_number="26CS010",
            department=self.dept,
            course=self.course,
            section=self.sec,
        )

        self.other_stu_user = User.objects.create_user(
            username="stu_other_p4",
            email="stu_other_p4@test.edu",
            password="StrongPass@123",
            first_name="Other",
            last_name="Student",
            role=User.Role.STUDENT,
        )
        self.other_stu = StudentProfile.objects.create(
            user=self.other_stu_user,
            registration_number="26CS011",
            department=self.dept,
            course=self.course,
            section=self.sec,
        )

        self.fac_token = self.client.post(
            "/api/auth/login/",
            {"identifier": "fac_p4", "password": "StrongPass@123"},
            format="json",
        ).data["access"]
        self.stu_token = self.client.post(
            "/api/auth/login/",
            {"identifier": "stu_p4", "password": "StrongPass@123"},
            format="json",
        ).data["access"]

    def test_student_percentage_shortage_prediction_history_and_correction(self):
        # Faculty marks 4 sessions: 1 PRESENT, 1 ON_DUTY, 2 ABSENT => 2/4 = 50% (<75%)
        # To reach 75%: (2 + x)/(4 + x) >= 0.75 => 2 + x >= 3 + 0.75x => 0.25x >= 1 => x = 4 classes needed
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.fac_token}")
        statuses = ["PRESENT", "ON_DUTY", "ABSENT", "ABSENT"]
        for idx, st in enumerate(statuses, start=1):
            res = self.client.post(
                "/api/attendance/faculty/sessions/",
                {
                    "allocation": self.allocation.id,
                    "date": f"2026-08-0{idx}",
                    "period_label": "Period 1",
                    "records": [
                        {"student": self.stu.id, "status": st},
                        {"student": self.other_stu.id, "status": "PRESENT"},
                    ],
                },
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        # Student checks dashboard & summary
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.stu_token}")
        dash_res = self.client.get("/api/dashboard/student/")
        self.assertEqual(dash_res.status_code, status.HTTP_200_OK)
        self.assertEqual(dash_res.data["overall"]["percentage"], 50.0)
        self.assertFalse(dash_res.data["overall"]["is_eligible"])
        self.assertEqual(dash_res.data["overall"]["classes_needed"], 4)
        self.assertEqual(len(dash_res.data["shortage_subjects"]), 1)

        # Student history shows only their 4 records
        hist_res = self.client.get("/api/attendance/student/history/")
        self.assertEqual(hist_res.status_code, status.HTTP_200_OK)
        self.assertEqual(hist_res.data["count"], 4)

        absent_record_id = next(
            r["id"] for r in hist_res.data["results"] if r["status"] == "ABSENT"
        )
        other_record = AttendanceRecord.objects.filter(student=self.other_stu).first()

        # Student cannot request correction on another student's record
        bad_req = self.client.post(
            "/api/attendance/student/correction-requests/",
            {
                "record": other_record.id,
                "requested_status": "PRESENT",
                "reason": "Testing unauthorized record access",
            },
            format="json",
        )
        self.assertEqual(bad_req.status_code, status.HTTP_400_BAD_REQUEST)

        # Student submits valid correction request
        good_req = self.client.post(
            "/api/attendance/student/correction-requests/",
            {
                "record": absent_record_id,
                "requested_status": "ON_DUTY",
                "reason": "Attended university sports event with OD approval.",
            },
            format="json",
        )
        self.assertEqual(good_req.status_code, status.HTTP_201_CREATED)

        # Duplicate pending request for same record is rejected
        dup_req = self.client.post(
            "/api/attendance/student/correction-requests/",
            {
                "record": absent_record_id,
                "requested_status": "PRESENT",
                "reason": "Duplicate submission check.",
            },
            format="json",
        )
        self.assertEqual(dup_req.status_code, status.HTTP_400_BAD_REQUEST)

        # Student cannot call faculty review endpoint
        self.assertEqual(
            self.client.post(
                f"/api/attendance/faculty/correction-requests/{good_req.data['id']}/review/",
                {"decision": "APPROVED"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )


class Phase5ReportsAnalyticsTests(APITestCase):
    def setUp(self):
        self.dept = Department.objects.create(code="CSE", name="Computer Science")
        self.course = Course.objects.create(
            department=self.dept, code="BTECH-CSE", name="B.Tech CSE"
        )
        self.ay = AcademicYear.objects.create(
            name="2026-2027",
            start_date=date(2026, 7, 1),
            end_date=date(2027, 5, 31),
            is_current=True,
        )
        self.sem = Semester.objects.create(
            course=self.course, academic_year=self.ay, number=1
        )
        self.sec = Section.objects.create(semester=self.sem, name="A", capacity=60)
        self.subject = Subject.objects.create(
            department=self.dept,
            course=self.course,
            semester_number=1,
            code="CS101",
            name="Programming Fundamentals",
        )
        self.admin_user = User.objects.create_user(
            username="admin_p5",
            email="admin_p5@test.edu",
            password="StrongPass@123",
            role=User.Role.ADMIN,
        )
        self.fac_user = User.objects.create_user(
            username="fac_p5",
            email="fac_p5@test.edu",
            password="StrongPass@123",
            first_name="Faculty",
            last_name="P5",
            role=User.Role.FACULTY,
        )
        self.fac_profile = FacultyProfile.objects.create(
            user=self.fac_user, employee_id="FAC501", department=self.dept
        )
        self.allocation = FacultyAllocation.objects.create(
            faculty=self.fac_profile, subject=self.subject, section=self.sec
        )
        self.stu_user = User.objects.create_user(
            username="stu_p5",
            email="stu_p5@test.edu",
            password="StrongPass@123",
            first_name="Rohan",
            last_name="Verma",
            role=User.Role.STUDENT,
        )
        self.stu = StudentProfile.objects.create(
            user=self.stu_user,
            registration_number="26CS050",
            department=self.dept,
            course=self.course,
            section=self.sec,
        )

        self.admin_token = self.client.post(
            "/api/auth/login/",
            {"identifier": "admin_p5", "password": "StrongPass@123"},
            format="json",
        ).data["access"]
        self.fac_token = self.client.post(
            "/api/auth/login/",
            {"identifier": "fac_p5", "password": "StrongPass@123"},
            format="json",
        ).data["access"]
        self.stu_token = self.client.post(
            "/api/auth/login/",
            {"identifier": "stu_p5", "password": "StrongPass@123"},
            format="json",
        ).data["access"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.fac_token}")
        self.client.post(
            "/api/attendance/faculty/sessions/",
            {
                "allocation": self.allocation.id,
                "date": "2026-08-15",
                "period_label": "Period 1",
                "records": [{"student": self.stu.id, "status": "ABSENT"}],
            },
            format="json",
        )

    def test_admin_monitoring_analytics_and_pdf_excel_exports(self):
        # Admin monitoring & analytics
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        mon_res = self.client.get("/api/attendance/admin/monitor/")
        self.assertEqual(mon_res.status_code, status.HTTP_200_OK)
        self.assertEqual(mon_res.data["count"], 1)
        self.assertGreaterEqual(len(mon_res.data["audit_logs"]), 1)

        ana_res = self.client.get("/api/attendance/admin/analytics/")
        self.assertEqual(ana_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(ana_res.data["shortage_students"]), 1)

        admin_pdf = self.client.get("/api/attendance/admin/reports/export/?export_format=pdf")
        self.assertEqual(admin_pdf.status_code, status.HTTP_200_OK)
        self.assertEqual(admin_pdf["Content-Type"], "application/pdf")
        self.assertTrue(admin_pdf.content.startswith(b"%PDF"))

        admin_xlsx = self.client.get("/api/attendance/admin/reports/export/?export_format=xlsx")
        self.assertEqual(admin_xlsx.status_code, status.HTTP_200_OK)
        self.assertTrue(admin_xlsx.content.startswith(b"PK"))

        # Faculty reports & export
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.fac_token}")
        fac_sum = self.client.get("/api/attendance/faculty/reports/summary/")
        self.assertEqual(fac_sum.status_code, status.HTTP_200_OK)
        self.assertEqual(len(fac_sum.data["rows"]), 1)

        fac_pdf = self.client.get("/api/attendance/faculty/reports/export/?export_format=pdf")
        self.assertEqual(fac_pdf.status_code, status.HTTP_200_OK)
        self.assertTrue(fac_pdf.content.startswith(b"%PDF"))

        # Student export & shortage notification
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.stu_token}")
        stu_xlsx = self.client.get("/api/attendance/student/reports/export/?export_format=xlsx")
        self.assertEqual(stu_xlsx.status_code, status.HTTP_200_OK)
        self.assertTrue(stu_xlsx.content.startswith(b"PK"))

        notif_res = self.client.get("/api/attendance/notifications/")
        self.assertEqual(notif_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(notif_res.data["count"], 1)

    def test_end_to_end_threshold_change_correction_and_audit_flow(self):
        # Student has 1 ABSENT from setUp => 0%
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.stu_token}")
        hist = self.client.get("/api/attendance/student/history/")
        rec_id = hist.data["results"][0]["id"]

        # Admin raises threshold to 80%
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(
            self.client.patch(
                "/api/settings/", {"attendance_threshold": 80}, format="json"
            ).status_code,
            status.HTTP_200_OK,
        )

        # Student checks shortage under 80% threshold: (0 + x)/(1 + x) >= 0.8 => x = 4
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.stu_token}")
        sum_before = self.client.get("/api/attendance/student/summary/")
        self.assertEqual(sum_before.data["threshold"], 80)
        self.assertEqual(sum_before.data["overall"]["classes_needed"], 4)

        # Student submits correction request to ON_DUTY
        req_res = self.client.post(
            "/api/attendance/student/correction-requests/",
            {
                "record": rec_id,
                "requested_status": "ON_DUTY",
                "reason": "Represented college at symposium.",
            },
            format="json",
        )
        self.assertEqual(req_res.status_code, status.HTTP_201_CREATED)

        # Faculty approves request
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.fac_token}")
        rev_res = self.client.post(
            f"/api/attendance/faculty/correction-requests/{req_res.data['id']}/review/",
            {"decision": "APPROVED", "review_remarks": "Symposium OD verified."},
            format="json",
        )
        self.assertEqual(rev_res.status_code, status.HTTP_200_OK)

        # Student now has 100% attendance and is eligible
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.stu_token}")
        sum_after = self.client.get("/api/attendance/student/summary/")
        self.assertEqual(sum_after.data["overall"]["percentage"], 100.0)
        self.assertTrue(sum_after.data["overall"]["is_eligible"])

        # Admin monitor shows both initial marking and approval audit logs
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        mon_res = self.client.get("/api/attendance/admin/monitor/")
        self.assertEqual(mon_res.status_code, status.HTTP_200_OK)
        self.assertTrue(
            any(
                log["previous_status"] == "ABSENT" and log["new_status"] == "ON_DUTY"
                for log in mon_res.data["audit_logs"]
            )
        )

    @override_settings(
        TELEGRAM_BOT_TOKEN="test-token-123",
        TELEGRAM_BOT_USERNAME="CampusTrackAlerts_bot",
    )
    @patch("attendance.telegram_service._telegram_api_call")
    def test_telegram_link_verify_absent_alert_and_disconnect(self, mock_tg):
        # 1. Student gets link token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.stu_token}")
        status_res = self.client.get("/api/attendance/student/telegram/")
        self.assertEqual(status_res.status_code, status.HTTP_200_OK)
        self.assertFalse(status_res.data["is_connected"])
        token = status_res.data["telegram_link_token"]

        # 2. Mock Telegram getUpdates returning matching /start <token>
        mock_tg.side_effect = [
            {
                "ok": True,
                "result": [
                    {
                        "update_id": 1,
                        "message": {
                            "chat": {"id": 99887766},
                            "text": f"/start {token}",
                        },
                    }
                ],
            },
            {"ok": True, "result": {"message_id": 10}},
        ]
        verify_res = self.client.post("/api/attendance/student/telegram/verify/")
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertTrue(verify_res.data["is_connected"])
        self.stu.refresh_from_db()
        self.assertEqual(self.stu.telegram_chat_id, "99887766")

        # 3. Faculty marks student ABSENT -> triggers sendMessage via on_commit
        mock_tg.reset_mock()
        mock_tg.side_effect = None
        mock_tg.return_value = {"ok": True, "result": {"message_id": 11}}
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.fac_token}")
        with self.captureOnCommitCallbacks(execute=True):
            mark_res = self.client.post(
                "/api/attendance/faculty/sessions/",
                {
                    "allocation": self.allocation.id,
                    "date": "2026-08-20",
                    "period_label": "Period 1",
                    "records": [{"student": self.stu.id, "status": "ABSENT"}],
                },
                format="json",
            )
        self.assertEqual(mark_res.status_code, status.HTTP_201_CREATED)
        mock_tg.assert_called_once()
        call_args = mock_tg.call_args[0]
        self.assertEqual(call_args[0], "sendMessage")
        self.assertEqual(call_args[1]["chat_id"], "99887766")
        self.assertIn("ABSENT", call_args[1]["text"])

        # 4. Student disconnects Telegram
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.stu_token}")
        disc_res = self.client.post("/api/attendance/student/telegram/disconnect/")
        self.assertEqual(disc_res.status_code, status.HTTP_200_OK)
        self.assertFalse(disc_res.data["is_connected"])

    def test_session_date_and_time_validation_and_display(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.fac_token}")

        # Reject end_time <= start_time
        bad_time = self.client.post(
            "/api/attendance/faculty/sessions/",
            {
                "allocation": self.allocation.id,
                "date": "2026-08-22",
                "start_time": "10:00",
                "end_time": "09:30",
                "period_label": "Period 1",
                "records": [{"student": self.stu.id, "status": "PRESENT"}],
            },
            format="json",
        )
        self.assertEqual(bad_time.status_code, status.HTTP_400_BAD_REQUEST)

        # Create valid session with start_time and end_time
        good_time = self.client.post(
            "/api/attendance/faculty/sessions/",
            {
                "allocation": self.allocation.id,
                "date": "2026-08-22",
                "start_time": "09:15",
                "end_time": "10:15",
                "period_label": "Period 1",
                "records": [{"student": self.stu.id, "status": "PRESENT"}],
            },
            format="json",
        )
        self.assertEqual(good_time.status_code, status.HTTP_201_CREATED)
        self.assertEqual(good_time.data["time_display"], "09:15 - 10:15")
        sess_id = good_time.data["id"]

        # Update session time
        upd_time = self.client.patch(
            f"/api/attendance/faculty/sessions/{sess_id}/",
            {"start_time": "09:30", "end_time": "10:30"},
            format="json",
        )
        self.assertEqual(upd_time.status_code, status.HTTP_200_OK)
        self.assertEqual(upd_time.data["session"]["time_display"], "09:30 - 10:30")

        # Student history includes time_display
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.stu_token}")
        hist_res = self.client.get("/api/attendance/student/history/")
        self.assertEqual(hist_res.status_code, status.HTTP_200_OK)
        self.assertTrue(
            any(r["time_display"] == "09:30 - 10:30" for r in hist_res.data["results"])
        )

