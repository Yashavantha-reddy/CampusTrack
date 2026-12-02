import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import { PaginationBar, SearchToolbar } from "../../components/common/DataTableToolbar";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

export default function AdminAttendanceMonitorPage() {
  const { showToast } = useAuth();
  const [tab, setTab] = useState("sessions");

  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiClient.get("/academics/departments/", { params: { page_size: 200 } }),
      apiClient.get("/academics/courses/", { params: { page_size: 200 } }),
    ])
      .then(([dRes, cRes]) => {
        setDepartments(dRes.data.results || []);
        setCourses(cRes.data.results || []);
      })
      .catch(() => {});
  }, []);

  const fetchMonitorData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/attendance/admin/monitor/", {
        params: {
          page,
          search: search || undefined,
          department: deptFilter || undefined,
          course: courseFilter || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        },
      });
      setSessions(res.data.results || []);
      setAuditLogs(res.data.audit_logs || []);
      setCount(res.data.count || 0);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load attendance monitor."), "danger");
    } finally {
      setLoading(false);
    }
  }, [page, search, deptFilter, courseFilter, dateFrom, dateTo, showToast]);

  useEffect(() => {
    fetchMonitorData();
  }, [fetchMonitorData]);

  return (
    <div>
      <PageHeader
        title="Attendance Monitoring & Audit Trail"
        subtitle="Inspect institution-wide attendance sessions and all record modification logs."
      />

      <ul className="nav nav-pills mb-3 gap-2">
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${tab === "sessions" ? "active" : ""}`}
            onClick={() => setTab("sessions")}
          >
            Class Sessions ({count})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${tab === "audit" ? "active" : ""}`}
            onClick={() => setTab("audit")}
          >
            Audit Trail ({auditLogs.length})
          </button>
        </li>
      </ul>

      <div className="ct-card p-3 p-lg-4">
        {tab === "sessions" && (
          <SearchToolbar
            search={search}
            onSearchChange={(val) => {
              setPage(1);
              setSearch(val);
            }}
            placeholder="Search subject or faculty..."
          >
            <select
              className="form-select"
              style={{ width: 170 }}
              value={deptFilter}
              onChange={(e) => {
                setPage(1);
                setDeptFilter(e.target.value);
              }}
            >
              <option value="">All Depts</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code}
                </option>
              ))}
            </select>
            <select
              className="form-select"
              style={{ width: 180 }}
              value={courseFilter}
              onChange={(e) => {
                setPage(1);
                setCourseFilter(e.target.value);
              }}
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
            <input
              type="date"
              className="form-control"
              style={{ width: 150 }}
              value={dateFrom}
              onChange={(e) => {
                setPage(1);
                setDateFrom(e.target.value);
              }}
              title="From date"
            />
            <input
              type="date"
              className="form-control"
              style={{ width: 150 }}
              value={dateTo}
              onChange={(e) => {
                setPage(1);
                setDateTo(e.target.value);
              }}
              title="To date"
            />
          </SearchToolbar>
        )}

        {loading ? (
          <LoadingSpinner message="Loading monitoring data..." />
        ) : tab === "sessions" ? (
          sessions.length === 0 ? (
            <div className="text-center py-5 text-muted small">
              No attendance sessions found for the selected filters.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Date &amp; Period</th>
                    <th>Subject</th>
                    <th>Course &amp; Section</th>
                    <th>Faculty</th>
                    <th>Present</th>
                    <th>Absent</th>
                    <th>On Duty</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="fw-semibold">{s.date}</div>
                        <small className="text-muted">
                          {s.time_display ? `${s.time_display} • ` : ""}
                          {s.period_label}
                        </small>
                      </td>
                      <td>
                        <div className="fw-medium">
                          {s.subject_code} — {s.subject_name}
                        </div>
                        {s.topic && <small className="text-muted">{s.topic}</small>}
                      </td>
                      <td>
                        {s.course_code} Sem {s.semester_number} - Sec {s.section_name}
                      </td>
                      <td className="small">{s.faculty_name}</td>
                      <td>
                        <span className="badge text-bg-success">{s.present_count}</span>
                      </td>
                      <td>
                        <span className="badge text-bg-danger">{s.absent_count}</span>
                      </td>
                      <td>
                        <span className="badge text-bg-info text-white">{s.on_duty_count}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : auditLogs.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            No attendance modification logs recorded yet.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Timestamp</th>
                  <th>Student</th>
                  <th>Status Transition</th>
                  <th>Changed By</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="small">{new Date(log.changed_at).toLocaleString()}</td>
                    <td>
                      <div className="fw-medium small">{log.student_name}</div>
                      <small className="text-muted">{log.registration_number}</small>
                    </td>
                    <td>
                      <span className="badge text-bg-secondary">
                        {log.previous_status || "INITIAL"}
                      </span>{" "}
                      &rarr; <span className="badge text-bg-primary">{log.new_status}</span>
                    </td>
                    <td className="small">{log.changed_by_name}</td>
                    <td className="small text-muted">{log.reason || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "sessions" && (
          <PaginationBar count={count} page={page} onPageChange={setPage} />
        )}
      </div>
    </div>
  );
}
