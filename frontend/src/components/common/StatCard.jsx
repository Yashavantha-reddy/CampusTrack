export default function StatCard({
  label,
  value,
  hint,
  icon = "bi-grid",
  tone = "primary",
}) {
  const toneClasses = {
    primary: "bg-primary bg-opacity-10 text-primary",
    success: "bg-success bg-opacity-10 text-success",
    info: "bg-info bg-opacity-10 text-info",
    warning: "bg-warning bg-opacity-10 text-warning",
    secondary: "bg-secondary bg-opacity-10 text-secondary",
  };

  return (
    <div className="ct-card p-3 p-lg-4 h-100">
      <div className="d-flex align-items-start justify-content-between gap-3">
        <div>
          <div className="text-muted small fw-medium mb-1">{label}</div>
          <div className="h3 fw-bold mb-1">{value}</div>
          {hint && <div className="small text-muted">{hint}</div>}
        </div>
        <div className={`ct-stat-icon ${toneClasses[tone] || toneClasses.primary}`}>
          <i className={`bi ${icon}`} />
        </div>
      </div>
    </div>
  );
}
