import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import ConfirmModal from "../../components/common/ConfirmModal";
import { PaginationBar, SearchToolbar } from "../../components/common/DataTableToolbar";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

const EMPTY_FORM = {
  username: "",
  email: "",
  first_name: "",
  last_name: "",
  phone: "",
  password: "",
  registration_number: "",
  roll_number: "",
  department: "",
  enrollments: [], // [{ course: id, section: id }]
  admission_year: new Date().getFullYear(),
  is_active: true,
};

export default function StudentsPage() {
  const { showToast } = useAuth();
  const [items, setItems] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [sections, setSections] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    Promise.all([
      apiClient.get("/academics/departments/", { params: { page_size: 200 } }),
      apiClient.get("/academics/courses/", { params: { page_size: 200 } }),
      apiClient.get("/academics/sections/", { params: { page_size: 200 } }),
    ])
      .then(([dRes, cRes, sRes]) => {
        setDepartments(dRes.data.results || []);
        setCourses(cRes.data.results || []);
        setSections(sRes.data.results || []);
      })
      .catch(() => {});
  }, []);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/academics/students/", {
        params: {
          page,
          search: search || undefined,
          course: courseFilter || undefined,
        },
      });
      setItems(res.data.results || []);
      setCount(res.data.count || 0);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load students."), "danger");
    } finally {
      setLoading(false);
    }
  }, [page, search, courseFilter, showToast]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const deptCourses = courses.filter(
    (c) => !form.department || Number(c.department) === Number(form.department)
  );

  const buildDefaultEnrollmentForCourse = (courseId) => {
    const firstSec = sections.find((s) => Number(s.course_id) === Number(courseId));
    return firstSec ? { course: Number(courseId), section: Number(firstSec.id) } : null;
  };

  const openCreate = () => {
    const firstDept = departments[0]?.id || "";
    const firstDeptCourse = courses.find((c) => Number(c.department) === Number(firstDept));
    const initialEnrollment = firstDeptCourse
      ? buildDefaultEnrollmentForCourse(firstDeptCourse.id)
      : null;

    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      department: firstDept,
      enrollments: initialEnrollment ? [initialEnrollment] : [],
    });
    setFormError("");
    setShowModal(true);
  };

  const openEdit = (item) => {
    const existingEnrollments =
      item.enrolled_items && item.enrolled_items.length > 0
        ? item.enrolled_items.map((e) => ({
            course: Number(e.course_id),
            section: Number(e.section_id),
          }))
        : item.course && item.section
        ? [{ course: Number(item.course), section: Number(item.section) }]
        : [];

    setEditingId(item.id);
    setForm({
      username: item.username,
      email: item.email,
      first_name: item.first_name,
      last_name: item.last_name || "",
      phone: item.phone || "",
      password: "",
      registration_number: item.registration_number,
      roll_number: item.roll_number || "",
      department: item.department,
      enrollments: existingEnrollments,
      admission_year: item.admission_year,
      is_active: item.is_active,
    });
    setFormError("");
    setShowModal(true);
  };

  const toggleCourseEnrollment = (courseId) => {
    const cid = Number(courseId);
    setForm((prev) => {
      const exists = prev.enrollments.some((e) => Number(e.course) === cid);
      if (exists) {
        return {
          ...prev,
          enrollments: prev.enrollments.filter((e) => Number(e.course) !== cid),
        };
      }
      const firstSec = sections.find((s) => Number(s.course_id) === cid);
      if (!firstSec) return prev;
      return {
        ...prev,
        enrollments: [...prev.enrollments, { course: cid, section: Number(firstSec.id) }],
      };
    });
  };

  const updateCourseSection = (courseId, sectionId) => {
    const cid = Number(courseId);
    const sid = Number(sectionId);
    setForm((prev) => ({
      ...prev,
      enrollments: prev.enrollments.map((e) =>
        Number(e.course) === cid ? { ...e, section: sid } : e
      ),
    }));
  };

  const selectAllDeptCourses = () => {
    const all = deptCourses
      .map((c) => buildDefaultEnrollmentForCourse(c.id))
      .filter(Boolean);
    setForm((prev) => ({ ...prev, enrollments: all }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    if (form.enrollments.length === 0) {
      setFormError("Please select at least one course and section in this department.");
      return;
    }

    setSaving(true);
    const payload = {
      username: form.username,
      email: form.email,
      first_name: form.first_name,
      last_name: form.last_name,
      phone: form.phone,
      password: form.password,
      registration_number: form.registration_number,
      roll_number: form.roll_number,
      department: Number(form.department),
      course: Number(form.enrollments[0].course),
      section: Number(form.enrollments[0].section),
      enrollments: form.enrollments,
      admission_year: Number(form.admission_year),
      is_active: form.is_active,
    };
    if (editingId && !payload.password) {
      delete payload.password;
    }

    try {
      if (editingId) {
        await apiClient.patch(`/academics/students/${editingId}/`, payload);
        showToast("Student record updated.", "success");
      } else {
        await apiClient.post("/academics/students/", payload);
        showToast("Student enrolled successfully.", "success");
      }
      setShowModal(false);
      fetchItems();
    } catch (err) {
      setFormError(extractApiError(err, "Unable to save student."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/academics/students/${deleteTarget.id}/`);
      showToast("Student removed.", "success");
      setDeleteTarget(null);
      fetchItems();
    } catch (err) {
      showToast(extractApiError(err, "Cannot delete student."), "danger");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Student Management"
        subtitle="Enroll students with registration numbers and assign one or multiple courses in the same department."
        action={
          <button
            type="button"
            className="btn ct-btn-primary"
            disabled={sections.length === 0}
            onClick={openCreate}
          >
            <i className="bi bi-plus-lg me-1" />
            Add Student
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
          placeholder="Search name, registration #, or email..."
        >
          <select
            className="form-select"
            style={{ width: 220 }}
            value={courseFilter}
            onChange={(e) => {
              setPage(1);
              setCourseFilter(e.target.value);
            }}
          >
            <option value="">All Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} - {c.name}
              </option>
            ))}
          </select>
        </SearchToolbar>

        {loading ? (
          <LoadingSpinner message="Loading students..." />
        ) : items.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            {sections.length === 0
              ? "Create Department, Course, Academic Year, Semester, and Section before enrolling students."
              : "No students found."}
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Reg. Number</th>
                  <th>Student Name</th>
                  <th>Department</th>
                  <th>Enrolled Courses &amp; Sections</th>
                  <th>Admission Year</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const enrolled =
                    item.enrolled_items && item.enrolled_items.length > 0
                      ? item.enrolled_items
                      : [
                          {
                            course_id: item.course,
                            label: `${item.course_code} Sem ${item.semester_number} - Sec ${item.section_name}`,
                          },
                        ];
                  return (
                    <tr key={item.id}>
                      <td className="fw-semibold">{item.registration_number}</td>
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
                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          {enrolled.map((enr) => (
                            <span
                              key={enr.course_id}
                              className="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25"
                            >
                              {enr.label}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>{item.admission_year}</td>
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
                  );
                })}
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
                      {editingId ? "Edit Student" : "Enroll Student"}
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
                        <label className="form-label small fw-semibold">Registration #</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g. 24CS001"
                          value={form.registration_number}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, registration_number: e.target.value }))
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
                        <label className="form-label small fw-semibold">Roll Number</label>
                        <input
                          type="text"
                          className="form-control"
                          value={form.roll_number}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, roll_number: e.target.value }))
                          }
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label small fw-semibold">Department</label>
                        <select
                          className="form-select"
                          value={form.department}
                          onChange={(e) => {
                            const deptId = e.target.value;
                            const nextCourse = courses.find(
                              (c) => Number(c.department) === Number(deptId)
                            );
                            const defaultEnr = nextCourse
                              ? buildDefaultEnrollmentForCourse(nextCourse.id)
                              : null;
                            setForm((p) => ({
                              ...p,
                              department: deptId,
                              enrollments: defaultEnr ? [defaultEnr] : [],
                            }));
                          }}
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
                        <label className="form-label small fw-semibold">Admission Year</label>
                        <input
                          type="number"
                          min={2000}
                          max={2100}
                          className="form-control"
                          value={form.admission_year}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, admission_year: e.target.value }))
                          }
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

                      {/* Multi-Course Enrollment in Same Department */}
                      <div className="col-12">
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                          <label className="form-label small fw-semibold mb-0">
                            Courses &amp; Sections in Same Department ({form.enrollments.length}{" "}
                            selected)
                          </label>
                          <div className="d-flex gap-2">
                            <button
                              type="button"
                              className="btn btn-link btn-sm p-0 text-decoration-none"
                              onClick={selectAllDeptCourses}
                              disabled={deptCourses.length === 0}
                            >
                              Select All
                            </button>
                            <button
                              type="button"
                              className="btn btn-link btn-sm p-0 text-decoration-none text-secondary"
                              onClick={() => setForm((p) => ({ ...p, enrollments: [] }))}
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        <div
                          className="border rounded-3 p-2 bg-light d-flex flex-column gap-2"
                          style={{ maxHeight: 200, overflowY: "auto" }}
                        >
                          {deptCourses.length === 0 ? (
                            <div className="text-muted small p-2">
                              No courses found in this department.
                            </div>
                          ) : (
                            deptCourses.map((c) => {
                              const courseSections = sections.filter(
                                (s) => Number(s.course_id) === Number(c.id)
                              );
                              const enrollment = form.enrollments.find(
                                (e) => Number(e.course) === Number(c.id)
                              );
                              const checked = Boolean(enrollment);

                              return (
                                <div
                                  key={c.id}
                                  className={`d-flex flex-wrap align-items-center justify-content-between gap-2 p-2 rounded-2 border bg-white ${
                                    checked ? "border-primary" : ""
                                  }`}
                                >
                                  <label
                                    className="d-flex align-items-center gap-2 mb-0 flex-grow-1"
                                    style={{
                                      cursor: courseSections.length > 0 ? "pointer" : "not-allowed",
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      className="form-check-input mt-0"
                                      checked={checked}
                                      disabled={courseSections.length === 0}
                                      onChange={() => toggleCourseEnrollment(c.id)}
                                    />
                                    <span className="small">
                                      <strong>{c.code}</strong> — {c.name}
                                    </span>
                                  </label>

                                  {courseSections.length === 0 ? (
                                    <span className="text-warning small">No sections yet</span>
                                  ) : checked ? (
                                    <select
                                      className="form-select form-select-sm"
                                      style={{ width: 240 }}
                                      value={enrollment.section}
                                      onChange={(e) => updateCourseSection(c.id, e.target.value)}
                                    >
                                      {courseSections.map((s) => (
                                        <option key={s.id} value={s.id}>
                                          Sem {s.semester_number} - Sec {s.name} (
                                          {s.academic_year_name})
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <span className="text-muted small">
                                      {courseSections.length} section(s) available
                                    </span>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>

                      <div className="col-md-6">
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
                      <div className="col-md-6 d-flex align-items-end">
                        <div className="form-check form-switch mb-2">
                          <input
                            id="stu-active"
                            className="form-check-input"
                            type="checkbox"
                            checked={form.is_active}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, is_active: e.target.checked }))
                            }
                          />
                          <label htmlFor="stu-active" className="form-check-label small">
                            Student account is active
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
                      {saving ? "Saving..." : editingId ? "Update Student" : "Enroll Student"}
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
        title="Delete Student"
        message={`Remove "${deleteTarget?.full_name}" (${deleteTarget?.registration_number}) and their login account?`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
