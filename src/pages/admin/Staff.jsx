import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Modal from "../../components/Modal";
import { Calc } from "../../lib/calc";
import { AREAS, COLUMNS, CUSTOM_COLUMNS } from "../../lib/config";
import { formatDate } from "../../lib/phases";
import { downloadCsv, fileName, individualReport, measureState, ROLE_LABEL } from "../../lib/reports";

const ROLE_CHOICES = ["staff", "hod", "principal", "non_teaching", "non_academic"];

function Progress({ count, total, applicable = true }) {
  const state = measureState(count, total, applicable);
  if (state === "na") return <span className="admin-dim">–</span>;
  return (
    <span className={`admin-progress is-${state}`}>
      {count}/{total}
    </span>
  );
}

function initials(name) {
  const parts = String(name || "")
    .replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, "")
    .split(/[\s.]+/)
    .filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || "?").slice(0, 2)).toUpperCase();
}

function Photo({ person }) {
  const [broken, setBroken] = useState(false);
  if (person.photoUrl && !broken) {
    return <img className="fv-photo" src={person.photoUrl} alt={person.name} onError={() => setBroken(true)} />;
  }
  return (
    <span className="fv-photo fv-initials" aria-hidden="true">
      {initials(person.name)}
    </span>
  );
}

const show = (value) => (value === "" || value == null ? "–" : value);

