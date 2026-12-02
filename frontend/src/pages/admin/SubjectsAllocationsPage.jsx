import { useCallback, useEffect, useState } from "react";
import apiClient from "../../api/client";
import ConfirmModal from "../../components/common/ConfirmModal";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

export default function SubjectsAllocationsPage() {
  const { showToast } = useAuth();
  const [tab, setTab] = useState("subjects");

  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [sections, setSections] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [subModal, setSubModal] = useState(false);
  const [subForm, setSubForm] = useState({
    department: "",
    course: "",
    semester_number: 1,
    code: "",
    name: "",
    credits: 4,
    subject_type: "THEORY",
    is_active: true,
  });

  const [allocModal, setAllocModal] = useState(false);
  const [allocForm, setAllocForm] = useState({
    faculty: "",
    subject: "",
    section: "",
    is_active: true,
  });

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, cRes, secRes, fRes, subRes, allocRes] = await Promise.all([
        apiClient.get("/academics/departments/", { params: { page_size: 200 } }),
        apiClient.get("/academics/courses/", { params: { page_size: 200 } }),
        apiClient.get("/academics/sections/", { params: { page_size: 200 } }),
        apiClient.get("/academics/faculty/", { params: { page_size: 200 } }),
        apiClient.get("/academics/subjects/", { params: { page_size: 200 } }),
        apiClient.get("/academics/allocations/", { params: { page_size: 200 } }),
      ]);
      setDepartments(dRes.data.results || []);
      setCourses(cRes.data.results || []);
      setSections(secRes.data.results || []);
      setFaculty(fRes.data.results || []);
      setSubjects(subRes.data.results || []);
      setAllocations(allocRes.data.results || []);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load subjects and allocations."), "danger");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectedAllocSubject = subjects.find(
    (s) => Number(s.id) === Number(allocForm.subject)
  );
  const matchingSections = sections.filter((sec) => {
    if (!selectedAllocSubject) return true;
    return (
      Number(sec.course_id) === Number(selectedAllocSubject.course) &&
      Number(sec.semester_number) === Number(selectedAllocSubject.semester_number)
    );
  });

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      await apiClient.post("/academics/subjects/", {
        ...subForm,
        department: Number(subForm.department),
        course: Number(subForm.course),
        semester_number: Number(subForm.semester_number),
        credits: Number(subForm.credits),
      });
      showToast("Subject created.", "success");
      setSubModal(false);
      loadAll();
    } catch (err) {
      setFormError(extractApiError(err, "Failed to create subject."));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAllocation = async (e) => {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      await apiClient.post("/academics/allocations/", {
        faculty: Number(allocForm.faculty),
        subject: Number(allocForm.subject),
        section: Number(allocForm.section),
        is_active: allocForm.is_active,
      });
      showToast("Faculty allocated to subject & section.", "success");
      setAllocModal(false);
      loadAll();
    } catch (err) {
      setFormError(extractApiError(err, "Failed to create allocation."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const endpoint =
      deleteTarget.kind === "subject"
        ? `/academics/subjects/${deleteTarget.id}/`
        : `/academics/allocations/${deleteTarget.id}/`;
    try {
      await apiClient.delete(endpoint);
      showToast(`${deleteTarget.kind === "subject" ? "Subject" : "Allocation"} deleted.`, "success");
      setDeleteTarget(null);
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, "Cannot delete record."), "danger");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Subjects & Allocations"
        subtitle="Manage curriculum subjects and allocate faculty members to sections."
        action={
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-outline-primary"
              disabled={courses.length === 0}
              onClick={() => {
                const firstDept = departments[0]?.id || "";
                const firstCourse =
                  courses.find((c) => Number(c.department) === Number(firstDept))?.id || "";
                setFormError("");
                setSubForm({
                  department: firstDept,
                  course: firstCourse,
                  semester_number: 1,
                  code: "",
                  name: "",
                  credits: 4,
                  subject_type: "THEORY",
                  is_active: true,
                });
                setSubModal(true);
              }}
            >
              <i className="bi bi-plus-lg me-1" />
              Add Subject
            </button>
            <button
              type="button"
              className="btn ct-btn-primary"
              disabled={subjects.length === 0 || faculty.length === 0 || sections.length === 0}
              onClick={() => {
                const firstSub = subjects[0];
                const firstMatchSec = sections.find(
                  (sec) =>
                    firstSub &&
                    Number(sec.course_id) === Number(firstSub.course) &&
                    Number(sec.semester_number) === Number(firstSub.semester_number)
                );
                setFormError("");
                setAllocForm({
                  faculty: faculty[0]?.id || "",
                  subject: firstSub?.id || "",
                  section: firstMatchSec?.id || "",
                  is_active: true,
                });
                setAllocModal(true);
              }}
            >
              <i className="bi bi-link-45deg me-1" />
              Allocate Faculty
            </button>
          </div>
        }
      />

      <ul className="nav nav-pills mb-3 gap-2">
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${tab === "subjects" ? "active" : ""}`}
            onClick={() => setTab("subjects")}
          >
            Subjects ({subjects.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${tab === "allocations" ? "active" : ""}`}
            onClick={() => setTab("allocations")}
          >
            Faculty Allocations ({allocations.length})
          </button>
        </li>
      </ul>

      <div className="ct-card p-3 p-lg-4">
        {loading ? (
          <LoadingSpinner message="Loading subjects and allocations..." />
        ) : tab === "subjects" ? (
          subjects.length === 0 ? (
            <div className="text-center py-5 text-muted small">No subjects defined yet.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Code</th>
                    <th>Subject Name</th>
                    <th>Course</th>
                    <th>Semester</th>
                    <th>Type</th>
                    <th>Credits</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {subjects.map((sub) => (
                    <tr key={sub.id}>
                      <td className="fw-semibold">{sub.code}</td>
                      <td className="fw-medium">{sub.name}</td>
                      <td>{sub.course_code}</td>
                      <td>Sem {sub.semester_number}</td>
                      <td>
                        <span className="badge text-bg-light border text-dark">
                          {sub.subject_type}
                        </span>
                      </td>
                      <td>{sub.credits}</td>
                      <td className="text-end">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() =>
                            setDeleteTarget({
                              id: sub.id,
                              kind: "subject",
                              label: `${sub.code} - ${sub.name}`,
                            })
                          }
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : allocations.length === 0 ? (
          <div className="text-center py-5 text-muted small">
            No faculty allocations created yet.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Faculty</th>
                  <th>Subject</th>
                  <th>Section</th>
                  <th>Academic Year</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {allocations.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="fw-medium">{a.faculty_name}</div>
                      <small className="text-muted">{a.faculty_employee_id}</small>
                    </td>
                    <td>
                      <span className="fw-semibold">{a.subject_code}</span> — {a.subject_name}
                    </td>
                    <td>
                      <span className="badge text-bg-primary">
                        {a.course_code} Sem {a.semester_number} - Sec {a.section_name}
                      </span>
                    </td>
                    <td>{a.academic_year_name}</td>
                    <td className="text-end">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() =>
                          setDeleteTarget({
                            id: a.id,
                            kind: "allocation",
                            label: `${a.faculty_name} -> ${a.subject_code}`,
                          })
                        }
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Subject Modal */}
      {subModal && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <form onSubmit={handleCreateSubject}>
                  <div className="modal-header">
                    <h5 className="modal-title fw-bold">Add Subject</h5>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setSubModal(false)}
                    />
                  </div>
                  <div className="modal-body">
                    {formError && <div className="alert alert-danger small py-2">{formError}</div>}
                    <div className="row g-3">
                      <div className="col-6">
                        <label className="form-label small fw-semibold">Department</label>
                        <select
                          className="form-select"
                          value={subForm.department}
                          onChange={(e) => {
                            const deptId = e.target.value;
                            const nextCourse =
                              courses.find((c) => Number(c.department) === Number(deptId))?.id || "";
                            setSubForm((p) => ({
                              ...p,
                              department: deptId,
                              course: nextCourse,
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
                      <div className="col-6">
                        <label className="form-label small fw-semibold">Course</label>
                        <select
                          className="form-select"
                          value={subForm.course}
                          onChange={(e) => setSubForm((p) => ({ ...p, course: e.target.value }))}
                          required
                        >
                          <option value="">Select course</option>
                          {courses
                            .filter(
                              (c) =>
                                !subForm.department ||
                                Number(c.department) === Number(subForm.department)
                            )
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.code} - {c.name}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div className="col-4">
                        <label className="form-label small fw-semibold">Semester #</label>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          className="form-control"
                          value={subForm.semester_number}
                          onChange={(e) =>
                            setSubForm((p) => ({ ...p, semester_number: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div className="col-4">
                        <label className="form-label small fw-semibold">Subject Code</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g. CS301"
                          value={subForm.code}
                          onChange={(e) => setSubForm((p) => ({ ...p, code: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="col-4">
                        <label className="form-label small fw-semibold">Credits</label>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          className="form-control"
                          value={subForm.credits}
                          onChange={(e) =>
                            setSubForm((p) => ({ ...p, credits: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div className="col-8">
                        <label className="form-label small fw-semibold">Subject Name</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g. Data Structures"
                          value={subForm.name}
                          onChange={(e) => setSubForm((p) => ({ ...p, name: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="col-4">
                        <label className="form-label small fw-semibold">Type</label>
                        <select
                          className="form-select"
                          value={subForm.subject_type}
                          onChange={(e) =>
                            setSubForm((p) => ({ ...p, subject_type: e.target.value }))
                          }
                        >
                          <option value="THEORY">Theory</option>
                          <option value="LAB">Lab</option>
                          <option value="ELECTIVE">Elective</option>
                        </select>
                      </div>
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-light" onClick={() => setSubModal(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn ct-btn-primary" disabled={saving}>
                      {saving ? "Saving..." : "Create Subject"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}

      {/* Allocate Faculty Modal */}
      {allocModal && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <form onSubmit={handleCreateAllocation}>
                  <div className="modal-header">
                    <h5 className="modal-title fw-bold">Allocate Faculty</h5>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setAllocModal(false)}
                    />
                  </div>
                  <div className="modal-body">
                    {formError && <div className="alert alert-danger small py-2">{formError}</div>}
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Faculty Member</label>
                      <select
                        className="form-select"
                        value={allocForm.faculty}
                        onChange={(e) =>
                          setAllocForm((p) => ({ ...p, faculty: e.target.value }))
                        }
                        required
                      >
                        <option value="">Select faculty</option>
                        {faculty.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.employee_id} - {f.full_name} ({f.department_code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Subject</label>
                      <select
                        className="form-select"
                        value={allocForm.subject}
                        onChange={(e) => {
                          const subId = e.target.value;
                          const sub = subjects.find((s) => Number(s.id) === Number(subId));
                          const firstMatch = sections.find(
                            (sec) =>
                              sub &&
                              Number(sec.course_id) === Number(sub.course) &&
                              Number(sec.semester_number) === Number(sub.semester_number)
                          );
                          setAllocForm((p) => ({
                            ...p,
                            subject: subId,
                            section: firstMatch?.id || "",
                          }));
                        }}
                        required
                      >
                        <option value="">Select subject</option>
                        {subjects.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.code} - {sub.name} ({sub.course_code} Sem {sub.semester_number})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mb-2">
                      <label className="form-label small fw-semibold">Matching Section</label>
                      <select
                        className="form-select"
                        value={allocForm.section}
                        onChange={(e) =>
                          setAllocForm((p) => ({ ...p, section: e.target.value }))
                        }
                        required
                      >
                        <option value="">Select section</option>
                        {matchingSections.map((sec) => (
                          <option key={sec.id} value={sec.id}>
                            {sec.label}
                          </option>
                        ))}
                      </select>
                      {matchingSections.length === 0 && (
                        <div className="form-text text-danger">
                          No section exists for this subject&apos;s course and semester number yet.
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() => setAllocModal(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn ct-btn-primary"
                      disabled={saving || matchingSections.length === 0}
                    >
                      {saving ? "Saving..." : "Assign Allocation"}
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
        title={`Delete ${deleteTarget?.kind === "subject" ? "Subject" : "Allocation"}`}
        message={`Are you sure you want to remove "${deleteTarget?.label}"?`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
