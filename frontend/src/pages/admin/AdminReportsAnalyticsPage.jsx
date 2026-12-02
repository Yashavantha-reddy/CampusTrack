import { useCallback, useEffect, useState } from "react";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import apiClient from "../../api/client";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import StatCard from "../../components/common/StatCard";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";
import { downloadReportFile } from "../../utils/downloadFile";

ChartJS.register(ArcElement, CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export default function AdminReportsAnalyticsPage() {
  const { showToast } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [deptFilter, setDeptFilter] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState("");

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

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/attendance/admin/analytics/", {
        params: {
          department: deptFilter || undefined,
          course: courseFilter || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        },
      });
      setAnalytics(res.data);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load analytics."), "danger");
    } finally {
      setLoading(false);
    }
  }, [deptFilter, courseFilter, dateFrom, dateTo, showToast]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleExport = async (fmt) => {
    setExporting(fmt);
    try {
      await downloadReportFile(
        "/attendance/admin/reports/export/",
        {
          export_format: fmt,
          department: deptFilter || undefined,
          course: courseFilter || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        },
        `campustrack_admin_report.${fmt}`
      );
      showToast(`Downloaded ${fmt.toUpperCase()} report.`, "success");
    } catch (err) {
      showToast(extractApiError(err, "Failed to export report."), "danger");
    } finally {
      setExporting("");
    }
  };

  const overall = analytics?.overall || {};
  const deptStats = analytics?.department_attendance || [];
  const shortages = analytics?.shortage_students || [];
  const threshold = analytics?.threshold ?? 75;

  const doughnutData = {
    labels: ["Present", "Absent", "On Duty"],
    datasets: [
      {
        data: [overall.present || 0, overall.absent || 0, overall.on_duty || 0],
        backgroundColor: ["#10b981", "#ef4444", "#06b6d4"],
        borderWidth: 0,
      },
    ],
  };

  const deptBarData = {
    labels: deptStats.map((d) => d.code),
    datasets: [
      {
        label: "Attendance %",
        data: deptStats.map((d) => (d.percentage === null ? 0 : d.percentage)),
        backgroundColor: "#4f46e5",
        borderRadius: 6,
      },
    ],
  };

  return (
    <div>
      <PageHeader
        title="Reports & Analytics"
        subtitle="Institution-wide attendance distribution, shortage watchlist, and PDF/Excel exports."
        action={
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-outline-danger"
              disabled={Boolean(exporting)}
              onClick={() => handleExport("pdf")}
            >
              <i className="bi bi-file-earmark-pdf me-1" />
              {exporting === "pdf" ? "Generating..." : "Export PDF"}
            </button>
            <button
              type="button"
              className="btn btn-outline-success"
              disabled={Boolean(exporting)}
              onClick={() => handleExport("xlsx")}
            >
              <i className="bi bi-file-earmark-excel me-1" />
              {exporting === "xlsx" ? "Generating..." : "Export Excel"}
            </button>
          </div>
        }
      />

      <div className="ct-card p-3 mb-4">
        <div className="row g-2 align-items-end">
          <div className="col-md-3">
            <label className="form-label small fw-semibold mb-1">Department</label>
            <select
              className="form-select form-select-sm"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} - {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold mb-1">Course</label>
            <select
              className="form-select form-select-sm"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} - {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold mb-1">From Date</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="col-md-3">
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

      {loading ? (
        <LoadingSpinner message="Computing analytics..." />
      ) : (
        <>
          <div className="row g-3 g-lg-4 mb-4">
            <div className="col-12 col-sm-6 col-xl-3">
              <StatCard
                label="Institution Attendance"
                value={overall.percentage !== null ? `${overall.percentage}%` : "No Data"}
                hint={`${overall.attended || 0} / ${overall.total || 0} records`}
                icon="bi-graph-up"
                tone="primary"
              />
            </div>
            <div className="col-12 col-sm-6 col-xl-3">
              <StatCard
                label="Students Evaluated"
                value={analytics?.total_students_evaluated ?? 0}
                hint={`Eligibility target: ${threshold}%`}
                icon="bi-people"
                tone="info"
              />
            </div>
            <div className="col-12 col-sm-6 col-xl-3">
              <StatCard
                label="Shortage Cases"
                value={shortages.length}
                hint={`Students below ${threshold}%`}
                icon="bi-exclamation-triangle"
                tone="warning"
              />
            </div>
            <div className="col-12 col-sm-6 col-xl-3">
              <StatCard
                label="Pending Corrections"
                value={analytics?.pending_corrections ?? 0}
                hint="Awaiting faculty review"
                icon="bi-envelope-check"
                tone="secondary"
              />
            </div>
          </div>

          <div className="row g-4 mb-4">
            <div className="col-12 col-lg-5">
              <div className="ct-card p-4 h-100">
                <h2 className="h6 fw-bold mb-3">Attendance Status Breakdown</h2>
                {overall.total === 0 ? (
                  <div className="text-center py-5 text-muted small">
                    No attendance records logged yet.
                  </div>
                ) : (
                  <div style={{ height: 250 }}>
                    <Doughnut
                      data={doughnutData}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { position: "bottom" } },
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="col-12 col-lg-7">
              <div className="ct-card p-4 h-100">
                <h2 className="h6 fw-bold mb-3">Department Attendance Rate (%)</h2>
                {deptStats.length === 0 ? (
                  <div className="text-center py-5 text-muted small">
                    No department attendance data available.
                  </div>
                ) : (
                  <div style={{ height: 250 }}>
                    <Bar
                      data={deptBarData}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: { y: { beginAtZero: true, max: 100 } },
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="ct-card p-4">
            <h2 className="h6 fw-bold mb-3">
              Shortage Watchlist (Below {threshold}% Threshold)
            </h2>
            {shortages.length === 0 ? (
              <div className="text-muted small">
                No students are currently below the {threshold}% eligibility threshold.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Reg. #</th>
                      <th>Student Name</th>
                      <th>Course &amp; Section</th>
                      <th>Attended / Total</th>
                      <th>Current %</th>
                      <th>Classes Needed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shortages.map((s) => (
                      <tr key={s.student_id}>
                        <td className="fw-semibold">{s.registration_number}</td>
                        <td>{s.full_name}</td>
                        <td>
                          {s.course_code} Sem {s.semester_number} - Sec {s.section_name}
                        </td>
                        <td>
                          {s.attended} / {s.total}
                        </td>
                        <td>
                          <span className="badge text-bg-danger">{s.percentage}%</span>
                        </td>
                        <td className="text-danger fw-medium">+{s.classes_needed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
