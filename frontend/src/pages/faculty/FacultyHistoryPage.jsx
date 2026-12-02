import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import { PaginationBar, SearchToolbar } from "../../components/common/DataTableToolbar";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

export default function FacultyHistoryPage() {
  const { showToast } = useAuth();
  const [allocations, setAllocations] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [allocationFilter, setAllocationFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [editStatuses, setEditStatuses] = useState({});
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [editReason, setEditReason] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    apiClient
      .get("/attendance/faculty/allocations/")
      .then((res) => setAllocations(res.data.results || []))
      .catch(() => {});
  }, []);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/attendance/faculty/sessions/", {
        params: {
          page,
          search: search || undefined,
          allocation: allocationFilter || undefined,
        },
      });
      setSessions(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load attendance history."), "danger");
    } finally {
      setLoading(false);
    }
  }, [page, search, allocationFilter, showToast]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const openSessionDetail = async (sessionId) => {
    setLoadingDetail(true);
    setEditReason("");
    try {
      const res = await apiClient.get(`/attendance/faculty/sessions/${sessionId}/`);
      setDetail(res.data);
      setEditStartTime((res.data.session?.start_time || "").slice(0, 5));
      setEditEndTime((res.data.session?.end_time || "").slice(0, 5));
      const map = {};
      (res.data.records || []).forEach((r) => {
        map[r.student_id] = { status: r.status, remarks: r.remarks || "" };
      });
      setEditStatuses(map);
    } catch (err) {
      showToast(extractApiError(err, "Could not load session details."), "danger");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveChanges = async (e) => {
    e.preventDefault();
    if (!detail) return;
    setSavingEdit(true);
    try {
      const recordsPayload = Object.entries(editStatuses).map(([studentId, val]) => ({
        student: Number(studentId),
        status: val.status,
        remarks: val.remarks,
      }));
      const res = await apiClient.patch(
        `/attendance/faculty/sessions/${detail.session.id}/`,
        {
          start_time: editStartTime || null,
          end_time: editEndTime || null,
          reason: editReason.trim() || "Manual update in attendance history",
          records: recordsPayload,
        }
      );
      setDetail(res.data);
      showToast("Session attendance updated and logged to audit trail.", "success");
      fetchSessions();
    } catch (err) {
      showToast(extractApiError(err, "Failed to update session."), "danger");
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Attendance History & Audit Trail"
        subtitle="Inspect past sessions, modify records with audit logging, and review change history."
      />

      <div className="ct-card p-3 p-lg-4">
        <SearchToolbar
          search={search}
          onSearchChange={(val) => {
            setPage(1);
            setSearch(val);
          }}
          placeholder="Search subject, topic, or period..."
        >
          <select
            className="form-select"
            style={{ width: 260 }}
            value={allocationFilter}
            onChange={(e) => {
              setPage(1);
              setAllocationFilter(e.target.value);
            }}
          >
            <option value="">All Allocated Subjects</option>
            {allocations.map((a) => (
              <option key={a.id} value={a.id}>
                {a.subject_code} - Sec {a.section_name} ({a.course_code})
              </option>
            ))}
          </select>
        </SearchToolbar>

        {loading ? (
          <LoadingSpinner message="Loading attendance sessions..." />
        ) : sessions.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            No attendance sessions recorded yet.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Date &amp; Time</th>
                  <th>Subject &amp; Section</th>
                  <th>Period</th>
                  <th>Present</th>
                  <th>Absent</th>
                  <th>On Duty</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="fw-semibold">{s.date}</div>
                      {s.time_display && (
                        <small className="text-muted">{s.time_display}</small>
                      )}
                    </td>
                    <td>
                      <div className="fw-medium">
                        {s.subject_code} — {s.subject_name}
                      </div>
                      <small className="text-muted">
                        {s.course_code} Sem {s.semester_number} &bull; Sec {s.section_name}
                        {s.topic ? ` • ${s.topic}` : ""}
                      </small>
                    </td>
                    <td>{s.period_label}</td>
                    <td>
                      <span className="badge text-bg-success">{s.present_count}</span>
                    </td>
                    <td>
                      <span className="badge text-bg-danger">{s.absent_count}</span>
                    </td>
                    <td>
                      <span className="badge text-bg-info text-white">{s.on_duty_count}</span>
                    </td>
                    <td className="text-end">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => openSessionDetail(s.id)}
                      >
                        View / Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar count={count} page={page} onPageChange={setPage} />
      </div>

      {/* Session Detail / Edit & Audit Log Modal */}
      {(detail || loadingDetail) && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <div className="modal-header">
                  <div>
                    <h5 className="modal-title fw-bold mb-0">
                      {detail
                        ? `${detail.session.subject_code} (${detail.session.date}${
                            detail.session.time_display ? ` • ${detail.session.time_display}` : ""
                          } • ${detail.session.period_label})`
                        : "Loading Session..."}
                    </h5>
                    {detail && (
                      <small className="text-muted">
                        Section {detail.session.section_name} &bull; Topic:{" "}
                        {detail.session.topic || "None"}
                      </small>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setDetail(null)}
                  />
                </div>
                <div className="modal-body">
                  {loadingDetail ? (
                    <LoadingSpinner message="Loading session details..." />
                  ) : (
                    <>
                      <form onSubmit={handleSaveChanges}>
                        <div className="row g-2 mb-3">
                          <div className="col-6 col-md-3">
                            <label className="form-label small fw-semibold mb-1">Start Time</label>
                            <input
                              type="time"
                              className="form-control form-control-sm"
                              value={editStartTime}
                              onChange={(e) => setEditStartTime(e.target.value)}
                            />
                          </div>
                          <div className="col-6 col-md-3">
                            <label className="form-label small fw-semibold mb-1">End Time</label>
                            <input
                              type="time"
                              className="form-control form-control-sm"
                              value={editEndTime}
                              onChange={(e) => setEditEndTime(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="table-responsive mb-3">
                          <table className="table table-sm table-hover align-middle">
                            <thead className="table-light">
                              <tr>
                                <th>Reg. #</th>
                                <th>Student Name</th>
                                <th>Status</th>
                                <th>Remarks</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(detail.records || []).map((rec) => {
                                const state = editStatuses[rec.student_id] || {
                                  status: rec.status,
                                  remarks: "",
                                };
                                return (
                                  <tr key={rec.id}>
                                    <td className="fw-semibold">{rec.registration_number}</td>
                                    <td>{rec.student_name}</td>
                                    <td>
                                      <select
                                        className="form-select form-select-sm"
                                        style={{ width: 130 }}
                                        value={state.status}
                                        onChange={(e) =>
                                          setEditStatuses((prev) => ({
                                            ...prev,
                                            [rec.student_id]: {
                                              ...state,
                                              status: e.target.value,
                                            },
                                          }))
                                        }
                                      >
                                        <option value="PRESENT">Present</option>
                                        <option value="ABSENT">Absent</option>
                                        <option value="ON_DUTY">On Duty</option>
                                      </select>
                                    </td>
                                    <td>
                                      <input
                                        type="text"
                                        className="form-control form-control-sm"
                                        value={state.remarks}
                                        onChange={(e) =>
                                          setEditStatuses((prev) => ({
                                            ...prev,
                                            [rec.student_id]: {
                                              ...state,
                                              remarks: e.target.value,
                                            },
                                          }))
                                        }
                                      />
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        <div className="d-flex flex-column flex-md-row gap-2 align-items-md-center justify-content-between bg-light p-3 rounded-3 mb-4">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Reason for modification (recorded in audit trail)..."
                            value={editReason}
                            onChange={(e) => setEditReason(e.target.value)}
                          />
                          <button
                            type="submit"
                            className="btn ct-btn-primary btn-sm flex-shrink-0"
                            disabled={savingEdit}
                          >
                            {savingEdit ? "Saving..." : "Save Modifications"}
                          </button>
                        </div>
                      </form>

                      <h6 className="fw-bold mb-2">Modification Audit Trail</h6>
                      {(detail.audit_logs || []).length === 0 ? (
                        <div className="text-muted small">No audit entries yet.</div>
                      ) : (
                        <div className="table-responsive">
                          <table className="table table-sm table-bordered mb-0 small">
                            <thead className="table-light">
                              <tr>
                                <th>When</th>
                                <th>Student</th>
                                <th>Change</th>
                                <th>Modified By</th>
                                <th>Reason</th>
                              </tr>
                            </thead>
                            <tbody>
                              {detail.audit_logs.map((log) => (
                                <tr key={log.id}>
                                  <td>{new Date(log.changed_at).toLocaleString()}</td>
                                  <td>
                                    {log.registration_number} ({log.student_name})
                                  </td>
                                  <td>
                                    <span className="badge text-bg-secondary">
                                      {log.previous_status || "INITIAL"}
                                    </span>{" "}
                                    &rarr;{" "}
                                    <span className="badge text-bg-primary">{log.new_status}</span>
                                  </td>
                                  <td>{log.changed_by_name}</td>
                                  <td>{log.reason || "—"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={() => setDetail(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}
    </div>
  );
}
