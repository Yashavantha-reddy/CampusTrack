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
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export default function AdminDashboard() {
  const { showToast } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [thresholdInput, setThresholdInput] = useState(75);
  const [institutionInput, setInstitutionInput] = useState("");
  const [shiftStartInput, setShiftStartInput] = useState("09:00");
  const [shiftEndInput, setShiftEndInput] = useState("17:00");
  const [faceThresholdInput, setFaceThresholdInput] = useState(0.55);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadOverview = () => {
    setLoading(true);
    apiClient
      .get("/dashboard/admin/")
      .then((res) => {
        setData(res.data);
        setThresholdInput(res.data?.settings?.attendance_threshold ?? 75);
        setInstitutionInput(res.data?.settings?.institution_name ?? "CampusTrack Institution");
        setShiftStartInput(
          (res.data?.settings?.faculty_shift_start_time || "09:00:00").slice(0, 5)
        );
        setShiftEndInput(
          (res.data?.settings?.faculty_shift_end_time || "17:00:00").slice(0, 5)
        );
        setFaceThresholdInput(res.data?.settings?.face_match_threshold ?? 0.55);
      })
      .catch((err) => {
        setError(extractApiError(err, "Failed to load admin overview."));
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleSettingsSave = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await apiClient.patch("/settings/", {
        institution_name: institutionInput,
        attendance_threshold: Number(thresholdInput),
        faculty_shift_start_time: shiftStartInput,
        faculty_shift_end_time: shiftEndInput,
        face_match_threshold: Number(faceThresholdInput),
      });
      setData((prev) => ({ ...prev, settings: res.data }));
      showToast("Institution settings updated.", "success");
    } catch (err) {
      showToast(extractApiError(err, "Failed to save settings."), "danger");
    } finally {
      setSavingSettings(false);
    }
  };

  if (loading) return <LoadingSpinner message="Loading Admin Dashboard..." />;

  if (error) {
    return (
      <div className="alert alert-danger" role="alert">
        {error}
      </div>
    );
  }

  const metrics = data?.metrics || {};
  const settings = data?.settings || {};
  const breakdown = data?.department_breakdown || [];

  const chartData = {
    labels: breakdown.map((d) => d.code),
    datasets: [
      {
        label: "Students",
        data: breakdown.map((d) => d.students_total),
        backgroundColor: "#4f46e5",
        borderRadius: 6,
      },
      {
        label: "Faculty",
        data: breakdown.map((d) => d.faculty_total),
        backgroundColor: "#0ea5e9",
        borderRadius: 6,
      },
      {
        label: "Courses",
        data: breakdown.map((d) => d.courses_total),
        backgroundColor: "#10b981",
        borderRadius: 6,
      },
    ],
  };

  return (
    <div>
      <PageHeader
        title="Admin Control Center"
        subtitle={`${settings.institution_name || "CampusTrack"} — ${
          data?.current_academic_year
            ? `Active Year: ${data.current_academic_year}`
            : "Configure an active academic year in Academic Years"
        }`}
        badge="Phase 2: Admin Module"
      />

      <div className="row g-3 g-lg-4 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Departments & Courses"
            value={`${metrics.departments_count ?? 0} / ${metrics.courses_count ?? 0}`}
            hint={`${metrics.sections_count ?? 0} active sections`}
            icon="bi-building"
            tone="primary"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Faculty Members"
            value={metrics.faculty_count ?? 0}
            hint={`${metrics.allocations_count ?? 0} subject allocations`}
            icon="bi-person-badge"
            tone="info"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Enrolled Students"
            value={metrics.student_count ?? 0}
            hint={`${metrics.total_users ?? 0} total user accounts`}
            icon="bi-mortarboard"
            tone="success"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Subjects / Threshold"
            value={`${metrics.subjects_count ?? 0} / ${settings.attendance_threshold ?? 75}%`}
            hint="Eligibility threshold"
            icon="bi-layers"
            tone="warning"
          />
        </div>
      </div>

      <div className="row g-4">
        <div className="col-12 col-lg-7">
          <div className="ct-card p-4 h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h6 fw-bold mb-0">Department Distribution</h2>
              <Link to="/admin/departments" className="btn btn-sm btn-outline-primary">
                Manage Departments
              </Link>
            </div>
            {breakdown.length === 0 ? (
              <div className="text-center py-5 text-muted small">
                <i className="bi bi-bar-chart fs-2 d-block mb-2" />
                Add departments, courses, faculty, and students to view live department analytics.
              </div>
            ) : (
              <div style={{ height: 270 }}>
                <Bar
                  data={chartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { position: "bottom" } },
                    scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
                  }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="col-12 col-lg-5">
          <div className="ct-card p-4 h-100">
            <h2 className="h6 fw-bold mb-3">Institution &amp; Eligibility Settings</h2>
            <form onSubmit={handleSettingsSave}>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Institution Name</label>
                <input
                  type="text"
                  className="form-control"
                  value={institutionInput}
                  onChange={(e) => setInstitutionInput(e.target.value)}
                  required
                />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">
                  Attendance Eligibility Threshold (%)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  className="form-control"
                  value={thresholdInput}
                  onChange={(e) => setThresholdInput(e.target.value)}
                  required
                />
                <div className="form-text">
                  Default is 75%. Used for student shortage warnings &amp; predictions.
                </div>
              </div>
              <div className="row g-2 mb-3">
                <div className="col-6">
                  <label className="form-label small fw-semibold">Faculty Shift Start</label>
                  <input
                    type="time"
                    className="form-control"
                    value={shiftStartInput}
                    onChange={(e) => setShiftStartInput(e.target.value)}
                    required
                  />
                </div>
                <div className="col-6">
                  <label className="form-label small fw-semibold">Faculty Shift End</label>
                  <input
                    type="time"
                    className="form-control"
                    value={shiftEndInput}
                    onChange={(e) => setShiftEndInput(e.target.value)}
                    required
                  />
                </div>
                <div className="col-12">
                  <div className="form-text">
                    Faculty logging out before Shift End must submit an early-logout reason.
                  </div>
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">
                  Face Recognition Match Threshold
                </label>
                <input
                  type="number"
                  min={0.3}
                  max={0.8}
                  step={0.01}
                  className="form-control"
                  value={faceThresholdInput}
                  onChange={(e) => setFaceThresholdInput(e.target.value)}
                  required
                />
                <div className="form-text">
                  Euclidean distance limit (0.55 recommended; lower is stricter).
                </div>
              </div>
              <button
                type="submit"
                className="btn ct-btn-primary w-100"
                disabled={savingSettings}
              >
                {savingSettings ? "Saving..." : "Update Institution Settings"}
              </button>
            </form>

            <hr className="my-4" />
            <div className="d-flex flex-wrap gap-2">
              <Link to="/admin/sections" className="btn btn-sm btn-outline-secondary">
                Semesters &amp; Sections
              </Link>
              <Link to="/admin/subjects" className="btn btn-sm btn-outline-secondary">
                Subjects &amp; Allocations
              </Link>
              <Link to="/admin/students" className="btn btn-sm btn-outline-secondary">
                Enroll Students
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
