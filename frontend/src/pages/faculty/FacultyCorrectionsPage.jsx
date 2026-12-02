import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import { PaginationBar, SearchToolbar } from "../../components/common/DataTableToolbar";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

export default function FacultyCorrectionsPage() {
  const { showToast } = useAuth();
  const [items, setItems] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [loading, setLoading] = useState(true);

  const [reviewTarget, setReviewTarget] = useState(null);
  const [decision, setDecision] = useState("APPROVED");
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/attendance/faculty/correction-requests/", {
        params: {
          page,
          search: search || undefined,
          status: statusFilter || undefined,
        },
      });
      setItems(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load correction requests."), "danger");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, showToast]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const openReviewModal = (req, initialDecision) => {
    setReviewTarget(req);
    setDecision(initialDecision);
    setRemarks("");
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      await apiClient.post(
        `/attendance/faculty/correction-requests/${reviewTarget.id}/review/`,
        {
          decision,
          review_remarks: remarks.trim(),
        }
      );
      showToast(
        `Request ${decision === "APPROVED" ? "approved and attendance updated" : "rejected"}.`,
        "success"
      );
      setReviewTarget(null);
      fetchRequests();
    } catch (err) {
      showToast(extractApiError(err, "Unable to process review."), "danger");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Correction Requests"
        subtitle="Review student attendance correction requests and log approved changes."
      />

      <div className="ct-card p-3 p-lg-4">
        <SearchToolbar
          search={search}
          onSearchChange={(val) => {
            setPage(1);
            setSearch(val);
          }}
          placeholder="Search student name, reg #, or subject..."
        >
          <select
            className="form-select"
            style={{ width: 180 }}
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
        </SearchToolbar>

        {loading ? (
          <LoadingSpinner message="Loading correction requests..." />
        ) : items.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            No correction requests match the current filter.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Student</th>
                  <th>Class &amp; Date</th>
                  <th>Requested Change</th>
                  <th>Student Reason</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((req) => (
                  <tr key={req.id}>
                    <td>
                      <div className="fw-medium">{req.student_name}</div>
                      <small className="text-muted">{req.registration_number}</small>
                    </td>
                    <td>
                      <div className="fw-semibold">
                        {req.subject_code} (Sec {req.section_name})
                      </div>
                      <small className="text-muted">
                        {req.session_date} &bull; {req.period_label}
                      </small>
                    </td>
                    <td>
                      <span className="badge text-bg-secondary">{req.current_status}</span>{" "}
                      &rarr;{" "}
                      <span className="badge text-bg-primary">{req.requested_status}</span>
                    </td>
                    <td className="small" style={{ maxWidth: 260 }}>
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
                    <td className="text-end">
                      {req.status === "PENDING" ? (
                        <div className="btn-group btn-group-sm">
                          <button
                            type="button"
                            className="btn btn-outline-success"
                            onClick={() => openReviewModal(req, "APPROVED")}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-danger"
                            onClick={() => openReviewModal(req, "REJECTED")}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <small className="text-muted">
                          {req.review_remarks || "Reviewed"}
                        </small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar count={count} page={page} onPageChange={setPage} />
      </div>

      {reviewTarget && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <form onSubmit={handleReviewSubmit}>
                  <div className="modal-header">
                    <h5 className="modal-title fw-bold">
                      {decision === "APPROVED" ? "Approve Correction" : "Reject Correction"}
                    </h5>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setReviewTarget(null)}
                    />
                  </div>
                  <div className="modal-body">
                    <p className="small text-muted mb-3">
                      <strong>{reviewTarget.student_name}</strong> ({reviewTarget.registration_number})
                      requested changing <strong>{reviewTarget.subject_code}</strong> on{" "}
                      <strong>{reviewTarget.session_date}</strong> from{" "}
                      <strong>{reviewTarget.current_status}</strong> to{" "}
                      <strong>{reviewTarget.requested_status}</strong>.
                    </p>
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">
                        Review Remarks (Optional)
                      </label>
                      <textarea
                        className="form-control"
                        rows={3}
                        placeholder="Add verification note or reason for decision..."
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() => setReviewTarget(null)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className={`btn ${
                        decision === "APPROVED" ? "btn-success" : "btn-danger"
                      }`}
                      disabled={submitting}
                    >
                      {submitting
                        ? "Submitting..."
                        : decision === "APPROVED"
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
