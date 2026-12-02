import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import apiClient from "../../api/client";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

const STATUS_OPTIONS = [
  { value: "PRESENT", label: "Present", activeClass: "btn-success" },
  { value: "ABSENT", label: "Absent", activeClass: "btn-danger" },
  { value: "ON_DUTY", label: "On Duty", activeClass: "btn-info text-white" },
];

export default function MarkAttendancePage() {
  const { showToast } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [allocations, setAllocations] = useState([]);
  const [selectedAllocation, setSelectedAllocation] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  });
  const [endTime, setEndTime] = useState("");
  const [periodLabel, setPeriodLabel] = useState("Session 1");
  const [topic, setTopic] = useState("");

  const [students, setStudents] = useState([]);
  const [statuses, setStatuses] = useState({});
  const [remarks, setRemarks] = useState({});
  const [studentSearch, setStudentSearch] = useState("");

  const [loadingAllocations, setLoadingAllocations] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiClient
      .get("/attendance/faculty/allocations/")
      .then((res) => {
        const list = res.data.results || [];
        setAllocations(list);
        const paramAlloc = searchParams.get("allocation");
        if (paramAlloc && list.some((a) => String(a.id) === String(paramAlloc))) {
          setSelectedAllocation(paramAlloc);
        } else if (list.length > 0) {
          setSelectedAllocation(String(list[0].id));
        }
      })
      .catch((err) => {
        showToast(extractApiError(err, "Failed to load allocations."), "danger");
      })
      .finally(() => setLoadingAllocations(false));
  }, [searchParams, showToast]);

  useEffect(() => {
    if (!selectedAllocation) {
      setStudents([]);
      return;
    }
    setLoadingStudents(true);
    setError("");
    apiClient
      .get(`/attendance/faculty/allocations/${selectedAllocation}/students/`)
      .then((res) => {
        const roster = res.data.students || [];
        setStudents(roster);
        const initialStatuses = {};
        const initialRemarks = {};
        roster.forEach((stu) => {
          initialStatuses[stu.id] = "PRESENT";
          initialRemarks[stu.id] = "";
        });
        setStatuses(initialStatuses);
        setRemarks(initialRemarks);
      })
      .catch((err) => {
        setError(extractApiError(err, "Failed to load student roster."));
      })
      .finally(() => setLoadingStudents(false));
  }, [selectedAllocation]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        s.registration_number.toLowerCase().includes(q) ||
        (s.roll_number || "").toLowerCase().includes(q)
    );
  }, [students, studentSearch]);

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let onDuty = 0;
    students.forEach((s) => {
      const st = statuses[s.id] || "PRESENT";
      if (st === "PRESENT") present += 1;
      else if (st === "ABSENT") absent += 1;
      else if (st === "ON_DUTY") onDuty += 1;
    });
    return { present, absent, onDuty, total: students.length };
  }, [students, statuses]);

  const markAll = (targetStatus) => {
    const next = {};
    students.forEach((s) => {
      next[s.id] = targetStatus;
    });
    setStatuses(next);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!selectedAllocation || students.length === 0) {
      setError("Select an allocation with enrolled students before submitting.");
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post("/attendance/faculty/sessions/", {
        allocation: Number(selectedAllocation),
        date,
        start_time: startTime || null,
        end_time: endTime || null,
        period_label: periodLabel.trim() || "Session 1",
        topic: topic.trim(),
        records: students.map((s) => ({
          student: s.id,
          status: statuses[s.id] || "PRESENT",
          remarks: remarks[s.id] || "",
        })),
      });
      showToast("Attendance session saved to PostgreSQL.", "success");
      navigate("/faculty/history");
    } catch (err) {
      setError(extractApiError(err, "Failed to submit attendance."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingAllocations) return <LoadingSpinner message="Loading subject allocations..." />;

  return (
    <div>
      <PageHeader
        title="Mark Manual Attendance"
        subtitle="Record Present, Absent, or On Duty attendance for your allocated classes."
      />

      {allocations.length === 0 ? (
        <div className="ct-card p-5 text-center text-muted small">
          You have no allocated subjects yet. Ask an administrator to allocate a subject &amp; section to you.
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="ct-card p-3 p-lg-4 mb-4">
            {error && <div className="alert alert-danger small py-2 mb-3">{error}</div>}

            <div className="row g-3">
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Subject &amp; Section</label>
                <select
                  className="form-select"
                  value={selectedAllocation}
                  onChange={(e) => setSelectedAllocation(e.target.value)}
                  required
                >
                  {allocations.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.subject_code} - {a.subject_name} ({a.course_code} Sec {a.section_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-6 col-md-2">
                <label className="form-label small fw-semibold">Class Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
              <div className="col-6 col-md-2">
                <label className="form-label small fw-semibold">Start Time</label>
                <input
                  type="time"
                  className="form-control"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>
              <div className="col-6 col-md-2">
                <label className="form-label small fw-semibold">End Time (Opt.)</label>
                <input
                  type="time"
                  className="form-control"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
              <div className="col-6 col-md-2">
                <label className="form-label small fw-semibold">Period / Session</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Session 1"
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                  required
                />
              </div>
              <div className="col-12">
                <label className="form-label small fw-semibold">Topic Covered (Optional)</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Binary Trees"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="ct-card p-3 p-lg-4">
            <div className="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3 mb-3">
              <div className="input-group" style={{ maxWidth: 360 }}>
                <span className="input-group-text bg-white">
                  <i className="bi bi-search text-muted" />
                </span>
                <input
                  type="search"
                  className="form-control"
                  placeholder="Search student by name or reg #..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                />
              </div>

              <div className="d-flex flex-wrap align-items-center gap-2">
                <span className="badge text-bg-success px-2 py-2">Present: {counts.present}</span>
                <span className="badge text-bg-danger px-2 py-2">Absent: {counts.absent}</span>
                <span className="badge text-bg-info text-white px-2 py-2">
                  On Duty: {counts.onDuty}
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-success ms-lg-2"
                  onClick={() => markAll("PRESENT")}
                  disabled={students.length === 0}
                >
                  <i className="bi bi-check-all me-1" />
                  Mark All Present
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  onClick={() => markAll("ABSENT")}
                  disabled={students.length === 0}
                >
                  Mark All Absent
                </button>
              </div>
            </div>

            {loadingStudents ? (
              <LoadingSpinner message="Loading section students..." />
            ) : students.length === 0 ? (
              <div className="text-center py-5 text-muted small">
                No active students are enrolled in this section yet.
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="text-center py-4 text-muted small">
                No students match &ldquo;{studentSearch}&rdquo;.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Reg. Number</th>
                      <th>Student Name</th>
                      <th>Attendance Status</th>
                      <th style={{ minWidth: 180 }}>Remarks (Optional)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudents.map((stu) => {
                      const current = statuses[stu.id] || "PRESENT";
                      return (
                        <tr key={stu.id}>
                          <td className="fw-semibold">{stu.registration_number}</td>
                          <td>
                            <div className="fw-medium">{stu.full_name}</div>
                            {stu.roll_number && (
                              <small className="text-muted">Roll #{stu.roll_number}</small>
                            )}
                          </td>
                          <td>
                            <div className="btn-group btn-group-sm" role="group">
                              {STATUS_OPTIONS.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  className={`btn ${
                                    current === opt.value
                                      ? opt.activeClass
                                      : "btn-outline-secondary"
                                  }`}
                                  onClick={() =>
                                    setStatuses((prev) => ({ ...prev, [stu.id]: opt.value }))
                                  }
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td>
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="Optional note..."
                              value={remarks[stu.id] || ""}
                              onChange={(e) =>
                                setRemarks((prev) => ({ ...prev, [stu.id]: e.target.value }))
                              }
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="d-flex justify-content-end mt-4 pt-3 border-top">
              <button
                type="submit"
                className="btn ct-btn-primary px-4"
                disabled={submitting || students.length === 0}
              >
                {submitting ? "Saving Attendance..." : `Submit Attendance (${counts.total} Students)`}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
