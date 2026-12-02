import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import apiClient from "../../api/client";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import StatCard from "../../components/common/StatCard";
import TelegramConnectCard from "../../components/student/TelegramConnectCard";
import { extractApiError } from "../../utils/apiError";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export default function StudentDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiClient
      .get("/dashboard/student/")
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, "Failed to load student overview."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingSpinner message="Loading Student Portal..." />;

  if (error) {
    return (
      <div className="alert alert-danger" role="alert">
        {error}
      </div>
    );
  }

  const metrics = data?.metrics || {};
  const settings = data?.settings || {};
  const profile = data?.student_profile;
  const overall = data?.overall;
  const subjects = data?.subjects || [];
  const shortages = data?.shortage_subjects || [];
  const threshold = settings.attendance_threshold ?? 75;

  const hasRecords = overall && overall.total > 0;
  const isShortage = hasRecords && !overall.is_eligible;

  const chartData = {
    labels: subjects.map((s) => s.subject_code),
    datasets: [
      {
        label: "Attendance %",
        data: subjects.map((s) => (s.percentage === null ? 0 : s.percentage)),
        backgroundColor: subjects.map((s) =>
          s.percentage === null || s.percentage >= threshold ? "#4f46e5" : "#dc2626"
        ),
        borderRadius: 6,
      },
    ],
  };

  return (
    <div>
      <PageHeader
        title={`Hello, ${data?.user?.full_name || "Student"}`}
        subtitle={
          profile
            ? `${profile.registration_number} • ${
                profile.enrolled_courses && profile.enrolled_courses.length > 0
                  ? profile.enrolled_courses.map((c) => c.label).join(" | ")
                  : `${profile.course_code} Sem ${profile.semester_number} - Sec ${profile.section_name} (${profile.academic_year_name})`
              }`
            : "Track your attendance percentage, shortage status, and correction requests."
        }
        badge="Phase 4: Student Module"
        action={
          <Link to="/student/history" className="btn ct-btn-primary">
            <i className="bi bi-calendar-check me-1" />
            Attendance History
          </Link>
        }
      />

      {isShortage && (
        <div
          className="alert alert-danger d-flex align-items-start gap-3 rounded-4 border-0 shadow-sm mb-4"
          role="alert"
        >
          <i className="bi bi-exclamation-triangle-fill fs-4 mt-1" />
          <div>
            <div className="fw-bold">Attendance Shortage Warning</div>
            <div className="small">
              Your overall attendance is <strong>{overall.percentage}%</strong>, which is below
              the required <strong>{threshold}%</strong> eligibility threshold. You must attend{" "}
              <strong>{overall.classes_needed}</strong> consecutive classes to reach {threshold}%.
            </div>
          </div>
        </div>
      )}

      {!isShortage && hasRecords && (
        <div
          className="alert alert-success d-flex align-items-start gap-3 rounded-4 border-0 shadow-sm mb-4"
          role="alert"
        >
          <i className="bi bi-check-circle-fill fs-4 mt-1" />
          <div>
            <div className="fw-bold">Eligibility Status: On Track</div>
            <div className="small">
              Your overall attendance is <strong>{overall.percentage}%</strong> (threshold:{" "}
              {threshold}%). You can miss up to <strong>{overall.classes_can_miss}</strong>{" "}
              upcoming class(es) while staying eligible.
            </div>
          </div>
        </div>
      )}

      <div className="row g-3 g-lg-4 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Overall Attendance"
            value={!hasRecords ? "No Records" : `${overall.percentage}%`}
            hint={
              hasRecords
                ? `${overall.attended} attended of ${overall.total} sessions`
                : "Awaiting faculty sessions"
            }
            icon="bi-pie-chart"
            tone={isShortage ? "warning" : "primary"}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Required Eligibility"
            value={`${threshold}%`}
            hint={
              hasRecords
                ? isShortage
                  ? `Need ${overall.classes_needed} classes`
                  : `Margin: ${overall.classes_can_miss} classes`
                : "Institution minimum target"
            }
            icon="bi-shield-check"
            tone="success"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Enrolled Subjects"
            value={metrics.enrolled_subjects ?? 0}
            hint={`${shortages.length} subject(s) below ${threshold}%`}
            icon="bi-journal-text"
            tone="info"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Correction Requests"
            value={metrics.pending_requests ?? 0}
            hint="Pending faculty review"
            icon="bi-pencil-square"
            tone="warning"
          />
        </div>
      </div>

      <div className="row g-4">
        <div className="col-12 col-lg-7">
          <div className="ct-card p-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h6 fw-bold mb-0">Subject-wise Attendance Percentage</h2>
              <Link to="/student/subjects" className="btn btn-sm btn-outline-primary">
                Detailed Breakdown
              </Link>
            </div>
            {subjects.length === 0 ? (
              <div className="text-center py-5 text-muted small">
                No subjects allocated to your section yet.
              </div>
            ) : (
              <div style={{ height: 260 }}>
                <Bar
                  data={chartData}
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

        <div className="col-12 col-lg-5">
          <div className="ct-card p-4 h-100">
            <h2 className="h6 fw-bold mb-3">Subject Shortage Alerts &amp; Quick Links</h2>
            {shortages.length === 0 ? (
              <p className="text-muted small mb-4">
                {hasRecords
                  ? `Great job! None of your subjects are currently below ${threshold}%.`
                  : "No attendance shortage alerts yet."}
              </p>
            ) : (
              <ul className="list-group list-group-flush mb-4">
                {shortages.map((sub) => (
                  <li
                    key={sub.subject_id}
                    className="list-group-item px-0 d-flex justify-content-between align-items-center"
                  >
                    <div>
                      <div className="fw-semibold small">
                        {sub.subject_code} — {sub.subject_name}
                      </div>
                      <small className="text-danger">
                        Attend {sub.classes_needed} more class(es) to reach {threshold}%
                      </small>
                    </div>
                    <span className="badge text-bg-danger">{sub.percentage}%</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="d-grid gap-2">
              <Link to="/student/subjects" className="btn btn-outline-primary text-start">
                <i className="bi bi-pie-chart me-2" />
                View Subject-wise Attendance
              </Link>
              <Link to="/student/history" className="btn btn-outline-primary text-start">
                <i className="bi bi-calendar-check me-2" />
                View Attendance History
              </Link>
              <Link to="/student/requests" className="btn btn-outline-secondary text-start">
                <i className="bi bi-pencil-square me-2" />
                Submit Correction Request
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <TelegramConnectCard />
      </div>
    </div>
  );
}
