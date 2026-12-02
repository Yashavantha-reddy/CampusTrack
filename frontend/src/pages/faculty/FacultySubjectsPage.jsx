import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiClient from "../../api/client";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PageHeader from "../../components/common/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { extractApiError } from "../../utils/apiError";

export default function FacultySubjectsPage() {
  const { showToast } = useAuth();
  const [allocations, setAllocations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [rosterAllocation, setRosterAllocation] = useState(null);
  const [rosterStudents, setRosterStudents] = useState([]);
  const [rosterSearch, setRosterSearch] = useState("");
  const [loadingRoster, setLoadingRoster] = useState(false);

  useEffect(() => {
    apiClient
      .get("/attendance/faculty/allocations/")
      .then((res) => setAllocations(res.data.results || []))
      .catch((err) =>
        showToast(extractApiError(err, "Failed to load allocated subjects."), "danger")
      )
      .finally(() => setLoading(false));
  }, [showToast]);

  const loadRoster = async (alloc, searchTerm = "") => {
    setRosterAllocation(alloc);
    setLoadingRoster(true);
    try {
      const res = await apiClient.get(
        `/attendance/faculty/allocations/${alloc.id}/students/`,
        { params: { search: searchTerm || undefined } }
      );
      setRosterStudents(res.data.students || []);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load student roster."), "danger");
    } finally {
      setLoadingRoster(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="My Subjects & Sections"
        subtitle="Inspect your allocated subjects, enrolled student rosters, and start attendance."
      />

      {loading ? (
        <LoadingSpinner message="Loading your allocations..." />
      ) : allocations.length === 0 ? (
        <div className="ct-card p-5 text-center text-muted small">
          No subject allocations are currently assigned to your faculty profile. Contact an Admin to assign subjects.
        </div>
      ) : (
        <div className="row g-3 g-lg-4">
          {allocations.map((alloc) => (
            <div key={alloc.id} className="col-12 col-md-6 col-xl-4">
              <div className="ct-card p-4 h-100 d-flex flex-column justify-content-between">
                <div>
                  <div className="d-flex justify-content-between align-items-start mb-2">
                    <span className="badge rounded-pill bg-primary bg-opacity-10 text-primary fw-semibold">
                      {alloc.subject_code}
                    </span>
                    <span className="badge text-bg-light border text-secondary">
                      {alloc.subject_type} &bull; {alloc.credits} cr
                    </span>
                  </div>
                  <h2 className="h6 fw-bold mb-1">{alloc.subject_name}</h2>
                  <p className="text-muted small mb-3">
                    {alloc.course_code} &bull; Sem {alloc.semester_number} &bull; Section{" "}
                    <strong>{alloc.section_name}</strong> ({alloc.academic_year_name})
                  </p>
                  <div className="d-flex gap-3 small text-muted mb-3">
                    <span>
                      <i className="bi bi-people me-1" />
                      {alloc.student_count} students
                    </span>
                    <span>
                      <i className="bi bi-calendar-check me-1" />
                      {alloc.sessions_count} sessions
                    </span>
                  </div>
                </div>

                <div className="d-flex gap-2">
                  <Link
                    to={`/faculty/mark-attendance?allocation=${alloc.id}`}
                    className="btn ct-btn-primary btn-sm flex-fill"
                  >
                    Mark Attendance
                  </Link>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => {
                      setRosterSearch("");
                      loadRoster(alloc, "");
                    }}
                  >
                    Roster
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Student Roster Modal */}
      {rosterAllocation && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
              <div className="modal-content border-0 shadow-lg rounded-4">
                <div className="modal-header">
                  <div>
                    <h5 className="modal-title fw-bold mb-0">
                      {rosterAllocation.subject_code} — Section {rosterAllocation.section_name} Roster
                    </h5>
                    <small className="text-muted">
                      {rosterAllocation.course_code} &bull; Semester {rosterAllocation.semester_number}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setRosterAllocation(null)}
                  />
                </div>
                <div className="modal-body">
                  <div className="input-group mb-3">
                    <span className="input-group-text bg-white">
                      <i className="bi bi-search text-muted" />
                    </span>
                    <input
                      type="search"
                      className="form-control"
                      placeholder="Search by student name or registration number..."
                      value={rosterSearch}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRosterSearch(val);
                        loadRoster(rosterAllocation, val);
                      }}
                    />
                  </div>

                  {loadingRoster ? (
                    <LoadingSpinner message="Loading roster..." />
                  ) : rosterStudents.length === 0 ? (
                    <div className="text-center py-4 text-muted small">
                      No matching students in this section.
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-sm table-hover align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>Reg. Number</th>
                            <th>Roll #</th>
                            <th>Name</th>
                            <th>Email</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rosterStudents.map((stu) => (
                            <tr key={stu.id}>
                              <td className="fw-semibold">{stu.registration_number}</td>
                              <td>{stu.roll_number || "—"}</td>
                              <td>{stu.full_name}</td>
                              <td className="text-muted small">{stu.email}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={() => setRosterAllocation(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}
    </div>
  );
}
