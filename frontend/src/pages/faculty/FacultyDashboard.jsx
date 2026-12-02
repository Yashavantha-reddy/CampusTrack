import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiClient from "../../api/client";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import StatCard from "../../components/common/StatCard";
import { extractApiError } from "../../utils/apiError";

export default function FacultyDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiClient
      .get("/dashboard/faculty/")
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, "Failed to load faculty overview."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingSpinner message="Loading Faculty Workspace..." />;

  if (error) {
    return (
      <div className="alert alert-danger" role="alert">
        {error}
      </div>
    );
  }

  const metrics = data?.metrics || {};
  const settings = data?.settings || {};
  const profile = data?.faculty_profile;
  const activeSession = data?.active_session;
  const recentSessions = data?.recent_sessions || [];

  return (
    <div>
      <PageHeader
        title={`Welcome, ${data?.user?.full_name || "Faculty"}`}
        subtitle={
          profile
            ? `${profile.designation} • ${profile.department_code} (${profile.employee_id})`
            : "Manage assigned subjects, manual attendance sessions, and student correction requests."
        }
        badge="Phase 3: Faculty Module"
        action={
          <Link to="/faculty/mark-attendance" className="btn ct-btn-primary">
            <i className="bi bi-check2-square me-1" />
            Mark Attendance
          </Link>
        }
      />

      {profile && (
        <div className="ct-card p-3 mb-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3">
            <div className="rounded-3 bg-primary bg-opacity-10 text-primary p-2 px-3">
              <i className="bi bi-person-bounding-box fs-5" />
            </div>
            <div>
              <div className="fw-semibold small">
                {activeSession
                  ? `Checked in via Face ID at ${new Date(activeSession.login_time).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : "Facial Attendance Not Checked In Yet"}
                {" • "}
                Shift: {profile.shift_start_time} – {profile.shift_end_time}
              </div>
              <div className="text-muted" style={{ fontSize: "0.78rem" }}>
                Face ID:{" "}
                <strong className={profile.has_face_enrolled ? "text-success" : "text-warning"}>
                  {profile.has_face_enrolled ? "Enrolled" : "Not Enrolled"}
                </strong>
                {" • "}
                Scheduled check-out at{" "}
                {activeSession
                  ? new Date(activeSession.expected_logout_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : profile.shift_end_time}
              </div>
            </div>
          </div>
          <div className="d-flex gap-2">
            <Link to="/faculty/facial-attendance" className="btn btn-sm ct-btn-primary">
              <i className="bi bi-person-bounding-box me-1" />
              {activeSession ? "Facial Check-Out" : "Facial Check-In"}
            </Link>
            <Link to="/faculty/logs" className="btn btn-sm btn-outline-primary">
              <i className="bi bi-clock-history me-1" />
              My Logs
            </Link>
          </div>
        </div>
      )}

      <div className="row g-3 g-lg-4 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Assigned Subjects"
            value={metrics.assigned_subjects ?? 0}
            hint="Active subject allocations"
            icon="bi-book"
            tone="primary"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Assigned Sections"
            value={metrics.assigned_sections ?? 0}
            hint="Distinct student sections"
            icon="bi-diagram-3"
            tone="info"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Sessions Marked"
            value={metrics.sessions_marked ?? 0}
            hint="Manual Present / Absent / OD"
            icon="bi-check2-square"
            tone="success"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Pending Corrections"
            value={metrics.pending_corrections ?? 0}
            hint={`Eligibility rule: ${settings.attendance_threshold ?? 75}%`}
            icon="bi-envelope-check"
            tone="warning"
          />
        </div>
      </div>

      <div className="row g-4">
        <div className="col-12 col-lg-8">
          <div className="ct-card p-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h6 fw-bold mb-0">Recent Attendance Sessions</h2>
              <Link to="/faculty/history" className="btn btn-sm btn-outline-primary">
                Full History
              </Link>
            </div>
            {recentSessions.length === 0 ? (
              <div className="text-center py-4 text-muted small">
                No attendance sessions marked yet. Click <strong>Mark Attendance</strong> to record your first class.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Date &amp; Time</th>
                      <th>Subject</th>
                      <th>Section</th>
                      <th>Period</th>
                      <th>Topic</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentSessions.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <div className="fw-medium">{s.date}</div>
                          {s.time_display && (
                            <small className="text-muted">{s.time_display}</small>
                          )}
                        </td>
                        <td>
                          <span className="fw-semibold">{s.subject_code}</span> — {s.subject_name}
                        </td>
                        <td>
                          <span className="badge text-bg-light border text-dark">
                            Sec {s.section_name}
                          </span>
                        </td>
                        <td>{s.period_label}</td>
                        <td className="text-muted small">{s.topic || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="col-12 col-lg-4">
          <div className="ct-card p-4 h-100">
            <h2 className="h6 fw-bold mb-3">Quick Actions</h2>
            <div className="d-grid gap-2">
              <Link to="/faculty/mark-attendance" className="btn btn-outline-primary text-start">
                <i className="bi bi-check2-square me-2" />
                Mark Class Attendance
              </Link>
              <Link to="/faculty/subjects" className="btn btn-outline-primary text-start">
                <i className="bi bi-book me-2" />
                View My Subjects &amp; Rosters
              </Link>
              <Link to="/faculty/requests" className="btn btn-outline-warning text-dark text-start">
                <i className="bi bi-envelope-check me-2" />
                Review Correction Requests ({metrics.pending_corrections ?? 0})
              </Link>
              <Link to="/faculty/history" className="btn btn-outline-secondary text-start">
                <i className="bi bi-clock-history me-2" />
                Attendance History &amp; Audit Logs
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
