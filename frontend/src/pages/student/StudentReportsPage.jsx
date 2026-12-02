import { useEffect, useState } from "react";
import apiClient from "../../api/client";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";
import { downloadReportFile } from "../../utils/downloadFile";

export default function StudentReportsPage() {
  const { showToast } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState("");

  useEffect(() => {
    apiClient
      .get("/attendance/student/summary/")
      .then((res) => setSummary(res.data))
      .catch((err) =>
        showToast(extractApiError(err, "Failed to load attendance report preview."), "danger")
      )
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleDownload = async (fmt) => {
    setExporting(fmt);
    try {
      await downloadReportFile(
        "/attendance/student/reports/export/",
        { export_format: fmt },
        `campustrack_attendance_report.${fmt}`
      );
      showToast(`Downloaded ${fmt.toUpperCase()} attendance report.`, "success");
    } catch (err) {
      showToast(extractApiError(err, "Unable to download report."), "danger");
    } finally {
      setExporting("");
    }
  };

  if (loading) return <LoadingSpinner message="Preparing your attendance report..." />;

  const overall = summary?.overall || {};
  const subjects = summary?.subjects || [];
  const threshold = summary?.threshold ?? 75;

  return (
    <div>
      <PageHeader
        title="Download Attendance Reports"
        subtitle="Export your official overall and subject-wise attendance record in PDF or Excel."
        action={
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-outline-danger"
              disabled={Boolean(exporting)}
              onClick={() => handleDownload("pdf")}
            >
              <i className="bi bi-file-earmark-pdf me-1" />
              {exporting === "pdf" ? "Generating..." : "Download PDF"}
            </button>
            <button
              type="button"
              className="btn btn-outline-success"
              disabled={Boolean(exporting)}
              onClick={() => handleDownload("xlsx")}
            >
              <i className="bi bi-file-earmark-excel me-1" />
              {exporting === "xlsx" ? "Generating..." : "Download Excel"}
            </button>
          </div>
        }
      />

      <div className="ct-card p-3 p-lg-4 mb-4">
        <div className="d-flex flex-wrap gap-4 align-items-center justify-content-between">
          <div>
            <div className="text-muted small">Overall Attendance</div>
            <div className="h4 fw-bold mb-0">
              {overall.percentage !== null && overall.percentage !== undefined
                ? `${overall.percentage}%`
                : "No Records"}
            </div>
          </div>
          <div>
            <div className="text-muted small">Attended / Total</div>
            <div className="h5 fw-bold mb-0">
              {overall.attended || 0} / {overall.total || 0}
            </div>
          </div>
          <div>
            <div className="text-muted small">Required Threshold</div>
            <div className="h5 fw-bold mb-0">{threshold}%</div>
          </div>
          <div>
            <span
              className={`badge rounded-pill px-3 py-2 ${
                overall.total === 0
                  ? "text-bg-secondary"
                  : overall.is_eligible
                  ? "text-bg-success"
                  : "text-bg-danger"
              }`}
            >
              {overall.total === 0
                ? "Awaiting Classes"
                : overall.is_eligible
                ? "Eligible"
                : `Shortage (Need ${overall.classes_needed})`}
            </span>
          </div>
        </div>
      </div>

      <div className="ct-card p-3 p-lg-4">
        <h2 className="h6 fw-bold mb-3">Report Preview</h2>
        {subjects.length === 0 ? (
          <div className="text-center py-4 text-muted small">No subject records available yet.</div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Code</th>
                  <th>Subject Name</th>
                  <th>Faculty</th>
                  <th>Present</th>
                  <th>Absent</th>
                  <th>On Duty</th>
                  <th>Total</th>
                  <th>Percentage</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((s) => (
                  <tr key={s.subject_id}>
                    <td className="fw-semibold">{s.subject_code}</td>
                    <td>{s.subject_name}</td>
                    <td className="small">{s.faculty_name}</td>
                    <td className="text-success">{s.present}</td>
                    <td className="text-danger">{s.absent}</td>
                    <td className="text-info">{s.on_duty}</td>
                    <td>{s.total}</td>
                    <td className="fw-bold">
                      {s.percentage !== null ? `${s.percentage}%` : "N/A"}
                    </td>
                    <td>
                      {s.total === 0 ? (
                        <span className="badge text-bg-light border text-secondary">
                          No Sessions
                        </span>
                      ) : s.is_eligible ? (
                        <span className="badge text-bg-success">Eligible</span>
                      ) : (
                        <span className="badge text-bg-danger">
                          Need {s.classes_needed}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
