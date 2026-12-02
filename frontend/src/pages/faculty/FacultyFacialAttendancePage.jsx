import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiClient from "../../api/client";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import FaceCameraBox from "../../components/face/FaceCameraBox";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

function formatTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

function ApprovalBadge({ status }) {
  switch (status) {
    case "APPROVED":
      return <span className="badge rounded-pill text-bg-success">Approved</span>;
    case "PENDING":
      return <span className="badge rounded-pill text-bg-warning">Pending Admin Approval</span>;
    case "REJECTED":
      return <span className="badge rounded-pill text-bg-danger">Rejected</span>;
    default:
      return <span className="badge rounded-pill text-bg-info">In Progress</span>;
  }
}

export default function FacultyFacialAttendancePage() {
  const { showToast, refreshUser } = useAuth();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.get("/auth/faculty/attendance-status/");
      setStatusData(res.data);
    } catch (err) {
      setError(extractApiError(err, "Failed to load faculty attendance status."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleEnroll = async ({ descriptor, snapshot }) => {
    setError("");
    setSubmitting(true);
    try {
      await apiClient.post("/auth/faculty/enroll-face/", {
        face_descriptor: descriptor,
        face_snapshot: snapshot,
      });
      await refreshUser();
      showToast("Face enrolled! You can now mark your check-in attendance.", "success");
      await loadStatus();
    } catch (err) {
      setError(extractApiError(err, "Failed to enroll face."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckIn = async ({ descriptor }) => {
    setError("");
    setSubmitting(true);
    try {
      const res = await apiClient.post("/auth/faculty/check-in/", {
        face_descriptor: descriptor,
      });
      showToast(res.data?.detail || "Check-in recorded successfully.", "success");
      await loadStatus();
    } catch (err) {
      setError(extractApiError(err, "Facial check-in failed. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async ({ descriptor }) => {
    setError("");
    const isEarly = Boolean(statusData?.is_early_logout);
    if (isEarly && reason.trim().length < 5) {
      setError(
        "Early check-out detected. Please provide a reason (at least 5 characters) for Admin approval."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post("/auth/faculty/check-out/", {
        face_descriptor: descriptor,
        early_logout_reason: reason.trim(),
      });
      setReason("");
      showToast(
        res.data?.detail || "Check-out recorded successfully.",
        isEarly ? "warning" : "success"
      );
      await loadStatus();
    } catch (err) {
      setError(extractApiError(err, "Facial check-out failed. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner message="Loading Faculty Facial Attendance..." />;

  const hasFace = Boolean(statusData?.has_face_enrolled);
  const activeSession = statusData?.active_session;
  const isEarly = Boolean(statusData?.is_early_logout);
  const todayLogs = statusData?.today_logs || [];

  return (
    <div>
      <PageHeader
        title="Faculty Facial Attendance"
        subtitle="Record your own daily check-in (login time) and check-out (logout time) using facial recognition."
        badge="Faculty Self-Attendance"
        action={
          <Link to="/faculty/logs" className="btn btn-outline-primary">
            <i className="bi bi-clock-history me-1" />
            Full Attendance Logs
          </Link>
        }
      />

      <div className="row g-4">
        <div className="col-12 col-lg-6">
          <div className="ct-card p-4 h-100">
            {!hasFace ? (
              <div>
                <span className="badge rounded-pill text-bg-warning mb-2">
                  Face Enrollment Required
                </span>
                <h2 className="h5 fw-bold mb-1">Enroll Your Face First</h2>
                <p className="text-muted small mb-3">
                  Register your face once so the system can verify your identity on check-in and
                  check-out.
                </p>
                {error && <div className="alert alert-danger small py-2 mb-3">{error}</div>}
                <FaceCameraBox
                  mode="enroll"
                  onCapture={handleEnroll}
                  busy={submitting}
                  actionLabel="Enroll My Face"
                />
              </div>
            ) : !activeSession ? (
              <div>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div>
                    <span className="badge rounded-pill text-bg-primary mb-2">
                      Step 1: Duty Check-In
                    </span>
                    <h2 className="h5 fw-bold mb-1">Mark Login / Check-In Attendance</h2>
                    <p className="text-muted small mb-0">
                      Scheduled shift: <strong>{statusData.shift_start_time}</strong> –{" "}
                      <strong>{statusData.shift_end_time}</strong>
                    </p>
                  </div>
                </div>

                {error && <div className="alert alert-danger small py-2 mb-3">{error}</div>}

                <FaceCameraBox
                  mode="verify"
                  onCapture={handleCheckIn}
                  busy={submitting}
                  actionLabel="Verify Face & Check In"
                />
              </div>
            ) : (
              <div>
                <div className="mb-3">
                  <span className="badge rounded-pill text-bg-success mb-2">
                    Checked In at {formatTime(activeSession.login_time)}
                  </span>
                  <h2 className="h5 fw-bold mb-1">Mark Logout / Check-Out Attendance</h2>
                  <p className="text-muted small mb-0">
                    Scheduled end time: <strong>{formatTime(activeSession.expected_logout_at)}</strong>
                    {" • "}Current server time: <strong>{formatTime(statusData.server_now)}</strong>
                  </p>
                </div>

                {isEarly ? (
                  <div className="alert alert-warning small py-2 mb-3">
                    <div className="fw-semibold">
                      <i className="bi bi-exclamation-triangle-fill me-1" />
                      Early Check-Out Detected (Before {statusData.shift_end_time})
                    </div>
                    <div>
                      Checking out before your scheduled time requires a reason and{" "}
                      <strong>Admin approval</strong> for your attendance record.
                    </div>
                  </div>
                ) : (
                  <div className="alert alert-success small py-2 mb-3">
                    <i className="bi bi-check-circle-fill me-1" />
                    Shift hours completed. Verify your face to record an on-time check-out.
                  </div>
                )}

                {isEarly && (
                  <div className="mb-3">
                    <label htmlFor="early-reason" className="form-label small fw-semibold">
                      Reason for Early Check-Out <span className="text-danger">*</span>
                    </label>
                    <textarea
                      id="early-reason"
                      rows={2}
                      className="form-control"
                      placeholder="e.g. Medical emergency, official duty outside campus, personal leave..."
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      disabled={submitting}
                      required
                    />
                  </div>
                )}

                {error && <div className="alert alert-danger small py-2 mb-3">{error}</div>}

                <FaceCameraBox
                  mode="verify"
                  onCapture={handleCheckOut}
                  busy={submitting}
                  actionLabel="Verify Face & Check Out"
                />
              </div>
            )}
          </div>
        </div>

        <div className="col-12 col-lg-6">
          <div className="ct-card p-4 h-100 d-flex flex-column">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <div>
                <h2 className="h6 fw-bold mb-1">Today&apos;s Shift &amp; Attendance</h2>
                <p className="text-muted small mb-0">
                  Separate from{" "}
                  <Link to="/faculty/mark-attendance" className="text-decoration-none fw-semibold">
                    Student Attendance Marking
                  </Link>
                  .
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={loadStatus}
              >
                <i className="bi bi-arrow-clockwise" />
              </button>
            </div>

            <div className="row g-2 mb-4">
              <div className="col-6">
                <div className="p-3 rounded-3 bg-light border">
                  <div className="text-muted small">Shift Timing</div>
                  <div className="fw-bold">
                    {statusData?.shift_start_time} – {statusData?.shift_end_time}
                  </div>
                </div>
              </div>
              <div className="col-6">
                <div className="p-3 rounded-3 bg-light border">
                  <div className="text-muted small">Current Status</div>
                  <div className="fw-bold text-primary">
                    {activeSession
                      ? `Checked In (${formatTime(activeSession.login_time)})`
                      : "Not Checked In"}
                  </div>
                </div>
              </div>
            </div>

            <h3 className="h6 fw-bold mb-2">Today&apos;s Facial Check-In / Out Records</h3>
            {todayLogs.length === 0 ? (
              <div className="text-muted small py-4 text-center border rounded-3 bg-light">
                No facial check-in recorded yet for today.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Check-In</th>
                      <th>Check-Out</th>
                      <th>Approval</th>
                    </tr>
                  </thead>
                  <tbody>
                    {todayLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="text-nowrap">
                          <div className="fw-semibold">{formatTime(log.login_time)}</div>
                          <small className="text-success">Face Verified</small>
                        </td>
                        <td className="text-nowrap">
                          {log.logout_time ? (
                            <>
                              <div className="fw-semibold">{formatTime(log.logout_time)}</div>
                              {log.is_early_logout && (
                                <small className="text-warning d-block">
                                  Early: {log.early_logout_reason}
                                </small>
                              )}
                            </>
                          ) : (
                            <span className="text-muted small">Active</span>
                          )}
                        </td>
                        <td>
                          <ApprovalBadge status={log.approval_status} />
                          {log.approval_remarks && (
                            <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                              Admin: {log.approval_remarks}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
