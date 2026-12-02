import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import ToastNotification from "./components/common/ToastNotification";
import DashboardLayout from "./components/layout/DashboardLayout";
import { AuthProvider, getDefaultRouteForRole, useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import ProfilePage from "./pages/ProfilePage";
import UnauthorizedPage from "./pages/UnauthorizedPage";
import AcademicYearsPage from "./pages/admin/AcademicYearsPage";
import AdminAttendanceMonitorPage from "./pages/admin/AdminAttendanceMonitorPage";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminFacultyLogsPage from "./pages/admin/AdminFacultyLogsPage";
import AdminReportsAnalyticsPage from "./pages/admin/AdminReportsAnalyticsPage";
import CoursesPage from "./pages/admin/CoursesPage";
import DepartmentsPage from "./pages/admin/DepartmentsPage";
import FacultyPage from "./pages/admin/FacultyPage";
import SemestersSectionsPage from "./pages/admin/SemestersSectionsPage";
import StudentsPage from "./pages/admin/StudentsPage";
import SubjectsAllocationsPage from "./pages/admin/SubjectsAllocationsPage";
import FacultyCorrectionsPage from "./pages/faculty/FacultyCorrectionsPage";
import FacultyDashboard from "./pages/faculty/FacultyDashboard";
import FacultyFacialAttendancePage from "./pages/faculty/FacultyFacialAttendancePage";
import FacultyHistoryPage from "./pages/faculty/FacultyHistoryPage";
import FacultyLogsPage from "./pages/faculty/FacultyLogsPage";
import FacultyReportsPage from "./pages/faculty/FacultyReportsPage";
import FacultySubjectsPage from "./pages/faculty/FacultySubjectsPage";
import MarkAttendancePage from "./pages/faculty/MarkAttendancePage";
import StudentCorrectionsPage from "./pages/student/StudentCorrectionsPage";
import StudentDashboard from "./pages/student/StudentDashboard";
import StudentHistoryPage from "./pages/student/StudentHistoryPage";
import StudentReportsPage from "./pages/student/StudentReportsPage";
import StudentSubjectsPage from "./pages/student/StudentSubjectsPage";

function HomeRedirect() {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return null;
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;
  return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* Shared Authenticated Profile */}
          <Route element={<ProtectedRoute allowedRoles={["ADMIN", "FACULTY", "STUDENT"]} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/profile" element={<ProfilePage />} />
            </Route>
          </Route>

          {/* Admin Routes */}
          <Route element={<ProtectedRoute allowedRoles={["ADMIN"]} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/departments" element={<DepartmentsPage />} />
              <Route path="/admin/courses" element={<CoursesPage />} />
              <Route path="/admin/academic-years" element={<AcademicYearsPage />} />
              <Route path="/admin/sections" element={<SemestersSectionsPage />} />
              <Route path="/admin/faculty" element={<FacultyPage />} />
              <Route path="/admin/students" element={<StudentsPage />} />
              <Route path="/admin/subjects" element={<SubjectsAllocationsPage />} />
              <Route path="/admin/attendance" element={<AdminAttendanceMonitorPage />} />
              <Route path="/admin/faculty-logs" element={<AdminFacultyLogsPage />} />
              <Route path="/admin/reports" element={<AdminReportsAnalyticsPage />} />
            </Route>
          </Route>

          {/* Faculty Routes */}
          <Route element={<ProtectedRoute allowedRoles={["FACULTY"]} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/faculty" element={<FacultyDashboard />} />
              <Route path="/faculty/facial-attendance" element={<FacultyFacialAttendancePage />} />
              <Route path="/faculty/subjects" element={<FacultySubjectsPage />} />
              <Route path="/faculty/mark-attendance" element={<MarkAttendancePage />} />
              <Route path="/faculty/history" element={<FacultyHistoryPage />} />
              <Route path="/faculty/requests" element={<FacultyCorrectionsPage />} />
              <Route path="/faculty/logs" element={<FacultyLogsPage />} />
              <Route path="/faculty/reports" element={<FacultyReportsPage />} />
            </Route>
          </Route>

          {/* Student Routes */}
          <Route element={<ProtectedRoute allowedRoles={["STUDENT"]} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/student" element={<StudentDashboard />} />
              <Route path="/student/subjects" element={<StudentSubjectsPage />} />
              <Route path="/student/history" element={<StudentHistoryPage />} />
              <Route path="/student/requests" element={<StudentCorrectionsPage />} />
              <Route path="/student/reports" element={<StudentReportsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<HomeRedirect />} />
        </Routes>
        <ToastNotification />
      </BrowserRouter>
    </AuthProvider>
  );
}
