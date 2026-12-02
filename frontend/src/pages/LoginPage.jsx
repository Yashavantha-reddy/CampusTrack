import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { getDefaultRouteForRole, useAuth } from "../context/AuthContext";
import { extractApiError } from "../utils/apiError";

const DEMO_ACCOUNTS = [
  { role: "Admin", identifier: "admin", password: "Admin@12345" },
  { role: "Faculty", identifier: "faculty1", password: "Faculty@12345" },
  { role: "Student", identifier: "student1", password: "Student@12345" },
];

export default function LoginPage() {
  const { isAuthenticated, user, login, health, checkHealth } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (isAuthenticated && user) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!identifier.trim() || !password) {
      setError("Please enter both your username/email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const loggedInUser = await login(identifier.trim(), password);
      navigate(getDefaultRouteForRole(loggedInUser.role), { replace: true });
    } catch (err) {
      setError(
        extractApiError(
          err,
          "Unable to sign in. Verify your credentials and ensure the backend server is running."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (account) => {
    setIdentifier(account.identifier);
    setPassword(account.password);
    setError("");
  };

  const dbConnected = health?.database === "connected";

  return (
    <div className="min-vh-100 d-flex">
      {/* Left Branding Column */}
      <div className="col-lg-6 d-none d-lg-flex flex-column justify-content-between p-5 ct-login-hero">
        <div className="d-flex align-items-center gap-3">
          <div
            className="rounded-3 d-flex align-items-center justify-content-center text-white fs-4"
            style={{
              width: 48,
              height: 48,
              background: "linear-gradient(135deg, #4f46e5, #818cf8)",
            }}
          >
            <i className="bi bi-mortarboard-fill" />
          </div>
          <div>
            <h2 className="h4 fw-bold mb-0">CampusTrack</h2>
            <small className="text-white-50">Powering the Future of Campus.</small>
          </div>
        </div>

        <div className="my-auto" style={{ maxWidth: 480 }}>
          <span className="badge rounded-pill bg-white bg-opacity-10 text-light px-3 py-2 mb-3">
            Centralized College Attendance Platform
          </span>
          <h1 className="display-6 fw-bold mb-3">
            Precision attendance management for modern institutions.
          </h1>
          <p className="text-white-50 mb-4">
            A unified workspace for administrators, faculty, and students with
            password-protected portal access, dedicated facial recognition
            faculty attendance, and student attendance analytics.
          </p>

          <div className="d-flex flex-column gap-3">
            <div className="d-flex align-items-center gap-3">
              <div className="rounded-circle bg-white bg-opacity-10 p-2 px-3">
                <i className="bi bi-person-bounding-box text-info" />
              </div>
              <div>
                <div className="fw-semibold">Dedicated Faculty Facial Attendance</div>
                <small className="text-white-50">
                  Separate biometric check-in &amp; check-out page with early-logout Admin approval.
                </small>
              </div>
            </div>
            <div className="d-flex align-items-center gap-3">
              <div className="rounded-circle bg-white bg-opacity-10 p-2 px-3">
                <i className="bi bi-graph-up-arrow text-success" />
              </div>
              <div>
                <div className="fw-semibold">Student Attendance &amp; Eligibility</div>
                <small className="text-white-50">
                  Separate faculty workflow for marking class attendance with 75% shortage alerts.
                </small>
              </div>
            </div>
          </div>
        </div>

        <div className="d-flex align-items-center justify-content-between small text-white-50">
          <span>CampusTrack v1.0 &bull; Role-Based Portal</span>
          <button
            type="button"
            onClick={checkHealth}
            className="btn btn-sm btn-outline-light border-opacity-25 rounded-pill px-3"
          >
            <i
              className={`bi me-1 ${
                dbConnected ? "bi-check-circle-fill text-success" : "bi-exclamation-triangle text-warning"
              }`}
            />
            {dbConnected ? "API & PostgreSQL Ready" : "Backend / DB Offline"}
          </button>
        </div>
      </div>

      {/* Right Sign-in Column */}
      <div className="col-12 col-lg-6 d-flex align-items-center justify-content-center p-4 p-sm-5 bg-light">
        <div className="w-100" style={{ maxWidth: 440 }}>
          <div className="d-lg-none text-center mb-4">
            <div
              className="rounded-3 d-inline-flex align-items-center justify-content-center text-white fs-4 mb-2"
              style={{
                width: 48,
                height: 48,
                background: "linear-gradient(135deg, #4f46e5, #6366f1)",
              }}
            >
              <i className="bi bi-mortarboard-fill" />
            </div>
            <h1 className="h4 fw-bold mb-0">CampusTrack</h1>
            <p className="text-muted small mb-0">Powering the Future of Campus.</p>
          </div>

          <div className="ct-card p-4 p-sm-5">
            <div className="mb-4">
              <h2 className="h4 fw-bold mb-1">Sign in to your account</h2>
              <p className="text-muted small mb-0">
                Enter your CampusTrack username or institutional email and password.
              </p>
            </div>

            {error && (
              <div className="alert alert-danger d-flex align-items-start gap-2 small py-2" role="alert">
                <i className="bi bi-exclamation-circle-fill mt-1" />
                <div>{error}</div>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="mb-3">
                <label htmlFor="identifier" className="form-label small fw-semibold">
                  Username or Email
                </label>
                <div className="input-group">
                  <span className="input-group-text bg-white">
                    <i className="bi bi-person text-muted" />
                  </span>
                  <input
                    id="identifier"
                    type="text"
                    className="form-control"
                    placeholder="e.g. admin or admin@campustrack.edu"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>
              </div>

              <div className="mb-4">
                <label htmlFor="password" className="form-label small fw-semibold">
                  Password
                </label>
                <div className="input-group">
                  <span className="input-group-text bg-white">
                    <i className="bi bi-lock text-muted" />
                  </span>
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    className="form-control"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    <i className={`bi ${showPassword ? "bi-eye-slash" : "bi-eye"}`} />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="btn ct-btn-primary w-100 py-2 d-flex align-items-center justify-content-center gap-2"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <span className="spinner-border spinner-border-sm" role="status" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <i className="bi bi-arrow-right" />
                  </>
                )}
              </button>
            </form>

            <hr className="my-4" />

            <div>
              <div className="text-muted small fw-semibold mb-2">
                Seeded Demo Accounts (run <code>seed_demo_users</code>)
              </div>
              <div className="d-flex flex-wrap gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    className="btn btn-sm btn-outline-secondary flex-fill"
                    onClick={() => fillDemo(acc)}
                  >
                    {acc.role}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
