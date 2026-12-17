import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Modal from "../../components/Modal";
import { Api } from "../../lib/api";
import { measureState, ROLE_LABEL } from "../../lib/reports";

const ROLE_CHOICES = ["staff", "hod", "principal"];

function Progress({ count, total, applicable = true }) {
  const state = measureState(count, total, applicable);
  if (state === "na") return <span className="admin-dim">–</span>;
  return (
    <span className={`admin-progress is-${state}`}>
      {count}/{total}
    </span>
  );
}

function EditStaff({ person, people, designations, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: person.name,
    designation: person.designation,
    department: person.department,
    mobile: person.mobile,
    dateOfJoining: person.dateOfJoining,
    role: person.role,
    reportsTo: person.reportsTo || ""
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const managers = people.filter((p) => (p.role === "hod" || p.role === "principal") && p.userId !== person.userId);
  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await Api.updateStaff(person.userId, form);
      await onSaved();
      onClose();
    } catch (err) {
      setError(err.message || "Unable to save.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="admin-form">
      <p className="admin-form-id">
        {person.staffId} · {person.email}
      </p>
      <div className="field">
        <label htmlFor="e-name">Name</label>
        <input id="e-name" type="text" value={form.name} onChange={set("name")} required />
      </div>
      <div className="admin-form-grid">
        <div className="field">
          <label htmlFor="e-designation">Designation</label>
          {form.role === "principal" ? (
            <input id="e-designation" type="text" value={form.designation} onChange={set("designation")} />
          ) : (
            <select id="e-designation" className="admin-input" value={form.designation} onChange={set("designation")} required>
              <option value="">Select designation</option>
              {designations.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="field">
          <label htmlFor="e-department">Department</label>
          <input id="e-department" type="text" value={form.department} onChange={set("department")} />
        </div>
        <div className="field">
          <label htmlFor="e-mobile">Mobile</label>
          <input id="e-mobile" type="text" inputMode="tel" value={form.mobile} onChange={set("mobile")} />
        </div>
        <div className="field">
          <label htmlFor="e-doj">Date of joining</label>
          <input id="e-doj" type="date" className="admin-input" value={form.dateOfJoining} onChange={set("dateOfJoining")} />
        </div>
        <div className="field">
          <label htmlFor="e-role">Role</label>
          <select id="e-role" className="admin-input" value={form.role} onChange={set("role")}>
            {ROLE_CHOICES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="e-reports">Reports to</label>
          <select id="e-reports" className="admin-input" value={form.reportsTo} onChange={set("reportsTo")}>
            <option value="">No one</option>
            {managers.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name} ({ROLE_LABEL[m.role]})
              </option>
            ))}
          </select>
        </div>
      </div>
      {form.role !== "principal" ? (
        <p className="admin-form-id">
          The designation decides which appraisal form the person fills in and the highest score allowed on each line.
        </p>
      ) : null}
      {error ? <p className="form-error">{error}</p> : null}
      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

export default function Staff({ people, designations, onChanged }) {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("all");
  const [role, setRole] = useState("all");
  const [editing, setEditing] = useState(null);

  const departments = useMemo(
    () => [...new Set(people.map((p) => p.department).filter(Boolean))].sort(),
    [people]
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter(
      (p) =>
        (department === "all" || p.department === department) &&
        (role === "all" || p.role === role) &&
        (!q || [p.name, p.staffId, p.email, p.designation].some((v) => v.toLowerCase().includes(q)))
    );
  }, [people, query, department, role]);

  return (
    <section className="panel" aria-label="Staff">
      <div className="admin-filters">
        <input
          type="text"
          placeholder="Search name, staff ID or email"
          aria-label="Search staff"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="admin-input" aria-label="Department" value={department} onChange={(e) => setDepartment(e.target.value)}>
          <option value="all">All departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select className="admin-input" aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="all">All roles</option>
          {[...ROLE_CHOICES, "hr"].map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
      </div>
      <p className="workspace-meta admin-count">
        {shown.length} of {people.length} account{people.length === 1 ? "" : "s"}
      </p>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Staff</th>
              <th scope="col">Department</th>
              <th scope="col">Role</th>
              <th scope="col">Reports to</th>
              <th scope="col">Goals</th>
              <th scope="col">Achievements</th>
              <th scope="col">HOD</th>
              <th scope="col">Principal</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.userId}>
                <th scope="row">
                  {p.name}
                  <span className="admin-sub">
                    {p.staffId} · {p.designation || "No designation"}
                  </span>
                </th>
                <td>{p.department || <span className="admin-dim">–</span>}</td>
                <td>{ROLE_LABEL[p.role] || p.role}</td>
                <td>{p.reportsToName || <span className="admin-dim">–</span>}</td>
                {p.appraised ? (
                  <>
                    <td>
                      <Progress count={p.counts.goals} total={p.totalItems} />
                    </td>
                    <td>
                      <Progress count={p.counts.achievements} total={p.totalItems} />
                    </td>
                    <td>
                      <Progress count={p.counts.hod} total={p.totalItems} applicable={p.hodApplies} />
                    </td>
                    <td>
                      <Progress count={p.counts.principal} total={p.totalItems} />
                    </td>
                  </>
                ) : (
                  <td colSpan={4}>
                    <span className="admin-dim">No appraisal</span>
                  </td>
                )}
                <td className="admin-row-actions">
                  {p.appraised ? (
                    <Link className="text-link" to={`/admin/view/${p.userId}/A`}>
                      View
                    </Link>
                  ) : null}
                  {p.role !== "hr" ? (
                    <button type="button" className="text-link" onClick={() => setEditing(p)}>
                      Edit
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {shown.length === 0 ? (
              <tr>
                <td colSpan={9} className="null-copy">
                  No one matches these filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Modal open={!!editing} title={editing ? `Edit ${editing.name}` : ""} onClose={() => setEditing(null)}>
        {editing ? (
          <EditStaff
            key={editing.userId}
            person={editing}
            people={people}
            designations={designations}
            onClose={() => setEditing(null)}
            onSaved={onChanged}
          />
        ) : null}
      </Modal>
    </section>
  );
}
