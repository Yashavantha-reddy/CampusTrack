import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import ConfirmModal from "../../components/common/ConfirmModal";
import { PaginationBar, SearchToolbar } from "../../components/common/DataTableToolbar";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import FaceCameraBox from "../../components/face/FaceCameraBox";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

const EMPTY_FORM = {
  username: "",
  email: "",
  first_name: "",
  last_name: "",
  phone: "",
  password: "",
  employee_id: "",
  department: "",
  designation: "Assistant Professor",
  qualification: "",
  shift_start_time: "",
  shift_end_time: "",
  is_active: true,
};

export default function FacultyPage() {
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

  const [faceTarget, setFaceTarget] = useState(null);
  const [savingFace, setSavingFace] = useState(false);
  const [faceError, setFaceError] = useState("");

  useEffect(() => {
    apiClient
      .get("/academics/departments/", { params: { page_size: 200 } })
      .then((res) => setDepartments(res.data.results || []))
      .catch(() => {});
  }, []);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/academics/faculty/", {
        params: {
          page,
          search: search || undefined,
          department: deptFilter || undefined,
        },
      });
      setItems(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load faculty."), "danger");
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
      username: item.username,
      email: item.email,
      first_name: item.first_name,
      last_name: item.last_name || "",
      phone: item.phone || "",
      password: "",
      employee_id: item.employee_id,
      department: item.department,
      designation: item.designation || "",
      qualification: item.qualification || "",
      shift_start_time: item.shift_start_time ? item.shift_start_time.slice(0, 5) : "",
      shift_end_time: item.shift_end_time ? item.shift_end_time.slice(0, 5) : "",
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
      shift_start_time: form.shift_start_time || null,
      shift_end_time: form.shift_end_time || null,
    };
    if (editingId && !payload.password) {
      delete payload.password;
    }

    try {
      if (editingId) {
        await apiClient.patch(`/academics/faculty/${editingId}/`, payload);
        showToast("Faculty member updated.", "success");
      } else {
        await apiClient.post("/academics/faculty/", payload);
        showToast("Faculty account created.", "success");
      }
      setShowModal(false);
      fetchItems();
    } catch (err) {
      setFormError(extractApiError(err, "Unable to save faculty member."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/academics/faculty/${deleteTarget.id}/`);
      showToast("Faculty member removed.", "success");
      setDeleteTarget(null);
      fetchItems();
    } catch (err) {
      showToast(extractApiError(err, "Cannot delete faculty member."), "danger");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleFaceEnroll = async ({ descriptor, snapshot }) => {
    if (!faceTarget) return;
    setFaceError("");
    setSavingFace(true);
    try {
      const res = await apiClient.post(`/academics/faculty/${faceTarget.id}/enroll-face/`, {
        face_descriptor: descriptor,
        face_snapshot: snapshot,
      });
      setFaceTarget(res.data);
      showToast(`Face enrolled for ${faceTarget.full_name}.`, "success");
      fetchItems();
    } catch (err) {
      setFaceError(extractApiError(err, "Unable to save facial data."));
    } finally {
      setSavingFace(false);
    }
  };

  const handleFaceReset = async () => {
    if (!faceTarget) return;
    setFaceError("");
    setSavingFace(true);
    try {
      const res = await apiClient.delete(`/academics/faculty/${faceTarget.id}/enroll-face/`);
      setFaceTarget(res.data);
      showToast(`Cleared enrolled face for ${faceTarget.full_name}.`, "info");
      fetchItems();
    } catch (err) {
      setFaceError(extractApiError(err, "Unable to clear facial data."));
    } finally {
      setSavingFace(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Faculty Management"
        subtitle="Register faculty accounts, assign departments, and manage designations."
        action={
          <button
            type="button"
            className="btn ct-btn-primary"
            disabled={departments.length === 0}
            onClick={openCreate}
          >
            <i className="bi bi-plus-lg me-1" />
            Add Faculty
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
          placeholder="Search name, email, or employee ID..."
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
          <LoadingSpinner message="Loading faculty..." />
        ) : items.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            {departments.length === 0
              ? "Create a Department first before adding Faculty."
              : "No faculty records found."}
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Employee ID</th>
                  <th>Faculty Name</th>
                  <th>Department</th>
                  <th>Designation</th>
                  <th>Face ID</th>
                  <th>Shift</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="fw-semibold">{item.employee_id}</td>
                    <td>
                      <div className="fw-medium">{item.full_name}</div>
                      <small className="text-muted">
                        @{item.username} &bull; {item.email}
                      </small>
                    </td>
                    <td>
                      <span className="badge text-bg-light border text-dark">
                        {item.department_code}
                      </span>
                    </td>
                    <td>{item.designation}</td>
                    <td>
                      <span
                        className={`badge rounded-pill ${
                          item.face_enrolled
                            ? "text-bg-success"
                            : "text-bg-warning"
                        }`}
                      >
                        {item.face_enrolled ? "Enrolled" : "Pending"}
                      </span>
                    </td>
                    <td className="small text-muted">
                      {item.shift_start_time && item.shift_end_time
                        ? `${item.shift_start_time.slice(0, 5)}–${item.shift_end_time.slice(0, 5)}`
                        : "Default"}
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
                    <td className="text-end text-nowrap">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-dark me-2"
                        onClick={() => {
                          setFaceError("");
                          setFaceTarget(item);
                        }}
                      >
                        <i className="bi bi-person-bounding-box me-1" />
                        Face ID
                      </button>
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
            <div className="modal-dialog modal-lg modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <form onSubmit={handleSubmit}>
                  <div className="modal-header">
                    <h5 className="modal-title fw-bold">
                      {editingId ? "Edit Faculty Member" : "Add Faculty Member"}
                    </h5>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setShowModal(false)}
                    />
                  </div>
                  <div className="modal-body">
                    {formError && <div className="alert alert-danger small py-2">{formError}</div>}
                    <div className="row g-3">
                      <div className="col-md-4">
                        <label className="form-label small fw-semibold">Employee ID</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g. FAC202601"
                          value={form.employee_id}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, employee_id: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label small fw-semibold">First Name</label>
                        <input
                          type="text"
                          className="form-control"
                          value={form.first_name}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, first_name: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label small fw-semibold">Last Name</label>
                        <input
                          type="text"
                          className="form-control"
                          value={form.last_name}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, last_name: e.target.value }))
                          }
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label small fw-semibold">Username</label>
                        <input
                          type="text"
                          className="form-control"
                          value={form.username}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, username: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label small fw-semibold">Email</label>
                        <input
                          type="email"
                          className="form-control"
                          value={form.email}
                          onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label small fw-semibold">Phone</label>
                        <input
                          type="text"
                          className="form-control"
                          value={form.phone}
                          onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                        />
                      </div>
                      <div className="col-md-4">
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
                      <div className="col-md-4">
                        <label className="form-label small fw-semibold">Designation</label>
                        <input
                          type="text"
                          className="form-control"
                          value={form.designation}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, designation: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label small fw-semibold">
                          {editingId ? "Reset Password (Optional)" : "Initial Password"}
                        </label>
                        <input
                          type="password"
                          className="form-control"
                          placeholder={editingId ? "Leave blank to keep" : "Min 8 chars"}
                          value={form.password}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, password: e.target.value }))
                          }
                          required={!editingId}
                        />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label small fw-semibold">
                          Custom Shift Start (Optional)
                        </label>
                        <input
                          type="time"
                          className="form-control"
                          value={form.shift_start_time}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, shift_start_time: e.target.value }))
                          }
                        />
                        <div className="form-text">Leave blank to use institution default.</div>
                      </div>
                      <div className="col-md-6">
                        <label className="form-label small fw-semibold">
                          Custom Shift End (Optional)
                        </label>
                        <input
                          type="time"
                          className="form-control"
                          value={form.shift_end_time}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, shift_end_time: e.target.value }))
                          }
                        />
                        <div className="form-text">Logouts before this time require a reason.</div>
                      </div>
                      <div className="col-12">
                        <div className="form-check form-switch">
                          <input
                            id="fac-active"
                            className="form-check-input"
                            type="checkbox"
                            checked={form.is_active}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, is_active: e.target.checked }))
                            }
                          />
                          <label htmlFor="fac-active" className="form-check-label small">
                            Faculty account is active
                          </label>
                        </div>
                      </div>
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
                      {saving ? "Saving..." : editingId ? "Update Faculty" : "Create Faculty"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}

      {faceTarget && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <div className="modal-header">
                  <div>
                    <h5 className="modal-title fw-bold mb-0">
                      Face ID Enrollment — {faceTarget.full_name}
                    </h5>
                    <small className="text-muted">
                      {faceTarget.employee_id} &bull; {faceTarget.department_code}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setFaceTarget(null)}
                    disabled={savingFace}
                  />
                </div>
                <div className="modal-body">
                  {faceTarget.face_enrolled && (
                    <div className="d-flex align-items-center justify-content-between gap-3 p-2 px-3 rounded-3 bg-light border mb-3">
                      <div className="d-flex align-items-center gap-2">
                        {faceTarget.face_snapshot && (
                          <img
                            src={faceTarget.face_snapshot}
                            alt={faceTarget.full_name}
                            className="rounded-2 border"
                            style={{ width: 44, height: 44, objectFit: "cover" }}
                          />
                        )}
                        <div className="small">
                          <div className="fw-semibold text-success">Face Enrolled</div>
                          <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                            {faceTarget.face_enrolled_at
                              ? new Date(faceTarget.face_enrolled_at).toLocaleString()
                              : "Active"}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={handleFaceReset}
                        disabled={savingFace}
                      >
                        Clear Face
                      </button>
                    </div>
                  )}

                  {faceError && <div className="alert alert-danger small py-2 mb-3">{faceError}</div>}

                  <FaceCameraBox
                    mode="enroll"
                    allowPhotoUpload
                    onCapture={handleFaceEnroll}
                    busy={savingFace}
                    actionLabel={
                      faceTarget.face_enrolled ? "Replace Enrolled Face" : "Enroll Faculty Face"
                    }
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}

      <ConfirmModal
        show={Boolean(deleteTarget)}
        title="Delete Faculty Member"
        message={`Remove "${deleteTarget?.full_name}" (${deleteTarget?.employee_id}) and their login account?`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
