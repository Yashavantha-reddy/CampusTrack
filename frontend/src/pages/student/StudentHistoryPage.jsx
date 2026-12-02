import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import { PaginationBar, SearchToolbar } from "../../components/common/DataTableToolbar";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

const STATUS_BADGE = {
  PRESENT: "text-bg-success",
  ABSENT: "text-bg-danger",
  ON_DUTY: "text-bg-info text-white",
};

export default function StudentHistoryPage() {
  const { showToast } = useAuth();
  const [records, setRecords] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const [reqTarget, setReqTarget] = useState(null);
  const [requestedStatus, setRequestedStatus] = useState("PRESENT");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    apiClient
      .get("/attendance/student/summary/")
      .then((res) => setSubjects(res.data.subjects || []))
      .catch(() => {});
  }, []);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/attendance/student/history/", {
        params: {
          page,
          search: search || undefined,
          subject: subjectFilter || undefined,
          status: statusFilter || undefined,
        },
      });
      setRecords(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load attendance history."), "danger");
    } finally {
      setLoading(false);
    }
  }, [page, search, subjectFilter, statusFilter, showToast]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const openCorrectionModal = (rec) => {
    setReqTarget(rec);
    setRequestedStatus(rec.status === "ABSENT" ? "PRESENT" : "ON_DUTY");
    setReason("");
    setFormError("");
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    if (!reqTarget) return;
    setFormError("");
    setSubmitting(true);
    try {
      await apiClient.post("/attendance/student/correction-requests/", {
        record: reqTarget.id,
        requested_status: requestedStatus,
        reason: reason.trim(),
      });
      showToast("Correction request submitted to faculty.", "success");
      setReqTarget(null);
      fetchHistory();
    } catch (err) {
      setFormError(extractApiError(err, "Could not submit correction request."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Attendance History"
        subtitle="Chronological record of all marked classes. Submit correction requests if any entry needs review."
      />

      <div className="ct-card p-3 p-lg-4">
        <SearchToolbar
          search={search}
          onSearchChange={(val) => {
            setPage(1);
            setSearch(val);
          }}
          placeholder="Search subject or topic..."
        >
          <select
            className="form-select"
            style={{ width: 220 }}
            value={subjectFilter}
            onChange={(e) => {
              setPage(1);
              setSubjectFilter(e.target.value);
            }}
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.subject_id} value={s.subject_id}>
                {s.subject_code} - {s.subject_name}
              </option>
            ))}
          </select>
          <select
            className="form-select"
            style={{ width: 160 }}
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
          >
            <option value="">All Statuses</option>
            <option value="PRESENT">Present</option>
            <option value="ABSENT">Absent</option>
            <option value="ON_DUTY">On Duty</option>
          </select>
        </SearchToolbar>

        {loading ? (
          <LoadingSpinner message="Loading attendance history..." />
        ) : records.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            No attendance records found.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Date &amp; Period</th>
                  <th>Subject</th>
                  <th>Faculty</th>
                  <th>Status</th>
                  <th>Remarks</th>
                  <th className="text-end">Correction</th>
                </tr>
              </thead>
              <tbody>
                {records.map((rec) => (
                  <tr key={rec.id}>
                    <td>
                      <div className="fw-semibold">{rec.date}</div>
                      <small className="text-muted">
                        {rec.time_display ? `${rec.time_display} • ` : ""}
                        {rec.period_label}
                      </small>
                    </td>
                    <td>
                      <div className="fw-medium">
                        {rec.subject_code} — {rec.subject_name}
                      </div>
                      {rec.topic && <small className="text-muted">{rec.topic}</small>}
                    </td>
                    <td className="small">{rec.faculty_name}</td>
                    <td>
                      <span className={`badge rounded-pill ${STATUS_BADGE[rec.status] || "text-bg-secondary"}`}>
                        {rec.status.replace("_", " ")}
                      </span>
                    </td>
                    <td className="small text-muted">{rec.remarks || "—"}</td>
                    <td className="text-end">
                      {rec.has_pending_request ? (
                        <span className="badge text-bg-warning">Pending Review</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => openCorrectionModal(rec)}
                        >
                          Request Correction
                        </button>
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

      {reqTarget && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <form onSubmit={handleSubmitRequest}>
                  <div className="modal-header">
                    <h5 className="modal-title fw-bold">Submit Correction Request</h5>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setReqTarget(null)}
                    />
                  </div>
                  <div className="modal-body">
                    {formError && <div className="alert alert-danger small py-2">{formError}</div>}
                    <p className="small text-muted mb-3">
                      <strong>{reqTarget.subject_code}</strong> on{" "}
                      <strong>{reqTarget.date}</strong> ({reqTarget.period_label}) — currently
                      marked <strong>{reqTarget.status}</strong>.
                    </p>
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Requested Status</label>
                      <select
                        className="form-select"
                        value={requestedStatus}
                        onChange={(e) => setRequestedStatus(e.target.value)}
                      >
                        <option value="PRESENT" disabled={reqTarget.status === "PRESENT"}>
                          Present
                        </option>
                        <option value="ON_DUTY" disabled={reqTarget.status === "ON_DUTY"}>
                          On Duty
                        </option>
                        <option value="ABSENT" disabled={reqTarget.status === "ABSENT"}>
                          Absent
                        </option>
                      </select>
                    </div>
                    <div className="mb-2">
                      <label className="form-label small fw-semibold">Reason / Proof Details</label>
                      <textarea
                        className="form-control"
                        rows={3}
                        minLength={5}
                        placeholder="Explain why this attendance entry should be corrected..."
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() => setReqTarget(null)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn ct-btn-primary" disabled={submitting}>
                      {submitting ? "Submitting..." : "Submit Request"}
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
