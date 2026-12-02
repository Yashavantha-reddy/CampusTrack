import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";
import { downloadReportFile } from "../../utils/downloadFile";

export default function FacultyReportsPage() {
  const { showToast } = useAuth();
  const [allocations, setAllocations] = useState([]);
  const [selectedAllocation, setSelectedAllocation] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState("");

  useEffect(() => {
    apiClient
      .get("/attendance/faculty/allocations/")
      .then((res) => {
        const list = res.data.results || [];
        setAllocations(list);
        if (list.length > 0) setSelectedAllocation(String(list[0].id));
        else setLoading(false);
      })
      .catch((err) => {
        showToast(extractApiError(err, "Failed to load allocations."), "danger");
        setLoading(false);
      });
  }, [showToast]);

  const fetchSummary = useCallback(async () => {
    if (!selectedAllocation) return;
    setLoading(true);
    try {
      const res = await apiClient.get("/attendance/faculty/reports/summary/", {
        params: {
          allocation: selectedAllocation,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        },
      });
      setReportData(res.data);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load report summary."), "danger");
    } finally {
      setLoading(false);
    }
  }, [selectedAllocation, dateFrom, dateTo, showToast]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const handleExport = async (fmt) => {
    if (!selectedAllocation) return;
    setExporting(fmt);
    try {
      await downloadReportFile(
        "/attendance/faculty/reports/export/",
        {
          export_format: fmt,
          allocation: selectedAllocation,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        },
        `campustrack_faculty_report.${fmt}`
      );
      showToast(`Downloaded ${fmt.toUpperCase()} report.`, "success");
    } catch (err) {
      showToast(extractApiError(err, "Failed to download report."), "danger");
    } finally {
      setExporting("");
    }
  };

  const rows = reportData?.rows || [];
  const threshold = reportData?.threshold ?? 75;

  return (
    <div>
      <PageHeader
        title="Faculty Attendance Reports"
        subtitle="Preview student-wise attendance percentages and export PDF or Excel reports."
        action={
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-outline-danger"
              disabled={!selectedAllocation || Boolean(exporting)}
              onClick={() => handleExport("pdf")}
            >
              <i className="bi bi-file-earmark-pdf me-1" />
              {exporting === "pdf" ? "Generating..." : "Export PDF"}
            </button>
            <button
              type="button"
              className="btn btn-outline-success"
              disabled={!selectedAllocation || Boolean(exporting)}
              onClick={() => handleExport("xlsx")}
            >
              <i className="bi bi-file-earmark-excel me-1" />
              {exporting === "xlsx" ? "Generating..." : "Export Excel"}
            </button>
          </div>
        }
      />

      {allocations.length === 0 ? (
        <div className="ct-card p-5 text-center text-muted small">
          No active subject allocations found.
        </div>
      ) : (
        <>
          <div className="ct-card p-3 mb-4">
            <div className="row g-2 align-items-end">
              <div className="col-md-6">
                <label className="form-label small fw-semibold mb-1">Subject &amp; Section</label>
                <select
                  className="form-select form-select-sm"
                  value={selectedAllocation}
                  onChange={(e) => setSelectedAllocation(e.target.value)}
                >
                  {allocations.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.subject_code} - {a.subject_name} ({a.course_code} Sec {a.section_name})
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

          <div className="ct-card p-3 p-lg-4">
            {loading ? (
              <LoadingSpinner message="Loading section report..." />
            ) : rows.length === 0 ? (
              <div className="text-center py-5 text-muted small">
                No students enrolled in this section.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Reg. #</th>
                      <th>Student Name</th>
                      <th>Present</th>
                      <th>Absent</th>
                      <th>On Duty</th>
                      <th>Total</th>
                      <th>Attendance %</th>
                      <th>Eligibility ({threshold}%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.student_id}>
                        <td className="fw-semibold">{r.registration_number}</td>
                        <td>{r.full_name}</td>
                        <td className="text-success fw-medium">{r.present}</td>
                        <td className="text-danger fw-medium">{r.absent}</td>
                        <td className="text-info fw-medium">{r.on_duty}</td>
                        <td>{r.total}</td>
                        <td className="fw-bold">
                          {r.percentage !== null ? `${r.percentage}%` : "N/A"}
                        </td>
                        <td>
                          {r.total === 0 ? (
                            <span className="badge text-bg-light border text-secondary">
                              No Sessions
                            </span>
                          ) : r.is_eligible ? (
                            <span className="badge text-bg-success">Eligible</span>
                          ) : (
                            <span className="badge text-bg-danger">
                              Shortage (Need {r.classes_needed})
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
        </>
      )}
    </div>
  );
}
