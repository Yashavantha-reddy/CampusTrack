import { useCallback, useEffect, useMemo, useState } from "react";
import apiClient from "../../api/client";
import ConfirmModal from "../../components/common/ConfirmModal";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

function groupByDepartment(items, getDeptInfo) {
  const map = new Map();
  items.forEach((item) => {
    const { id, code, name } = getDeptInfo(item);
    const key = id || code || "unassigned";
    if (!map.has(key)) {
      map.set(key, {
        key,
        code: code || "GEN",
        name: name || "General",
        items: [],
      });
    }
    map.get(key).items.push(item);
  });
  return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
}

export default function SemestersSectionsPage() {
  const { showToast } = useAuth();
  const [tab, setTab] = useState("sections");

  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);

  const [deptFilter, setDeptFilter] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [semesterNumberFilter, setSemesterNumberFilter] = useState("");

  const [semModal, setSemModal] = useState(false);
  const [semForm, setSemForm] = useState({
    course: "",
    academic_year: "",
    number: 1,
    name: "",
    is_active: true,
  });

  const [secModal, setSecModal] = useState(false);
  const [secForm, setSecForm] = useState({
    semester: "",
    name: "A",
    capacity: 60,
    is_active: true,
  });

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, cRes, ayRes, semRes, secRes] = await Promise.all([
        apiClient.get("/academics/departments/", { params: { page_size: 200 } }),
        apiClient.get("/academics/courses/", { params: { page_size: 200 } }),
        apiClient.get("/academics/academic-years/", { params: { page_size: 100 } }),
        apiClient.get("/academics/semesters/", { params: { page_size: 200 } }),
        apiClient.get("/academics/sections/", { params: { page_size: 200 } }),
      ]);
      setDepartments(dRes.data.results || []);
      setCourses(cRes.data.results || []);
      setAcademicYears(ayRes.data.results || []);
      setSemesters(semRes.data.results || []);
      setSections(secRes.data.results || []);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load semesters and sections."), "danger");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateSemester = async (e) => {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      await apiClient.post("/academics/semesters/", {
        ...semForm,
        course: Number(semForm.course),
        academic_year: Number(semForm.academic_year),
        number: Number(semForm.number),
      });
      showToast("Semester created.", "success");
      setSemModal(false);
      loadAll();
    } catch (err) {
      setFormError(extractApiError(err, "Failed to create semester."));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSection = async (e) => {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      await apiClient.post("/academics/sections/", {
        ...secForm,
        semester: Number(secForm.semester),
        capacity: Number(secForm.capacity),
      });
      showToast("Section created.", "success");
      setSecModal(false);
      loadAll();
    } catch (err) {
      setFormError(extractApiError(err, "Failed to create section."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const endpoint =
      deleteTarget.kind === "semester"
        ? `/academics/semesters/${deleteTarget.id}/`
        : `/academics/sections/${deleteTarget.id}/`;
    try {
      await apiClient.delete(endpoint);
      showToast(`${deleteTarget.kind === "semester" ? "Semester" : "Section"} deleted.`, "success");
      setDeleteTarget(null);
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, "Cannot delete record."), "danger");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const filterCourseOptions = useMemo(
    () =>
      courses.filter(
        (c) => !deptFilter || Number(c.department) === Number(deptFilter)
      ),
    [courses, deptFilter]
  );

  const filteredSections = useMemo(
    () =>
      sections.filter((sec) => {
        if (deptFilter && Number(sec.department_id) !== Number(deptFilter)) return false;
        if (courseFilter && Number(sec.course_id) !== Number(courseFilter)) return false;
        if (semesterNumberFilter && Number(sec.semester_number) !== Number(semesterNumberFilter)) {
          return false;
        }
        return true;
      }),
    [sections, deptFilter, courseFilter, semesterNumberFilter]
  );

  const filteredSemesters = useMemo(
    () =>
      semesters.filter((sem) => {
        if (deptFilter && Number(sem.department_id) !== Number(deptFilter)) return false;
        if (courseFilter && Number(sem.course) !== Number(courseFilter)) return false;
        if (semesterNumberFilter && Number(sem.number) !== Number(semesterNumberFilter)) {
          return false;
        }
        return true;
      }),
    [semesters, deptFilter, courseFilter, semesterNumberFilter]
  );

  const groupedSections = useMemo(
    () =>
      groupByDepartment(filteredSections, (sec) => ({
        id: sec.department_id,
        code: sec.department_code,
        name: sec.department_name,
      })),
    [filteredSections]
  );

  const groupedSemesters = useMemo(
    () =>
      groupByDepartment(filteredSemesters, (sem) => ({
        id: sem.department_id,
        code: sem.department_code,
        name: sem.department_name,
      })),
    [filteredSemesters]
  );

  const distinctSemesterNumbers = useMemo(
    () => Array.from(new Set(semesters.map((s) => s.number))).sort((a, b) => a - b),
    [semesters]
  );

  return (
    <div>
      <PageHeader
        title="Semesters & Sections"
        subtitle="Organize academic semesters by course & year, grouped by department, and create student sections."
        action={
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-outline-primary"
              disabled={courses.length === 0 || academicYears.length === 0}
              onClick={() => {
                setFormError("");
                setSemForm({
                  course: courses[0]?.id || "",
                  academic_year:
                    academicYears.find((y) => y.is_current)?.id || academicYears[0]?.id || "",
                  number: 1,
                  name: "",
                  is_active: true,
                });
                setSemModal(true);
              }}
            >
              <i className="bi bi-plus-lg me-1" />
              Add Semester
            </button>
            <button
              type="button"
              className="btn ct-btn-primary"
              disabled={semesters.length === 0}
              onClick={() => {
                setFormError("");
                setSecForm({
                  semester: semesters[0]?.id || "",
                  name: "A",
                  capacity: 60,
                  is_active: true,
                });
                setSecModal(true);
              }}
            >
              <i className="bi bi-plus-lg me-1" />
              Add Section
            </button>
          </div>
        }
      />

      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <ul className="nav nav-pills gap-2">
          <li className="nav-item">
            <button
              type="button"
              className={`nav-link ${tab === "sections" ? "active" : ""}`}
              onClick={() => setTab("sections")}
            >
              Sections ({filteredSections.length})
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              className={`nav-link ${tab === "semesters" ? "active" : ""}`}
              onClick={() => setTab("semesters")}
            >
              Semesters ({filteredSemesters.length})
            </button>
          </li>
        </ul>

        <div className="d-flex flex-wrap gap-2">
          <select
            className="form-select form-select-sm"
            style={{ width: 200 }}
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setCourseFilter("");
            }}
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} - {d.name}
              </option>
            ))}
          </select>
          <select
            className="form-select form-select-sm"
            style={{ width: 190 }}
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
          >
            <option value="">All Courses</option>
            {filterCourseOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} - {c.name}
              </option>
            ))}
          </select>
          <select
            className="form-select form-select-sm"
            style={{ width: 150 }}
            value={semesterNumberFilter}
            onChange={(e) => setSemesterNumberFilter(e.target.value)}
          >
            <option value="">All Semesters</option>
            {distinctSemesterNumbers.map((num) => (
              <option key={num} value={num}>
                Semester {num}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="ct-card p-4">
          <LoadingSpinner message="Loading semesters and sections..." />
        </div>
      ) : tab === "sections" ? (
        groupedSections.length === 0 ? (
          <div className="ct-card p-5 text-center text-muted small">
            {semesters.length === 0
              ? "Create a Semester first, then add Sections (e.g. A, B)."
              : "No sections match the current filters."}
          </div>
        ) : (
          <div className="d-flex flex-column gap-4">
            {groupedSections.map((group) => (
              <div key={group.key} className="ct-card p-3 p-lg-4">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 mb-3 border-bottom">
                  <div className="d-flex align-items-center gap-2">
                    <span className="badge rounded-pill text-bg-dark px-3 py-2">
                      {group.code}
                    </span>
                    <div>
                      <h2 className="h6 fw-bold mb-0">{group.name}</h2>
                      <small className="text-muted">
                        {group.items.length} section{group.items.length === 1 ? "" : "s"}
                      </small>
                    </div>
                  </div>
                </div>

                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Course</th>
                        <th>Semester</th>
                        <th>Academic Year</th>
                        <th>Section</th>
                        <th>Capacity</th>
                        <th>Students</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.items.map((sec) => (
                        <tr key={sec.id}>
                          <td className="fw-semibold">{sec.course_code}</td>
                          <td>{sec.semester_name}</td>
                          <td>{sec.academic_year_name}</td>
                          <td>
                            <span className="badge text-bg-primary">Sec {sec.name}</span>
                          </td>
                          <td>{sec.capacity}</td>
                          <td>{sec.students_count}</td>
                          <td className="text-end">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() =>
                                setDeleteTarget({
                                  id: sec.id,
                                  kind: "section",
                                  label: sec.label,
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
              </div>
            ))}
          </div>
        )
      ) : groupedSemesters.length === 0 ? (
        <div className="ct-card p-5 text-center text-muted small">
          No semesters match the current filters.
        </div>
      ) : (
        <div className="d-flex flex-column gap-4">
          {groupedSemesters.map((group) => (
            <div key={group.key} className="ct-card p-3 p-lg-4">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 mb-3 border-bottom">
                <div className="d-flex align-items-center gap-2">
                  <span className="badge rounded-pill text-bg-dark px-3 py-2">
                    {group.code}
                  </span>
                  <div>
                    <h2 className="h6 fw-bold mb-0">{group.name}</h2>
                    <small className="text-muted">
                      {group.items.length} semester{group.items.length === 1 ? "" : "s"}
                    </small>
                  </div>
                </div>
              </div>

              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Course</th>
                      <th>Academic Year</th>
                      <th>Number</th>
                      <th>Label</th>
                      <th>Sections</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((sem) => (
                      <tr key={sem.id}>
                        <td className="fw-semibold">{sem.course_code}</td>
                        <td>{sem.academic_year_name}</td>
                        <td>Sem {sem.number}</td>
                        <td>{sem.name}</td>
                        <td>{sem.sections_count}</td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() =>
                              setDeleteTarget({
                                id: sem.id,
                                kind: "semester",
                                label: `${sem.course_code} - ${sem.name}`,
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
            </div>
          ))}
        </div>
      )}

      {/* Add Semester Modal */}
      {semModal && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <form onSubmit={handleCreateSemester}>
                  <div className="modal-header">
                    <h5 className="modal-title fw-bold">Add Semester</h5>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setSemModal(false)}
                    />
                  </div>
                  <div className="modal-body">
                    {formError && <div className="alert alert-danger small py-2">{formError}</div>}
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Course</label>
                      <select
                        className="form-select"
                        value={semForm.course}
                        onChange={(e) => setSemForm((p) => ({ ...p, course: e.target.value }))}
                        required
                      >
                        <option value="">Select course</option>
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.department_code} • {c.code} - {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Academic Year</label>
                      <select
                        className="form-select"
                        value={semForm.academic_year}
                        onChange={(e) =>
                          setSemForm((p) => ({ ...p, academic_year: e.target.value }))
                        }
                        required
                      >
                        <option value="">Select academic year</option>
                        {academicYears.map((ay) => (
                          <option key={ay.id} value={ay.id}>
                            {ay.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="row g-3">
                      <div className="col-5">
                        <label className="form-label small fw-semibold">Semester #</label>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          className="form-control"
                          value={semForm.number}
                          onChange={(e) => setSemForm((p) => ({ ...p, number: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="col-7">
                        <label className="form-label small fw-semibold">Custom Label (Optional)</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder={`Semester ${semForm.number || 1}`}
                          value={semForm.name}
                          onChange={(e) => setSemForm((p) => ({ ...p, name: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-light" onClick={() => setSemModal(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn ct-btn-primary" disabled={saving}>
                      {saving ? "Saving..." : "Create Semester"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}

      {/* Add Section Modal */}
      {secModal && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <form onSubmit={handleCreateSection}>
                  <div className="modal-header">
                    <h5 className="modal-title fw-bold">Add Section</h5>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setSecModal(false)}
                    />
                  </div>
                  <div className="modal-body">
                    {formError && <div className="alert alert-danger small py-2">{formError}</div>}
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Semester</label>
                      <select
                        className="form-select"
                        value={secForm.semester}
                        onChange={(e) => setSecForm((p) => ({ ...p, semester: e.target.value }))}
                        required
                      >
                        <option value="">Select semester</option>
                        {semesters.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.department_code} • {s.course_code} - {s.name} ({s.academic_year_name})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="row g-3">
                      <div className="col-6">
                        <label className="form-label small fw-semibold">Section Name</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g. A"
                          value={secForm.name}
                          onChange={(e) => setSecForm((p) => ({ ...p, name: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="col-6">
                        <label className="form-label small fw-semibold">Capacity</label>
                        <input
                          type="number"
                          min={1}
                          max={300}
                          className="form-control"
                          value={secForm.capacity}
                          onChange={(e) => setSecForm((p) => ({ ...p, capacity: e.target.value }))}
                          required
                        />
                      </div>
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-light" onClick={() => setSecModal(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn ct-btn-primary" disabled={saving}>
                      {saving ? "Saving..." : "Create Section"}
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
        title={`Delete ${deleteTarget?.kind === "semester" ? "Semester" : "Section"}`}
        message={`Are you sure you want to delete "${deleteTarget?.label}"?`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
