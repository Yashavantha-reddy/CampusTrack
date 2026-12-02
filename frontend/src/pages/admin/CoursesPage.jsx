import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import ConfirmModal from "../../components/common/ConfirmModal";
import { PaginationBar, SearchToolbar } from "../../components/common/DataTableToolbar";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

const EMPTY_FORM = {
  department: "",
  code: "",
  name: "",
  duration_years: 4,
  total_semesters: 8,
  is_active: true,
};

export default function CoursesPage() {
  const { showToast } = useAuth();
  const [items, setItems] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    apiClient
      .get("/academics/departments/", { params: { page_size: 200 } })
      .then((res) => setDepartments(res.data.results || []))
      .catch(() => {});
  }, []);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/academics/courses/", {
        params: {
          page,
          search: search || undefined,
          department: deptFilter || undefined,
        },
      });
      setItems(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load courses."), "danger");
    } finally {
      setLoading(false);
    }
  }, [page, search, deptFilter, showToast]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, department: departments[0]?.id || "" });
    setFormError("");
    setShowModal(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      department: item.department,
      code: item.code,
      name: item.name,
      duration_years: item.duration_years,
      total_semesters: item.total_semesters,
      is_active: item.is_active,
    });
    setFormError("");
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    const payload = {
      ...form,
      department: Number(form.department),
      duration_years: Number(form.duration_years),
      total_semesters: Number(form.total_semesters),
    };
    try {
      if (editingId) {
        await apiClient.patch(`/academics/courses/${editingId}/`, payload);
        showToast("Course updated.", "success");
      } else {
        await apiClient.post("/academics/courses/", payload);
        showToast("Course created.", "success");
      }
      setShowModal(false);
      fetchItems();
    } catch (err) {
      setFormError(extractApiError(err, "Unable to save course."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/academics/courses/${deleteTarget.id}/`);
      showToast("Course deleted.", "success");
      setDeleteTarget(null);
      fetchItems();
    } catch (err) {
      showToast(extractApiError(err, "Cannot delete course."), "danger");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Courses"
        subtitle="Manage degree programs and courses offered by each department."
        action={
          <button
            type="button"
            className="btn ct-btn-primary"
            onClick={openCreate}
            disabled={departments.length === 0}
          >
            <i className="bi bi-plus-lg me-1" />
            Add Course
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
          placeholder="Search course code or name..."
        >
          <select
            className="form-select"
            style={{ width: 220 }}
            value={deptFilter}
            onChange={(e) => {
              setPage(1);
              setDeptFilter(e.target.value);
            }}
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} - {d.name}
              </option>
            ))}
          </select>
        </SearchToolbar>

        {loading ? (
          <LoadingSpinner message="Loading courses..." />
        ) : items.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            {departments.length === 0
              ? "Create at least one Department before adding Courses."
              : "No courses found."}
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Code</th>
                  <th>Course Name</th>
                  <th>Department</th>
                  <th>Duration</th>
                  <th>Semesters</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="fw-semibold">{item.code}</td>
                    <td className="fw-medium">{item.name}</td>
                    <td>
                      <span className="badge text-bg-light border text-dark">
                        {item.department_code}
                      </span>
                    </td>
                    <td>{item.duration_years} yrs</td>
                    <td>{item.total_semesters}</td>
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
                      {editingId ? "Edit Course" : "Add Course"}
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
                      <label className="form-label small fw-semibold">Department</label>
                      <select
                        className="form-select"
                        value={form.department}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, department: e.target.value }))
                        }
                        required
                      >
                        <option value="">Select department</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.code} - {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Course Code</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. BTECH-CSE"
                        value={form.code}
                        onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Course Name</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. B.Tech Computer Science"
                        value={form.name}
                        onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="row g-3 mb-3">
                      <div className="col-6">
                        <label className="form-label small fw-semibold">Duration (Years)</label>
                        <input
                          type="number"
                          min={1}
                          max={6}
                          className="form-control"
                          value={form.duration_years}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, duration_years: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div className="col-6">
                        <label className="form-label small fw-semibold">Total Semesters</label>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          className="form-control"
                          value={form.total_semesters}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, total_semesters: e.target.value }))
                          }
                          required
                        />
                      </div>
                    </div>
                    <div className="form-check form-switch">
                      <input
                        id="course-active"
                        className="form-check-input"
                        type="checkbox"
                        checked={form.is_active}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, is_active: e.target.checked }))
                        }
                      />
                      <label htmlFor="course-active" className="form-check-label small">
                        Course is active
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
        title="Delete Course"
        message={`Are you sure you want to delete "${deleteTarget?.code} - ${deleteTarget?.name}"?`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
