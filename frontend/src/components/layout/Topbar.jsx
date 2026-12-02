import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiClient from "../../api/client";
import { useAuth } from "../../context/AuthContext";

export default function Topbar({ onMenuToggle }) {
  const { user, health, logout } = useAuth();
  const dbOnline = health?.database === "connected";
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    let active = true;
    apiClient
      .get("/attendance/notifications/")
      .then((res) => {
        if (active) setNotifications(res.data.results || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);

  return (
    <header className="ct-topbar px-3 px-lg-4 py-2 d-flex align-items-center justify-content-between gap-3">
      <div className="d-flex align-items-center gap-2">
        <button
          type="button"
          className="btn btn-light border d-lg-none"
          onClick={onMenuToggle}
          aria-label="Open navigation"
        >
          <i className="bi bi-list fs-5" />
        </button>

        <span
          className={`badge rounded-pill d-inline-flex align-items-center gap-1 px-2 py-1 fw-medium ${
            dbOnline
              ? "bg-success bg-opacity-10 text-success border border-success border-opacity-25"
              : "bg-warning bg-opacity-10 text-warning border border-warning border-opacity-25"
          }`}
          title="PostgreSQL API Connectivity Status"
        >
          <i className={`bi ${dbOnline ? "bi-database-check" : "bi-database-exclamation"}`} />
          <span className="d-none d-sm-inline">
            PostgreSQL: {dbOnline ? "Connected" : "Checking / Offline"}
          </span>
        </span>
      </div>

      <div className="d-flex align-items-center gap-3">
        {/* Notifications Bell Dropdown */}
        <div className="dropdown">
          <button
            type="button"
            className="btn btn-light border position-relative"
            data-bs-toggle="dropdown"
            aria-expanded="false"
            aria-label="Notifications"
          >
            <i className="bi bi-bell" />
            {notifications.length > 0 && (
              <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">
                {notifications.length}
              </span>
            )}
          </button>
          <div
            className="dropdown-menu dropdown-menu-end shadow-lg border-0 rounded-4 p-0"
            style={{ width: 320 }}
          >
            <div className="px-3 py-2 border-bottom fw-bold small d-flex justify-content-between">
              <span>Notifications</span>
              <span className="text-muted fw-normal">{notifications.length} active</span>
            </div>
            <div className="list-group list-group-flush" style={{ maxHeight: 300, overflowY: "auto" }}>
              {notifications.length === 0 ? (
                <div className="p-3 text-center text-muted small">
                  You are all caught up!
                </div>
              ) : (
                notifications.map((n) => (
                  <Link
                    key={n.id}
                    to={n.link}
                    className="list-group-item list-group-item-action py-2 px-3"
                  >
                    <div className="fw-semibold small">{n.title}</div>
                    <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                      {n.message}
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>

        <Link
          to="/profile"
          className="text-decoration-none text-dark d-flex align-items-center gap-2"
        >
          <div
            className="rounded-circle d-flex align-items-center justify-content-center fw-bold text-white"
            style={{
              width: 36,
              height: 36,
              backgroundColor: "#4f46e5",
              fontSize: "0.85rem",
            }}
          >
            {(user?.full_name || user?.username || "U").charAt(0).toUpperCase()}
          </div>
          <div className="d-none d-md-block lh-sm">
            <div className="fw-semibold small">{user?.full_name}</div>
            <div className="d-flex align-items-center gap-1">
              <span
                className={`badge rounded-pill ct-badge-role-${user?.role}`}
                style={{ fontSize: "0.68rem" }}
              >
                {user?.role}
              </span>
              <span className="text-muted" style={{ fontSize: "0.72rem" }}>
                @{user?.username}
              </span>
            </div>
          </div>
        </Link>

        <button
          type="button"
          className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1"
          onClick={logout}
        >
          <i className="bi bi-box-arrow-right" />
          <span className="d-none d-sm-inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
}
