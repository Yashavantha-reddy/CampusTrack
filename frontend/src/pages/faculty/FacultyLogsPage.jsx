import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiClient from "../../api/client";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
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

function formatDuration(minutes) {
  if (minutes === null || minutes === undefined) return "In Progress";
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${mins}m`;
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
      return <span className="badge rounded-pill text-bg-light border text-dark">Active</span>;
  }
}

export default function FacultyLogsPage() {
  const { showToast } = useAuth();
  const [logs, setLogs] = useState([]);
  const [shiftStatus, setShiftStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [logsRes, statusRes] = await Promise.all([
        apiClient.get("/auth/faculty/session-logs/", {
          params: {
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
          },
        }),
        apiClient.get("/auth/faculty/attendance-status/"),
      ]);
      setLogs(logsRes.data.results || []);
      setShiftStatus(statusRes.data);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load your facial attendance logs."), "danger");
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, showToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <div>
      <PageHeader
        title="My Facial Attendance Logs"
        subtitle="View your facial check-in/out timestamps, early-logout reasons, and Admin approval status."
        badge="Faculty Attendance"
        action={
          <Link to="/faculty/facial-attendance" className="btn ct-btn-primary">
            <i className="bi bi-person-bounding-box me-1" />
            Check-In / Check-Out
          </Link>
        }
      />

      {shiftStatus && (
        <div className="ct-card p-3 p-lg-4 mb-4">
          <div className="row g-3 align-items-center">
            <div className="col-md-3">
              <div className="small text-muted">Current Check-In</div>
              <div className="fw-bold">
                {shiftStatus.login_time ? formatTime(shiftStatus.login_time) : "Not Checked In"}
              </div>
            </div>
            <div className="col-md-3">
              <div className="small text-muted">Scheduled Shift Hours</div>
              <div className="fw-bold">
                {shiftStatus.shift_start_time} – {shiftStatus.shift_end_time}
              </div>
            </div>
            <div className="col-md-3">
              <div className="small text-muted">Face ID Status</div>
              <span
                className={`badge rounded-pill ${
                  shiftStatus.has_face_enrolled ? "text-bg-success" : "text-bg-warning"
                }`}
              >
                {shiftStatus.has_face_enrolled ? "Enrolled" : "Pending Enrollment"}
              </span>
            </div>
            <div className="col-md-3">
              <div className="small text-muted">Check-Out If Now</div>
              <span
                className={`badge rounded-pill ${
                  shiftStatus.is_early_logout ? "text-bg-warning" : "text-bg-success"
                }`}
              >
                {shiftStatus.is_early_logout ? "Early (Admin Approval Needed)" : "On-Time"}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="ct-card p-3 mb-4">
        <div className="row g-2 align-items-end">
          <div className="col-md-4">
            <label className="form-label small fw-semibold mb-1">From Date</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold mb-1">To Date</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
          <div className="col-md-4">
            <button type="button" className="btn btn-sm btn-outline-primary" onClick={fetchData}>
              <i className="bi bi-arrow-clockwise me-1" />
              Refresh
            </button>
          </div>
        </div>
      </div>

      <div className="ct-card p-3 p-lg-4">
        {loading ? (
          <LoadingSpinner message="Loading session logs..." />
        ) : logs.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            No facial check-in/out logs recorded yet.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Date</th>
                  <th>Check-In Time</th>
                  <th>Check-Out Time</th>
                  <th>Scheduled End</th>
                  <th>Duration</th>
                  <th>Admin Approval</th>
                  <th>Early Logout Reason &amp; Remarks</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="fw-medium">{log.session_date}</td>
                    <td>
                      <div>{formatTime(log.login_time)}</div>
                      {log.login_face_verified && (
                        <small className="text-success">
                          <i className="bi bi-check-circle me-1" />
                          Face Verified
                        </small>
                      )}
                    </td>
                    <td>
                      {log.logout_time ? (
                        <>
                          <div>{formatTime(log.logout_time)}</div>
                          {log.logout_face_verified && (
                            <small className="text-success">
                              <i className="bi bi-check-circle me-1" />
                              Face Verified
                            </small>
                          )}
                        </>
                      ) : (
                        <span className="text-muted small">Active Session</span>
                      )}
                    </td>
                    <td className="small text-muted">{formatTime(log.expected_logout_at)}</td>
                    <td className="small">{formatDuration(log.duration_minutes)}</td>
                    <td>
                      <ApprovalBadge status={log.approval_status} />
                      {log.is_early_logout && (
                        <div className="text-warning small mt-1">Early Check-Out</div>
                      )}
                    </td>
                    <td className="small">
                      <div>{log.early_logout_reason || "—"}</div>
                      {log.approval_remarks && (
                        <div className="text-muted mt-1">
                          <strong>Admin ({log.approved_by_name}):</strong> {log.approval_remarks}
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
  );
}
