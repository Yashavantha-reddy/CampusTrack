export default function PageHeader({ title, subtitle, badge, action }) {
  return (
    <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
      <div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <h1 className="h4 fw-bold mb-0">{title}</h1>
          {badge && (
            <span className="badge rounded-pill text-bg-light border text-secondary fw-semibold">
              {badge}
            </span>
          )}
        </div>
        {subtitle && <p className="text-muted small mb-0 mt-1">{subtitle}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}
