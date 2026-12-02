import { Link } from "react-router-dom";
import PageHeader from "../components/common/PageHeader";
import { getDefaultRouteForRole, useAuth } from "../context/AuthContext";

export default function PlaceholderModulePage({
  title,
  description,
  phaseLabel,
  icon = "bi-layers",
}) {
  const { user } = useAuth();
  const homeRoute = getDefaultRouteForRole(user?.role);

  return (
    <div>
      <PageHeader title={title} subtitle={description} badge={phaseLabel} />
      <div className="ct-card p-4 p-lg-5 text-center">
        <div
          className="rounded-circle bg-primary bg-opacity-10 text-primary d-inline-flex align-items-center justify-content-center mb-3"
          style={{ width: 64, height: 64 }}
        >
          <i className={`bi ${icon} fs-2`} />
        </div>
        <h2 className="h5 fw-bold mb-2">{title}</h2>
        <p className="text-muted mx-auto mb-4" style={{ maxWidth: 520 }}>
          {description} This workspace route is wired into the role-based shell in{" "}
          <strong>Phase 1 (Foundation)</strong> and will be implemented with full
          PostgreSQL CRUD and workflows in <strong>{phaseLabel}</strong>.
        </p>
        <Link to={homeRoute} className="btn ct-btn-primary">
          Back to Overview
        </Link>
      </div>
    </div>
  );
}
