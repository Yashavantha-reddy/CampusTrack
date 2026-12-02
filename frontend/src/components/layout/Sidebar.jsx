import { NavLink } from "react-router-dom";

const ROLE_NAV_ITEMS = {
  ADMIN: [
    { to: "/admin", label: "Dashboard Overview", icon: "bi-speedometer2", end: true },
    { to: "/admin/departments", label: "Departments", icon: "bi-building" },
    { to: "/admin/courses", label: "Courses", icon: "bi-journal-bookmark" },
    { to: "/admin/academic-years", label: "Academic Years", icon: "bi-calendar3" },
    { to: "/admin/sections", label: "Semesters & Sections", icon: "bi-diagram-3" },
    { to: "/admin/faculty", label: "Faculty", icon: "bi-person-badge" },
    { to: "/admin/students", label: "Students", icon: "bi-mortarboard" },
    { to: "/admin/subjects", label: "Subjects & Allocations", icon: "bi-layers" },
    { to: "/admin/attendance", label: "Student Attendance", icon: "bi-clipboard-check" },
    { to: "/admin/faculty-logs", label: "Faculty Attendance & Approvals", icon: "bi-person-bounding-box" },
    { to: "/admin/reports", label: "Reports & Settings", icon: "bi-bar-chart-line" },
  ],
  FACULTY: [
    { to: "/faculty", label: "Dashboard Overview", icon: "bi-speedometer2", end: true },
    { to: "/faculty/facial-attendance", label: "Faculty Attendance (Face ID)", icon: "bi-person-bounding-box" },
    { to: "/faculty/logs", label: "My Attendance Logs", icon: "bi-journal-check" },
    { to: "/faculty/subjects", label: "My Subjects & Sections", icon: "bi-book" },
    { to: "/faculty/mark-attendance", label: "Mark Student Attendance", icon: "bi-check2-square" },
    { to: "/faculty/history", label: "Student Attendance History", icon: "bi-clock-history" },
    { to: "/faculty/requests", label: "Correction Requests", icon: "bi-envelope-check" },
    { to: "/faculty/reports", label: "Reports", icon: "bi-file-earmark-bar-graph" },
  ],
  STUDENT: [
    { to: "/student", label: "Dashboard Overview", icon: "bi-speedometer2", end: true },
    { to: "/student/subjects", label: "Subject-wise Attendance", icon: "bi-pie-chart" },
    { to: "/student/history", label: "Attendance History", icon: "bi-calendar-check" },
    { to: "/student/requests", label: "Correction Requests", icon: "bi-pencil-square" },
    { to: "/student/reports", label: "Download Reports", icon: "bi-download" },
  ],
};

export default function Sidebar({ role, open, onClose }) {
  const navItems = ROLE_NAV_ITEMS[role] || [];

  return (
    <>
      {open && (
        <div
          className="ct-sidebar-backdrop d-lg-none"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside className={`ct-sidebar ${open ? "open" : ""}`}>
        <div className="p-4 border-bottom border-secondary border-opacity-25 d-flex align-items-center justify-content-between">
          <div className="d-flex align-items-center gap-2">
            <div
              className="rounded-3 d-flex align-items-center justify-content-center text-white fw-bold"
              style={{
                width: 38,
                height: 38,
                background: "linear-gradient(135deg, #4f46e5, #6366f1)",
              }}
            >
              <i className="bi bi-mortarboard-fill" />
            </div>
            <div>
              <div className="fw-bold text-white ct-brand-font lh-1">CampusTrack</div>
              <small className="text-secondary" style={{ fontSize: "0.7rem" }}>
                Powering the Future of Campus.
              </small>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-outline-light d-lg-none border-0"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <nav className="flex-grow-1 overflow-auto p-3 d-flex flex-column gap-1">
          <div
            className="text-uppercase text-secondary fw-semibold px-2 mb-2"
            style={{ fontSize: "0.7rem", letterSpacing: "0.06em" }}
          >
            {role} Workspace
          </div>

          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onClose}
              className={({ isActive }) =>
                `ct-nav-link ${isActive ? "active" : ""}`
              }
            >
              <i className={`bi ${item.icon}`} />
              <span>{item.label}</span>
            </NavLink>
          ))}

          <hr className="border-secondary border-opacity-25 my-2" />

          <NavLink
            to="/profile"
            onClick={onClose}
            className={({ isActive }) =>
              `ct-nav-link ${isActive ? "active" : ""}`
            }
          >
            <i className="bi bi-person-gear" />
            <span>Account & Security</span>
          </NavLink>
        </nav>

        <div className="p-3 border-top border-secondary border-opacity-25">
          <div className="rounded-3 bg-white bg-opacity-10 p-2 px-3 small text-light">
            <div className="fw-semibold" style={{ fontSize: "0.78rem" }}>
              CampusTrack Platform
            </div>
            <div className="text-secondary" style={{ fontSize: "0.72rem" }}>
              PostgreSQL &bull; Role-Based Portal
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
