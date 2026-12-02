import { useEffect, useState } from "react";
import apiClient from "../../api/client";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

export default function StudentSubjectsPage() {
  const { showToast } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get("/attendance/student/summary/")
      .then((res) => setSummary(res.data))
      .catch((err) =>
        showToast(extractApiError(err, "Failed to load subject attendance."), "danger")
      )
      .finally(() => setLoading(false));
  }, [showToast]);

  if (loading) return <LoadingSpinner message="Calculating subject attendance..." />;

  const threshold = summary?.threshold ?? 75;
  const overall = summary?.overall || {};
  const subjects = summary?.subjects || [];

  return (
    <div>
      <PageHeader
        title="Subject-wise Attendance"
        subtitle={`Automatic calculations against the ${threshold}% eligibility threshold (Present + On Duty counted as attended).`}
        badge={
          overall.percentage !== null && overall.percentage !== undefined
            ? `Overall: ${overall.percentage}%`
            : "No Sessions Yet"
        }
      />

      {subjects.length === 0 ? (
        <div className="ct-card p-5 text-center text-muted small">
          No subjects or attendance records found for your enrollment yet.
        </div>
      ) : (
        <div className="row g-3 g-lg-4">
          {subjects.map((sub) => {
            const hasSessions = sub.total > 0;
            const pct = sub.percentage ?? 0;
            const short = hasSessions && !sub.is_eligible;

            return (
              <div key={sub.subject_id} className="col-12 col-md-6">
                <div className="ct-card p-4 h-100">
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <div>
                      <span className="badge rounded-pill bg-primary bg-opacity-10 text-primary fw-semibold mb-1">
                        {sub.subject_code}
                      </span>
                      <h2 className="h6 fw-bold mb-0">{sub.subject_name}</h2>
                      <small className="text-muted">Faculty: {sub.faculty_name}</small>
                    </div>
                    <div className="text-end">
                      <div className={`h4 fw-bold mb-0 ${short ? "text-danger" : "text-dark"}`}>
                        {hasSessions ? `${sub.percentage}%` : "—"}
                      </div>
                      {hasSessions && (
                        <span
                          className={`badge rounded-pill ${
                            short ? "text-bg-danger" : "text-bg-success"
                          }`}
                        >
                          {short ? "Shortage" : "Eligible"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="progress my-3" style={{ height: 8 }}>
                    <div
                      className={`progress-bar ${short ? "bg-danger" : "bg-success"}`}
                      style={{ width: `${hasSessions ? Math.min(100, pct) : 0}%` }}
                    />
                  </div>

                  <div className="row text-center g-2 small mb-3">
                    <div className="col-3">
                      <div className="bg-light rounded-3 p-2">
                        <div className="fw-bold text-success">{sub.present}</div>
                        <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                          Present
                        </div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="bg-light rounded-3 p-2">
                        <div className="fw-bold text-danger">{sub.absent}</div>
                        <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                          Absent
                        </div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="bg-light rounded-3 p-2">
                        <div className="fw-bold text-info">{sub.on_duty}</div>
                        <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                          On Duty
                        </div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="bg-light rounded-3 p-2">
                        <div className="fw-bold">{sub.total}</div>
                        <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                          Total
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="small">
                    {!hasSessions ? (
                      <span className="text-muted">No classes marked yet.</span>
                    ) : short ? (
                      <span className="text-danger fw-medium">
                        <i className="bi bi-exclamation-circle me-1" />
                        Attend <strong>{sub.classes_needed}</strong> consecutive class(es) to
                        reach {threshold}%.
                      </span>
                    ) : (
                      <span className="text-success fw-medium">
                        <i className="bi bi-check-circle me-1" />
                        You can miss up to <strong>{sub.classes_can_miss}</strong> class(es) and
                        stay &ge; {threshold}%.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
