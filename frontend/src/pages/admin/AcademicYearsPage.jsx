import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import ConfirmModal from "../../components/common/ConfirmModal";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

const EMPTY_FORM = {
  name: "",
  start_date: "",
  end_date: "",
  is_current: false,
  is_active: true,
};

export default function AcademicYearsPage() {
  const { showToast } = useAuth();
  const [items, setItems] = useState([]);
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
      const res = await apiClient.get("/academics/academic-years/", {
        params: { page_size: 100 },
      });
      setItems(res.data.results || []);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load academic years."), "danger");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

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
      name: item.name,
      start_date: item.start_date,
      end_date: item.end_date,
      is_current: item.is_current,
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
        await apiClient.patch(`/academics/academic-years/${editingId}/`, form);
        showToast("Academic year updated.", "success");
      } else {
        await apiClient.post("/academics/academic-years/", form);
        showToast("Academic year created.", "success");
      }
      setShowModal(false);
      fetchItems();
    } catch (err) {
      setFormError(extractApiError(err, "Unable to save academic year."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/academics/academic-years/${deleteTarget.id}/`);
      showToast("Academic year deleted.", "success");
      setDeleteTarget(null);
      fetchItems();
    } catch (err) {
      showToast(extractApiError(err, "Cannot delete academic year."), "danger");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Academic Years"
        subtitle="Configure institutional academic calendars and mark the active year."
        action={
          <button type="button" className="btn ct-btn-primary" onClick={openCreate}>
            <i className="bi bi-plus-lg me-1" />
            Add Academic Year
          </button>
        }
      />

      <div className="ct-card p-3 p-lg-4">
        {loading ? (
          <LoadingSpinner message="Loading academic years..." />
        ) : items.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            No academic years configured yet.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Academic Year</th>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th>Current</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="fw-semibold">{item.name}</td>
                    <td>{item.start_date}</td>
                    <td>{item.end_date}</td>
                    <td>
                      {item.is_current ? (
                        <span className="badge text-bg-primary">Current Year</span>
                      ) : (
                        <span className="text-muted small">—</span>
                      )}
                    </td>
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
      </div>

      {showModal && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <form onSubmit={handleSubmit}>
                  <div className="modal-header">
                    <h5 className="modal-title fw-bold">
                      {editingId ? "Edit Academic Year" : "Add Academic Year"}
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
                      <label className="form-label small fw-semibold">Name</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. 2026-2027"
                        value={form.name}
                        onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="row g-3 mb-3">
                      <div className="col-6">
                        <label className="form-label small fw-semibold">Start Date</label>
                        <input
                          type="date"
                          className="form-control"
                          value={form.start_date}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, start_date: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div className="col-6">
                        <label className="form-label small fw-semibold">End Date</label>
                        <input
                          type="date"
                          className="form-control"
                          value={form.end_date}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, end_date: e.target.value }))
                          }
                          required
                        />
                      </div>
                    </div>
                    <div className="form-check form-switch mb-2">
                      <input
                        id="ay-current"
                        className="form-check-input"
                        type="checkbox"
                        checked={form.is_current}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, is_current: e.target.checked }))
                        }
                      />
                      <label htmlFor="ay-current" className="form-check-label small">
                        Set as current academic year
                      </label>
                    </div>
                    <div className="form-check form-switch">
                      <input
                        id="ay-active"
                        className="form-check-input"
                        type="checkbox"
                        checked={form.is_active}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, is_active: e.target.checked }))
                        }
                      />
                      <label htmlFor="ay-active" className="form-check-label small">
                        Active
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
        title="Delete Academic Year"
        message={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
