import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

export default function TelegramConnectCard() {
  const { showToast } = useAuth();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await apiClient.get("/attendance/student/telegram/");
      setStatusData(res.data);
    } catch {
      setStatusData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleVerify = async () => {
    setBusy(true);
    try {
      const res = await apiClient.post("/attendance/student/telegram/verify/");
      setStatusData(res.data);
      showToast(res.data.detail || "Telegram connected!", "success");
    } catch (err) {
      showToast(extractApiError(err, "Could not verify Telegram link yet."), "warning");
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    try {
      const res = await apiClient.post("/attendance/student/telegram/disconnect/");
      setStatusData(res.data);
      showToast("Telegram alerts disconnected.", "info");
    } catch (err) {
      showToast(extractApiError(err, "Failed to disconnect Telegram."), "danger");
    } finally {
      setBusy(false);
    }
  };

  if (loading || !statusData) return null;

  return (
    <div className="ct-card p-4">
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <i className="bi bi-telegram text-primary fs-5" />
            <h2 className="h6 fw-bold mb-0">Instant Telegram Absence Alerts</h2>
            <span
              className={`badge rounded-pill ${
                statusData.is_connected ? "text-bg-success" : "text-bg-secondary"
              }`}
            >
              {statusData.is_connected ? "Connected" : "Not Connected"}
            </span>
          </div>
          <p className="text-muted small mb-0">
            {statusData.is_connected
              ? `Connected to @${statusData.bot_username}. You will receive instant Telegram alerts if marked Absent or when correction requests are reviewed.`
              : `Step 1: Open @${statusData.bot_username} and tap Start. Step 2: Click Verify Connection below.`}
          </p>
        </div>

        <div className="d-flex flex-wrap gap-2 flex-shrink-0">
          {!statusData.is_connected ? (
            <>
              <a
                href={statusData.link_url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-outline-primary btn-sm"
              >
                <i className="bi bi-telegram me-1" />
                1. Open @{statusData.bot_username}
              </a>
              <button
                type="button"
                className="btn ct-btn-primary btn-sm"
                onClick={handleVerify}
                disabled={busy}
              >
                {busy ? "Checking..." : "2. Verify Connection"}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-outline-danger btn-sm"
              onClick={handleDisconnect}
              disabled={busy}
            >
              {busy ? "Disconnecting..." : "Disconnect Telegram"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
