export function SearchToolbar({ search, onSearchChange, placeholder = "Search...", children }) {
  return (
    <div className="d-flex flex-column flex-md-row gap-2 align-items-md-center justify-content-between mb-3">
      <div className="input-group" style={{ maxWidth: 340 }}>
        <span className="input-group-text bg-white">
          <i className="bi bi-search text-muted" />
        </span>
        <input
          type="search"
          className="form-control"
          placeholder={placeholder}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
      {children && <div className="d-flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function PaginationBar({ count, page, pageSize = 20, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil((count || 0) / pageSize));
  if (!count || totalPages <= 1) return null;

  return (
    <div className="d-flex align-items-center justify-content-between pt-3 border-top mt-3">
      <small className="text-muted">
        Showing page <strong>{page}</strong> of <strong>{totalPages}</strong> ({count} total)
      </small>
      <div className="btn-group btn-group-sm">
        <button
          type="button"
          className="btn btn-outline-secondary"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="btn btn-outline-secondary"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
