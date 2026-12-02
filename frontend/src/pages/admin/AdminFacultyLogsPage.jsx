import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import StatCard from "../../components/common/StatCard";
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
  if (minutes === null || minutes === undefined) return "Active";
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${mins}m`;
}

function ApprovalBadge({ status }) {
  switch (status) {
    case "APPROVED":
      return <span className="badge rounded-pill text-bg-success">Approved</span>;
    case "PENDING":
      return <span className="badge rounded-pill text-bg-warning">Pending Approval</span>;
    case "REJECTED":
      return <span className="badge rounded-pill text-bg-danger">Rejected</span>;
    default:
      return <span className="badge rounded-pill text-bg-light border text-dark">Active</span>;
  }
}

export default function AdminFacultyLogsPage() {
  const { showToast } = useAuth();
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({});
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [approvalFilter, setApprovalFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [reviewTarget, setReviewTarget] = useState(null); // { log, action: "APPROVE" | "REJECT" }
  const [remarks, setRemarks] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState("");

  useEffect(() => {
    apiClient
      .get("/academics/departments/", { params: { page_size: 200 } })
      .then((res) => setDepartments(res.data.results || []))
      .catch(() => {});
  }, []);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/auth/admin/faculty-logs/", {
        params: {
          search: search || undefined,
          department: deptFilter || undefined,
          approval_status: approvalFilter || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        },
      });
      setLogs(res.data.results || []);
      setSummary(res.data.summary || {});
    } catch (err) {
      showToast(extractApiError(err, "Failed to load faculty attendance logs."), "danger");
    } finally {
      setLoading(false);
    }
  }, [search, deptFilter, approvalFilter, dateFrom, dateTo, showToast]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const openReview = (log, action) => {
    setReviewTarget({ log, action });
    setRemarks("");
    setReviewError("");
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewError("");
    if (reviewTarget.action === "REJECT" && !remarks.trim()) {
      setReviewError("Please enter a remark explaining why this early check-out is rejected.");
      return;
    }

    setReviewing(true);
    try {
      await apiClient.post(`/auth/admin/faculty-logs/${reviewTarget.log.id}/review/`, {
        action: reviewTarget.action,
        remarks: remarks.trim(),
      });
      showToast(
        `Early check-out attendance ${reviewTarget.action.toLowerCase()}d.`,
        reviewTarget.action === "APPROVE" ? "success" : "info"
      );
      setReviewTarget(null);
      fetchLogs();
    } catch (err) {
      setReviewError(extractApiError(err, "Failed to submit attendance review."));
    } finally {
      setReviewing(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Faculty Attendance &amp; Early Logout Approvals"
        subtitle="Audit facial-verified faculty check-ins/check-outs and approve or reject early check-out requests."
        badge="Admin Approval Queue"
        action={
          <button type="button" className="btn btn-outline-primary" onClick={fetchLogs}>
            <i className="bi bi-arrow-clockwise me-1" />
            Refresh
          </button>
        }
      />

      <div className="row g-3 g-lg-4 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Total Facial Records"
            value={summary.total_logs ?? 0}
            hint={`${summary.active_now ?? 0} currently checked in`}
            icon="bi-journal-check"
            tone="primary"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Pending Approvals"
            value={summary.pending_approvals ?? 0}
            hint="Early logouts awaiting review"
            icon="bi-hourglass-split"
            tone="warning"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Completed On-Time"
            value={summary.completed_on_time ?? 0}
            hint={`${summary.approved_early ?? 0} early approved`}
            icon="bi-check-circle"
            tone="success"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Early Check-Outs"
            value={summary.early_logouts ?? 0}
            hint={`${summary.rejected_early ?? 0} rejected`}
            icon="bi-exclamation-triangle"
            tone="info"
          />
        </div>
      </div>

      <div className="ct-card p-3 mb-4">
        <div className="row g-2 align-items-end">
          <div className="col-md-3">
            <label className="form-label small fw-semibold mb-1">Search</label>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Name, ID, or reason..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold mb-1">Department</label>
            <select
              className="form-select form-select-sm"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="">All</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold mb-1">Approval Status</label>
            <select
              className="form-select form-select-sm"
              value={approvalFilter}
              onChange={(e) => setApprovalFilter(e.target.value)}
            >
              <option value="">All Records</option>
              <option value="PENDING">Pending Admin Approval</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="NOT_APPLICABLE">Currently Checked In</option>
            </select>
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold mb-1">From Date</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold mb-1">To Date</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="ct-card p-3 p-lg-4">
        {loading ? (
          <LoadingSpinner message="Loading faculty attendance logs..." />
        ) : logs.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            No faculty attendance records found for the selected filters.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Date</th>
                  <th>Faculty</th>
                  <th>Check-In</th>
                  <th>Check-Out</th>
                  <th>Duration</th>
                  <th>Early Reason</th>
                  <th>Approval Status</th>
                  <th className="text-end">Admin Action</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="fw-medium text-nowrap">{log.session_date}</td>
                    <td>
                      <div className="fw-semibold">{log.faculty_name}</div>
                      <small className="text-muted">
                        {log.employee_id || `@${log.username}`}
                        {log.department_code ? ` • ${log.department_code}` : ""}
                      </small>
                    </td>
                    <td className="text-nowrap">
                      <div>{formatTime(log.login_time)}</div>
                      <span
                        className={`badge ${
                          log.login_face_verified
                            ? "bg-success bg-opacity-10 text-success"
                            : "bg-secondary bg-opacity-10 text-secondary"
                        }`}
                        style={{ fontSize: "0.68rem" }}
                      >
                        <i className="bi bi-person-bounding-box me-1" />
                        {log.login_face_verified ? "Face Verified" : "Unverified"}
                      </span>
                    </td>
                    <td className="text-nowrap">
                      {log.logout_time ? (
                        <>
                          <div>{formatTime(log.logout_time)}</div>
                          <small className="text-muted d-block">
                            Sched: {formatTime(log.expected_logout_at)}
                          </small>
                          {log.is_early_logout && (
                            <span
                              className="badge bg-warning bg-opacity-25 text-dark"
                              style={{ fontSize: "0.68rem" }}
                            >
                              Early Check-Out
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-muted small">Checked In</span>
                      )}
                    </td>
                    <td className="text-nowrap small">{formatDuration(log.duration_minutes)}</td>
                    <td style={{ minWidth: 190 }}>
                      {log.is_early_logout ? (
                        <span className="small text-dark">{log.early_logout_reason || "—"}</span>
                      ) : (
                        <span className="text-muted small">—</span>
                      )}
                    </td>
                    <td>
                      <ApprovalBadge
                        status={
                          log.is_early_logout && log.approval_status === "NOT_APPLICABLE"
                            ? "PENDING"
                            : log.approval_status
                        }
                      />
                      {log.approved_by_name && (
                        <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>
                          By {log.approved_by_name}
                          {log.approval_remarks ? `: ${log.approval_remarks}` : ""}
                        </div>
                      )}
                    </td>
                    <td className="text-end text-nowrap">
                      {log.is_early_logout &&
                      log.logout_time &&
                      (log.approval_status === "PENDING" ||
                        log.approval_status === "NOT_APPLICABLE") ? (
                        <div className="d-inline-flex gap-1">
                          <button
                            type="button"
                            className="btn btn-sm btn-success"
                            onClick={() => openReview(log, "APPROVE")}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => openReview(log, "REJECT")}
                          >
                            Reject
                          </button>
                        </div>
                      ) : log.is_early_logout && log.logout_time ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() =>
                            openReview(
                              log,
                              log.approval_status === "APPROVED" ? "REJECT" : "APPROVE"
                            )
                          }
                        >
                          Change
                        </button>
                      ) : (
                        <span className="text-muted small">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {reviewTarget && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <form onSubmit={handleReviewSubmit}>
                  <div className="modal-header">
                    <h5 className="modal-title fw-bold">
                      {reviewTarget.action === "APPROVE"
                        ? "Approve Early Check-Out Attendance"
                        : "Reject Early Check-Out Attendance"}
                    </h5>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setReviewTarget(null)}
                      disabled={reviewing}
                    />
                  </div>
                  <div className="modal-body">
                    <div className="p-3 rounded-3 bg-light border mb-3 small">
                      <div className="fw-semibold">
                        {reviewTarget.log.faculty_name} ({reviewTarget.log.employee_id})
                      </div>
                      <div className="text-muted">
                        Date: {reviewTarget.log.session_date} &bull; Check-In:{" "}
                        {formatTime(reviewTarget.log.login_time)} &bull; Check-Out:{" "}
                        {formatTime(reviewTarget.log.logout_time)} (Sched:{" "}
                        {formatTime(reviewTarget.log.expected_logout_at)})
                      </div>
                      <div className="mt-2">
                        <strong>Reason:</strong> {reviewTarget.log.early_logout_reason}
                      </div>
                    </div>

                    {reviewError && (
                      <div className="alert alert-danger small py-2 mb-3">{reviewError}</div>
                    )}

                    <div className="mb-2">
                      <label className="form-label small fw-semibold">
                        Admin Remarks{" "}
                        {reviewTarget.action === "REJECT" ? (
                          <span className="text-danger">*</span>
                        ) : (
                          "(Optional)"
                        )}
                      </label>
                      <textarea
                        rows={2}
                        className="form-control"
                        placeholder={
                          reviewTarget.action === "APPROVE"
                            ? "e.g. Approved for official duty / valid reason"
                            : "Explain reason for rejecting early check-out attendance"
                        }
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        required={reviewTarget.action === "REJECT"}
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() => setReviewTarget(null)}
                      disabled={reviewing}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className={`btn ${
                        reviewTarget.action === "APPROVE" ? "btn-success" : "btn-danger"
                      }`}
                      disabled={reviewing}
                    >
                      {reviewing
                        ? "Saving..."
                        : reviewTarget.action === "APPROVE"
                        ? "Confirm Approval"
                        : "Confirm Rejection"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}
    </div>
  );
}
