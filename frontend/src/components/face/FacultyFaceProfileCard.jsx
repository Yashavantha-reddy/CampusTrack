import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";
import FaceCameraBox from "./FaceCameraBox";

export default function FacultyFaceProfileCard() {
  const { showToast, refreshUser } = useAuth();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/auth/faculty/enroll-face/");
      setStatus(res.data);
    } catch {
      // Ignore transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleCapture = async ({ descriptor, snapshot }) => {
    setError("");
    setSaving(true);
    try {
      const res = await apiClient.post("/auth/faculty/enroll-face/", {
        face_descriptor: descriptor,
        face_snapshot: snapshot,
      });
      setStatus((prev) => ({ ...prev, ...res.data }));
      setEnrolling(false);
      await refreshUser();
      showToast("Facial recognition profile updated.", "success");
    } catch (err) {
      setError(extractApiError(err, "Failed to save facial profile."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ct-card p-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h2 className="h6 fw-bold mb-1">
            <i className="bi bi-person-bounding-box me-2 text-primary" />
            Facial Recognition &amp; Shift Schedule
          </h2>
          <p className="text-muted small mb-0">
            Used to verify your identity during faculty login and logout.
          </p>
        </div>
        <button
          type="button"
          className={`btn btn-sm ${enrolling ? "btn-outline-secondary" : "ct-btn-primary"}`}
          onClick={() => {
            setError("");
            setEnrolling((prev) => !prev);
          }}
        >
          {enrolling
            ? "Cancel Camera"
            : status?.has_face_enrolled
            ? "Update Face Scan"
            : "Enroll Face Now"}
        </button>
      </div>

      {loading ? (
        <div className="small text-muted">Loading facial profile...</div>
      ) : (
        <div className="row g-3 align-items-center">
          <div className="col-auto">
            {status?.face_snapshot ? (
              <img
                src={status.face_snapshot}
                alt="Enrolled faculty face"
                className="rounded-3 border"
                style={{ width: 88, height: 88, objectFit: "cover" }}
              />
            ) : (
              <div
                className="rounded-3 border bg-light d-flex align-items-center justify-content-center text-muted"
                style={{ width: 88, height: 88 }}
              >
                <i className="bi bi-person-bounding-box fs-2" />
              </div>
            )}
          </div>
          <div className="col">
            <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
              <span
                className={`badge rounded-pill ${
                  status?.has_face_enrolled ? "text-bg-success" : "text-bg-warning"
                }`}
              >
                {status?.has_face_enrolled ? "Face Enrolled" : "Not Enrolled"}
              </span>
              {status?.face_enrolled_at && (
                <span className="small text-muted">
                  Updated {new Date(status.face_enrolled_at).toLocaleString()}
                </span>
              )}
            </div>
            <div className="small text-muted">
              Assigned Shift Hours:{" "}
              <strong className="text-dark">
                {status?.shift_start_time || "09:00"} – {status?.shift_end_time || "17:00"}
              </strong>{" "}
              (Logging out before end time requires a reason.)
            </div>
          </div>
        </div>
      )}

      {enrolling && (
        <div className="mt-4 pt-3 border-top" style={{ maxWidth: 460 }}>
          {error && <div className="alert alert-danger small py-2 mb-3">{error}</div>}
          <FaceCameraBox
            mode="enroll"
            onCapture={handleCapture}
            busy={saving}
            actionLabel="Save New Face Scan"
          />
        </div>
      )}
    </div>
  );
}
