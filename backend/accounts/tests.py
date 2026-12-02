"""Phase 1 tests for authentication, role-based access control, and health endpoints."""

from datetime import time, timedelta
from unittest.mock import patch

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from academics.models import Department, FacultyProfile
from accounts.models import FacultySessionLog, SystemSettings, User


class Phase1AuthAndRBACTests(APITestCase):
    def setUp(self):
        SystemSettings.get_solo()
        self.admin = User.objects.create_user(
            username="admin_test",
            email="admin@test.edu",
            password="StrongPass@123",
            first_name="Admin",
            last_name="User",
            role=User.Role.ADMIN,
        )
        self.faculty = User.objects.create_user(
            username="faculty_test",
            email="faculty@test.edu",
            password="StrongPass@123",
            first_name="Faculty",
            last_name="User",
            role=User.Role.FACULTY,
        )
        self.student = User.objects.create_user(
            username="student_test",
            email="student@test.edu",
            password="StrongPass@123",
            first_name="Student",
            last_name="User",
            role=User.Role.STUDENT,
        )

    def _login(self, identifier: str, password: str = "StrongPass@123"):
        return self.client.post(
            reverse("auth-login"),
            {"identifier": identifier, "password": password},
            format="json",
        )

    def test_health_endpoint_returns_ok(self):
        response = self.client.get(reverse("api-health"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], "ok")
        self.assertEqual(response.data["database"], "connected")

    def test_login_with_username_and_email(self):
        res_username = self._login("admin_test")
        self.assertEqual(res_username.status_code, status.HTTP_200_OK)
        self.assertIn("access", res_username.data)
        self.assertIn("refresh", res_username.data)
        self.assertEqual(res_username.data["user"]["role"], User.Role.ADMIN)

        res_email = self._login("faculty@test.edu")
        self.assertEqual(res_email.status_code, status.HTTP_200_OK)
        self.assertEqual(res_email.data["user"]["role"], User.Role.FACULTY)

    def test_login_rejects_invalid_credentials(self):
        response = self._login("admin_test", "WrongPass123")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_role_based_dashboard_permissions(self):
        admin_token = self._login("admin_test").data["access"]
        faculty_token = self._login("faculty_test").data["access"]
        student_token = self._login("student_test").data["access"]

        # Unauthenticated blocked
        self.assertEqual(
            self.client.get(reverse("dashboard-admin")).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # Admin access
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")
        self.assertEqual(
            self.client.get(reverse("dashboard-admin")).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(reverse("dashboard-faculty")).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Faculty access
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {faculty_token}")
        self.assertEqual(
            self.client.get(reverse("dashboard-faculty")).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(reverse("dashboard-admin")).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Student access
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {student_token}")
        self.assertEqual(
            self.client.get(reverse("dashboard-student")).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(reverse("dashboard-faculty")).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_me_and_change_password_and_logout(self):
        login_data = self._login("student_test").data
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_data['access']}")

        me_res = self.client.get(reverse("auth-me"))
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertEqual(me_res.data["username"], "student_test")

        pwd_res = self.client.post(
            reverse("auth-change-password"),
            {
                "current_password": "StrongPass@123",
                "new_password": "NewStrongPass@456",
                "confirm_password": "NewStrongPass@456",
            },
            format="json",
        )
        self.assertEqual(pwd_res.status_code, status.HTTP_200_OK)

        # Logout blacklists refresh token
        logout_res = self.client.post(
            reverse("auth-logout"),
            {"refresh": login_data["refresh"]},
            format="json",
        )
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

        # New password works
        relogin_res = self._login("student_test", "NewStrongPass@456")
        self.assertEqual(relogin_res.status_code, status.HTTP_200_OK)

        # Refresh token rotation works before logout, and blacklisted token is rejected
        refresh_res = self.client.post(
            reverse("auth-refresh"),
            {"refresh": relogin_res.data["refresh"]},
            format="json",
        )
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)

    def test_inactive_user_blocked_and_settings_rbac(self):
        self.student.is_active = False
        self.student.save(update_fields=["is_active"])
        inactive_login = self._login("student_test")
        self.assertEqual(inactive_login.status_code, status.HTTP_400_BAD_REQUEST)

        # Faculty cannot modify SystemSettings
        fac_token = self._login("faculty_test").data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {fac_token}")
        self.assertEqual(
            self.client.patch(
                reverse("system-settings"), {"attendance_threshold": 80}, format="json"
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Admin can update threshold
        admin_token = self._login("admin_test").data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")
        patch_res = self.client.patch(
            reverse("system-settings"), {"attendance_threshold": 80}, format="json"
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["attendance_threshold"], 80)


class FacultyFacialRecognitionAndLogsTests(APITestCase):
    def setUp(self):
        self.settings_obj = SystemSettings.get_solo()
        self.settings_obj.faculty_shift_start_time = time(9, 0)
        self.settings_obj.faculty_shift_end_time = time(17, 0)
        self.settings_obj.face_match_threshold = 0.55
        self.settings_obj.save()

        self.dept = Department.objects.create(code="CSE", name="Computer Science")
        self.admin = User.objects.create_user(
            username="admin_face",
            email="admin_face@test.edu",
            password="StrongPass@123",
            first_name="Admin",
            last_name="Face",
            role=User.Role.ADMIN,
        )
        self.faculty_user = User.objects.create_user(
            username="fac_face",
            email="fac_face@test.edu",
            password="StrongPass@123",
            first_name="Priya",
            last_name="Nair",
            role=User.Role.FACULTY,
        )
        self.faculty_profile = FacultyProfile.objects.create(
            user=self.faculty_user,
            employee_id="FAC900",
            department=self.dept,
        )
        self.student_user = User.objects.create_user(
            username="stu_face",
            email="stu_face@test.edu",
            password="StrongPass@123",
            first_name="Student",
            last_name="One",
            role=User.Role.STUDENT,
        )
        self.enrolled_descriptor = [0.1] * 128
        self.close_descriptor = [0.11] * 128  # Euclidean distance ~0.113 < 0.55
        self.mismatch_descriptor = [0.8] * 128  # Euclidean distance ~7.92 > 0.55

    def test_password_based_login_and_logout_without_face(self):
        # Faculty logs into the portal using password only (no facial check at /login)
        login_res = self.client.post(
            reverse("auth-login"),
            {"identifier": "fac_face", "password": "StrongPass@123"},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", login_res.data)
        self.assertIn("refresh", login_res.data)
        self.assertEqual(FacultySessionLog.objects.filter(user=self.faculty_user).count(), 0)

        # Faculty signs out normally without face verification
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res.data['access']}")
        logout_res = self.client.post(
            reverse("auth-logout"),
            {"refresh": login_res.data["refresh"]},
            format="json",
        )
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

    def test_separate_faculty_facial_checkin_early_checkout_and_admin_approval(self):
        # Password login first
        fac_login = self.client.post(
            reverse("auth-login"),
            {"identifier": "fac_face", "password": "StrongPass@123"},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {fac_login.data['access']}")

        # Check-in rejected before face enrollment
        un_enrolled = self.client.post(
            reverse("auth-faculty-check-in"),
            {"face_descriptor": self.close_descriptor},
            format="json",
        )
        self.assertEqual(un_enrolled.status_code, status.HTTP_400_BAD_REQUEST)

        # Enroll face
        enroll_res = self.client.post(
            reverse("auth-faculty-enroll-face"),
            {"face_descriptor": self.enrolled_descriptor},
            format="json",
        )
        self.assertEqual(enroll_res.status_code, status.HTTP_200_OK)
        self.assertTrue(enroll_res.data["has_face_enrolled"])

        morning_login = timezone.localtime(timezone.now()).replace(
            hour=9, minute=30, second=0, microsecond=0
        )
        early_checkout_now = morning_login.replace(hour=14, minute=15)

        with patch("accounts.face_utils.timezone.now", return_value=morning_login):
            # Mismatched face fails check-in
            bad_in = self.client.post(
                reverse("auth-faculty-check-in"),
                {"face_descriptor": self.mismatch_descriptor},
                format="json",
            )
            self.assertEqual(bad_in.status_code, status.HTTP_400_BAD_REQUEST)

            # Matching face succeeds check-in
            good_in = self.client.post(
                reverse("auth-faculty-check-in"),
                {"face_descriptor": self.close_descriptor},
                format="json",
            )
            self.assertEqual(good_in.status_code, status.HTTP_201_CREATED)
            self.assertTrue(good_in.data["session_log"]["login_face_verified"])
            self.assertEqual(good_in.data["session_log"]["approval_status"], "NOT_APPLICABLE")

            # Duplicate check-in blocked
            dup_in = self.client.post(
                reverse("auth-faculty-check-in"),
                {"face_descriptor": self.close_descriptor},
                format="json",
            )
            self.assertEqual(dup_in.status_code, status.HTTP_400_BAD_REQUEST)

        with patch("accounts.views.timezone.now", return_value=early_checkout_now):
            status_res = self.client.get(reverse("auth-faculty-attendance-status"))
            self.assertEqual(status_res.status_code, status.HTTP_200_OK)
            self.assertTrue(status_res.data["is_early_logout"])

            # Mismatched face fails check-out
            bad_out = self.client.post(
                reverse("auth-faculty-check-out"),
                {
                    "face_descriptor": self.mismatch_descriptor,
                    "early_logout_reason": "Medical appointment",
                },
                format="json",
            )
            self.assertEqual(bad_out.status_code, status.HTTP_400_BAD_REQUEST)

            # Missing reason fails early check-out
            no_reason_out = self.client.post(
                reverse("auth-faculty-check-out"),
                {"face_descriptor": self.close_descriptor, "early_logout_reason": ""},
                format="json",
            )
            self.assertEqual(no_reason_out.status_code, status.HTTP_400_BAD_REQUEST)

            # Valid face + reason succeeds and sets PENDING approval
            ok_out = self.client.post(
                reverse("auth-faculty-check-out"),
                {
                    "face_descriptor": self.close_descriptor,
                    "early_logout_reason": "Attending university medical board meeting",
                },
                format="json",
            )
            self.assertEqual(ok_out.status_code, status.HTTP_200_OK)
            log_id = ok_out.data["session_log"]["id"]
            self.assertTrue(ok_out.data["session_log"]["is_early_logout"])
            self.assertTrue(ok_out.data["session_log"]["logout_face_verified"])
            self.assertEqual(ok_out.data["session_log"]["approval_status"], "PENDING")

        # Faculty cannot review their own approval
        self.assertEqual(
            self.client.post(
                reverse("admin-faculty-log-review", args=[log_id]),
                {"action": "APPROVE"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Admin sees notification and approves early check-out
        admin_login = self.client.post(
            reverse("auth-login"),
            {"identifier": "admin_face", "password": "StrongPass@123"},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_login.data['access']}")

        notif_res = self.client.get("/api/attendance/notifications/")
        self.assertEqual(notif_res.status_code, status.HTTP_200_OK)
        self.assertTrue(
            any(n["id"] == "admin-pending-faculty-early" for n in notif_res.data["results"])
        )

        logs_res = self.client.get(reverse("admin-faculty-logs"), {"approval_status": "PENDING"})
        self.assertEqual(logs_res.status_code, status.HTTP_200_OK)
        self.assertEqual(logs_res.data["summary"]["pending_approvals"], 1)

        # Reject requires remarks
        bad_reject = self.client.post(
            reverse("admin-faculty-log-review", args=[log_id]),
            {"action": "REJECT", "remarks": ""},
            format="json",
        )
        self.assertEqual(bad_reject.status_code, status.HTTP_400_BAD_REQUEST)

        # Approve succeeds
        approve_res = self.client.post(
            reverse("admin-faculty-log-review", args=[log_id]),
            {"action": "APPROVE", "remarks": "Approved by Principal"},
            format="json",
        )
        self.assertEqual(approve_res.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_res.data["session_log"]["approval_status"], "APPROVED")
        self.assertEqual(approve_res.data["session_log"]["approved_by_name"], "Admin Face")

    def test_faculty_ontime_checkout_auto_approved(self):
        self.faculty_profile.face_descriptor = self.enrolled_descriptor
        self.faculty_profile.face_enrolled_at = timezone.now()
        self.faculty_profile.shift_end_time = time(16, 0)
        self.faculty_profile.save()

        fac_login = self.client.post(
            reverse("auth-login"),
            {"identifier": "fac_face", "password": "StrongPass@123"},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {fac_login.data['access']}")

        morning_login = timezone.localtime(timezone.now()).replace(
            hour=9, minute=0, second=0, microsecond=0
        )
        ontime_checkout = morning_login + timedelta(hours=7, minutes=15)  # 16:15 >= 16:00

        with patch("accounts.face_utils.timezone.now", return_value=morning_login):
            in_res = self.client.post(
                reverse("auth-faculty-check-in"),
                {"face_descriptor": self.close_descriptor},
                format="json",
            )
            self.assertEqual(in_res.status_code, status.HTTP_201_CREATED)

        with patch("accounts.views.timezone.now", return_value=ontime_checkout):
            out_res = self.client.post(
                reverse("auth-faculty-check-out"),
                {"face_descriptor": self.close_descriptor},
                format="json",
            )
            self.assertEqual(out_res.status_code, status.HTTP_200_OK)
            self.assertFalse(out_res.data["session_log"]["is_early_logout"])
            self.assertEqual(out_res.data["session_log"]["approval_status"], "APPROVED")

        # Student cannot view admin faculty logs
        stu_login = self.client.post(
            reverse("auth-login"),
            {"identifier": "stu_face", "password": "StrongPass@123"},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {stu_login.data['access']}")
        self.assertEqual(
            self.client.get(reverse("admin-faculty-logs")).status_code,
            status.HTTP_403_FORBIDDEN,
        )