function FacultyView({ person }) {
  const details = [
    ["Staff ID", person.staffId],
    ["Designation", person.designation],
    ["Department", person.department],
    ["Email", person.email],
    ["Date of Joining", formatDate(person.dateOfJoining)],
    ["Appraiser", person.appraiserName],
    ["Reviewer", person.reviewerName],
    ["Files attached", person.appraised ? person.counts.files : ""]
  ];
  const stages = person.custom
    ? [
        ["Goal Setting", person.counts.goals, true],
        ["Self Score", person.counts.achievements, true],
        ["HOD Score", person.counts.hod, person.hodApplies],
        ["Principal Score", person.counts.principal, true]
      ]
    : [
        ["Goal Setting", person.counts.goals, true],
        ["Mid-Course Review", person.counts.midCourse, true],
        ["Goal Achievement", person.counts.achievements, true],
        ["HOD Score", person.counts.hod, person.hodApplies],
        ["Principal Score", person.counts.principal, true]
      ];
  const { form, entries } = person;
  const columns = person.custom ? CUSTOM_COLUMNS.filter((c) => c.key !== "hodScore" || person.hodApplies) : COLUMNS;
  const areas = person.appraised && !person.custom ? Calc.areaTotals(form, entries) : null;
  const grand = person.appraised ? Calc.finalTotals(form, entries) : null;

  return (
    <div className="faculty-view">
      <header className="fv-head">
        <Photo person={person} />
        <div>
          <p className="fv-name">{person.name}</p>
          <p className="admin-sub">
            {show(person.designation)} · {show(person.department)}
          </p>
          <span className="cycle-badge">{ROLE_LABEL[person.role] || person.role}</span>
        </div>
      </header>

      <dl className="fv-details">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{show(value)}</dd>
          </div>
        ))}
      </dl>

      {!person.appraised ? null : form.items.length === 0 ? (
        <p className="null-copy">
          {person.custom ? "No key research areas yet." : `No appraisal form is set up for the designation "${person.designation}".`}
        </p>
      ) : (
        <>
          <h3 className="fv-title">Appraisal progress</h3>
          <ul className="fv-stages">
            {stages.map(([label, count, applicable]) => (
              <li key={label}>
                <span>{label}</span>
                <Progress count={count} total={person.totalItems} applicable={applicable} />
              </li>
            ))}
          </ul>

          <h3 className="fv-title">Scores by head</h3>
          <div className="admin-table-wrap">
            <table className="admin-table fv-table">
              <thead>
                <tr>
                  <th scope="col">Head</th>
                  {person.custom ? null : <th scope="col">Maximum</th>}
                  {columns.map((c) => (
                    <th scope="col" key={c.key}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {form.categories.map((category) => {
                  const t = Calc.categoryTotals(category, entries);
                  return (
                    <tr key={category.code}>
                      <th scope="row">{category.name}</th>
                      {person.custom ? null : <td>{Calc.maxOf(category.items)}</td>}
                      {columns.map((c) => (
                        <td key={c.key}>{t[c.key]}</td>
                      ))}
                    </tr>
                  );
                })}
                {(person.custom ? [] : AREAS).map((area) => (
                      <tr key={area.key} className="fv-area">
                        <th scope="row">{area.label}</th>
                        <td>{Calc.maxOf(form.items.filter((item) => item.area === area.key))}</td>
                        {columns.map((c) => (
                          <td key={c.key}>{areas[area.key][c.key]}</td>
                        ))}
                      </tr>
                    ))}
                <tr className="fv-total">
                  <th scope="row">Total</th>
                  {person.custom ? null : <td>{form.total}</td>}
                  {columns.map((c) => (
                    <td key={c.key}>{grand[c.key]}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <details className="import-preview fv-lines">
            <summary>
              Line-by-line scores <span>{form.items.length} lines</span>
            </summary>
            <div className="admin-table-wrap">
              <table className="admin-table import-lines">
                <thead>
                  <tr>
                    <th scope="col">{person.custom ? "Key Research Area" : "KRA"}</th>
                    {person.custom ? null : <th scope="col">Area</th>}
                    {person.custom ? null : <th scope="col">Max</th>}
                    {columns.map((c) => (
                      <th scope="col" key={c.key}>
                        {c.label}
                      </th>
                    ))}
                    <th scope="col">Achievements</th>
                  </tr>
                </thead>
                <tbody>
                  {form.items.map((item) => {
                    const e = entries[item.id];
                    return (
                      <tr key={item.id}>
                        <td>{item.description}</td>
                        {person.custom ? null : <td>{item.area}</td>}
                        {person.custom ? null : <td>{item.max}</td>}
                        {columns.map((c) => (
                          <td key={c.key}>{show(e[c.key])}</td>
                        ))}
                        <td>{show(e.achievementText)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}

export default function Staff({ people }) {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("all");
  const [role, setRole] = useState("all");
  const [viewing, setViewing] = useState(null);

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
              <th scope="col">Appraiser</th>
              <th scope="col">Goals</th>
              <th scope="col">Mid-course</th>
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
                <td>{p.appraiserName || <span className="admin-dim">–</span>}</td>
                {p.appraised ? (
                  <>
                    <td>
                      <Progress count={p.counts.goals} total={p.totalItems} />
                    </td>
                    <td>
                      <Progress count={p.counts.midCourse} total={p.totalItems} applicable={!p.custom} />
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
                  <button type="button" className="text-link" onClick={() => setViewing(p)}>
                    View
                  </button>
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

      <Modal
        open={!!viewing}
        title="Faculty details"
        onClose={() => setViewing(null)}
        actions={
          viewing ? (
            <>
              {viewing.appraised && viewing.totalItems > 0 ? (
                <>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() =>
                      downloadCsv(fileName(`individual-${viewing.staffId.replace(/[^A-Za-z0-9]+/g, "_")}`), individualReport(viewing))
                    }
                  >
                    Download CSV
                  </button>
                  <Link className="btn btn-outline" to={viewing.custom ? `/admin/view/${viewing.userId}` : `/admin/view/${viewing.userId}/A`}>
                    Open full appraisal
                  </Link>
                </>
              ) : null}
              <button type="button" className="btn btn-primary" onClick={() => setViewing(null)}>
                Close
              </button>
            </>
          ) : null
        }
      >
        {viewing ? <FacultyView key={viewing.userId} person={viewing} /> : null}
      </Modal>
    </section>
  );
}
