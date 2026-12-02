import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import ConfirmModal from "../../components/common/ConfirmModal";
import { PaginationBar, SearchToolbar } from "../../components/common/DataTableToolbar";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

const EMPTY_FORM = { code: "", name: "", description: "", is_active: true };

export default function DepartmentsPage() {
  const { showToast } = useAuth();
  const [items, setItems] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/academics/departments/", {
        params: { page, search: search || undefined },
      });
      setItems(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load departments."), "danger");
    } finally {
      setLoading(false);
    }
  }, [page, search, showToast]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setShowModal(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      code: item.code,
      name: item.name,
      description: item.description || "",
      is_active: item.is_active,
    });
    setFormError("");
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      if (editingId) {
        await apiClient.patch(`/academics/departments/${editingId}/`, form);
        showToast("Department updated.", "success");
      } else {
        await apiClient.post("/academics/departments/", form);
        showToast("Department created.", "success");
      }
      setShowModal(false);
      fetchItems();
    } catch (err) {
      setFormError(extractApiError(err, "Unable to save department."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/academics/departments/${deleteTarget.id}/`);
      showToast("Department deleted.", "success");
      setDeleteTarget(null);
      fetchItems();
    } catch (err) {
      showToast(extractApiError(err, "Cannot delete department."), "danger");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Departments"
        subtitle="Manage academic departments across the institution."
        action={
          <button type="button" className="btn ct-btn-primary" onClick={openCreate}>
            <i className="bi bi-plus-lg me-1" />
            Add Department
          </button>
        }
      />

      <div className="ct-card p-3 p-lg-4">
        <SearchToolbar
          search={search}
          onSearchChange={(val) => {
            setPage(1);
            setSearch(val);
          }}
          placeholder="Search by code or name..."
        />

        {loading ? (
          <LoadingSpinner message="Loading departments..." />
        ) : items.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            No departments found. Click <strong>Add Department</strong> to create one.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Code</th>
                  <th>Department Name</th>
                  <th>Courses</th>
                  <th>Faculty</th>
                  <th>Students</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="fw-semibold">{item.code}</td>
                    <td>
                      <div className="fw-medium">{item.name}</div>
                      {item.description && (
                        <small className="text-muted">{item.description}</small>
                      )}
                    </td>
                    <td>{item.courses_count}</td>
                    <td>{item.faculty_count}</td>
                    <td>{item.students_count}</td>
                    <td>
                      <span
                        className={`badge rounded-pill ${
                          item.is_active ? "text-bg-success" : "text-bg-secondary"
                        }`}
                      >
                        {item.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="text-end">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary me-2"
                        onClick={() => openEdit(item)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => setDeleteTarget(item)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar count={count} page={page} onPageChange={setPage} />
      </div>

      {showModal && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <form onSubmit={handleSubmit}>
                  <div className="modal-header">
                    <h5 className="modal-title fw-bold">
                      {editingId ? "Edit Department" : "Add Department"}
                    </h5>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setShowModal(false)}
                    />
                  </div>
                  <div className="modal-body">
                    {formError && (
                      <div className="alert alert-danger small py-2">{formError}</div>
                    )}
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Department Code</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. CSE"
                        value={form.code}
                        onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Department Name</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Computer Science & Engineering"
                        value={form.name}
                        onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Description</label>
                      <textarea
                        className="form-control"
                        rows={2}
                        value={form.description}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, description: e.target.value }))
                        }
                      />
                    </div>
                    <div className="form-check form-switch">
                      <input
                        id="dept-active"
                        className="form-check-input"
                        type="checkbox"
                        checked={form.is_active}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, is_active: e.target.checked }))
                        }
                      />
                      <label htmlFor="dept-active" className="form-check-label small">
                        Department is active
                      </label>
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() => setShowModal(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn ct-btn-primary" disabled={saving}>
                      {saving ? "Saving..." : editingId ? "Update" : "Create"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}

      <ConfirmModal
        show={Boolean(deleteTarget)}
        title="Delete Department"
        message={`Are you sure you want to delete "${deleteTarget?.code} - ${deleteTarget?.name}"?`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
