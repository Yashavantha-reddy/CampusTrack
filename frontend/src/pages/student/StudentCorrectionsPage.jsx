import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiClient from "../../api/client";
import { PaginationBar } from "../../components/common/DataTableToolbar";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

export default function StudentCorrectionsPage() {
  const { showToast } = useAuth();
  const [items, setItems] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/attendance/student/correction-requests/", {
        params: { page, status: statusFilter || undefined },
      });
      setItems(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load correction requests."), "danger");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, showToast]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  return (
    <div>
      <PageHeader
        title="My Correction Requests"
        subtitle="Track the approval status and faculty remarks for your attendance correction requests."
        action={
          <Link to="/student/history" className="btn ct-btn-primary">
            <i className="bi bi-plus-lg me-1" />
            New Request from History
          </Link>
        }
      />

      <div className="ct-card p-3 p-lg-4">
        <div className="d-flex justify-content-end mb-3">
          <select
            className="form-select"
            style={{ width: 190 }}
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
          >
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>

        {loading ? (
          <LoadingSpinner message="Loading your requests..." />
        ) : items.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            You have not submitted any correction requests yet. Visit{" "}
            <Link to="/student/history">Attendance History</Link> to request a correction on any session.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Class &amp; Date</th>
                  <th>Faculty</th>
                  <th>Requested Change</th>
                  <th>Your Reason</th>
                  <th>Status</th>
                  <th>Faculty Remarks</th>
                </tr>
              </thead>
              <tbody>
                {items.map((req) => (
                  <tr key={req.id}>
                    <td>
                      <div className="fw-semibold">
                        {req.subject_code} — {req.subject_name}
                      </div>
                      <small className="text-muted">
                        {req.session_date} &bull; {req.period_label}
                      </small>
                    </td>
                    <td className="small">{req.faculty_name}</td>
                    <td>
                      <span className="badge text-bg-secondary">{req.current_status}</span>{" "}
                      &rarr;{" "}
                      <span className="badge text-bg-primary">{req.requested_status}</span>
                    </td>
                    <td className="small" style={{ maxWidth: 240 }}>
                      {req.reason}
                    </td>
                    <td>
                      <span
                        className={`badge rounded-pill ${
                          req.status === "APPROVED"
                            ? "text-bg-success"
                            : req.status === "REJECTED"
                            ? "text-bg-danger"
                            : "text-bg-warning"
                        }`}
                      >
                        {req.status}
                      </span>
                    </td>
                    <td className="small text-muted">
                      {req.review_remarks || (req.status === "PENDING" ? "Awaiting review" : "—")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar count={count} page={page} onPageChange={setPage} />
      </div>
    </div>
  );
}
