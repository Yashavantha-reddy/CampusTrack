import { Link } from "react-router-dom";
import { getDefaultRouteForRole, useAuth } from "../context/AuthContext";

export default function UnauthorizedPage() {
  const { user } = useAuth();
  const homeRoute = user ? getDefaultRouteForRole(user.role) : "/login";

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center p-4 bg-light">
      <div className="ct-card p-5 text-center" style={{ maxWidth: 460 }}>
        <div className="rounded-circle bg-danger bg-opacity-10 text-danger d-inline-flex align-items-center justify-content-center mb-3" style={{ width: 64, height: 64 }}>
          <i className="bi bi-shield-exclamation fs-2" />
        </div>
        <h1 className="h4 fw-bold mb-2">Access Restricted (403)</h1>
        <p className="text-muted small mb-4">
          Your current role ({user?.role || "Guest"}) does not have permission to access this section.
        </p>
        <Link to={homeRoute} className="btn ct-btn-primary px-4">
          Return to My Dashboard
        </Link>
      </div>
    </div>
  );
}
