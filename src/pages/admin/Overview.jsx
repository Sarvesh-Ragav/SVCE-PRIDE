import { departmentRows, summarize } from "../../lib/reports";
import { formatDate } from "../../lib/phases";
import CompletionPie from "./CompletionPie";

const STATE_PILL = {
  open: ["info", "Open now"],
  upcoming: ["neutral", "Upcoming"],
  closed: ["warn", "Closed"],
  unset: ["neutral", "Not set"]
};

function Stat({ label, value, total, hint }) {
  const percent = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="admin-stat panel">
      <p className="admin-stat-label">{label}</p>
      <p className="admin-stat-value">
        {value}
        <span> of {total}</span>
      </p>
      <div className="meter-bar" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="admin-stat-hint">{hint}</p>
    </div>
  );
}

export default function Overview({ people, phases }) {
  const all = summarize(people);
  const departments = departmentRows(people);
  const windows = [phases.goalSetting, phases.midCourse, phases.achievement, phases.hodReview, phases.principalReview];

  return (
    <>
      <p className="workspace-meta">
        {all.people} faculty and HODs · {people.length - all.people} other accounts · figures count people who have
        filled in every item
      </p>

      <div className="admin-stats">
        <Stat label="Goal Setting" value={all.goals} total={all.goalTargets} hint="Goals entered for every item" />
        <Stat label="Mid-Course Review" value={all.midCourse} total={all.goalTargets} hint="Mid-course note entered for every item" />
        <Stat label="Goal Achievement" value={all.achievements} total={all.people} hint="Achievements entered for every item" />
        <Stat label="HOD Review" value={all.hod} total={all.hodTargets} hint="Faculty fully scored by their HOD" />
        <Stat label="Principal Review" value={all.principal} total={all.people} hint="Staff fully scored by the Principal" />
      </div>

      <CompletionPie people={people} />

      <section className="panel" aria-label="Timelines">
        <h2 className="section-title">Timelines</h2>
        <ul className="deadline-list">
          {windows.map((phase) => {
            const [tone, label] = STATE_PILL[phase.state];
            return (
              <li key={phase.label} className="deadline-row">
                <div>
                  <p className="deadline-label">{phase.label}</p>
                  <p className="deadline-date">
                    {phase.opens ? `${formatDate(phase.opens)} – ${formatDate(phase.closes)}` : "Dates not set"}
                  </p>
                </div>
                <span className={`status-pill status-pill-${tone}`}>{label}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="panel" aria-label="Departments">
        <h2 className="section-title">Departments</h2>
        {departments.length === 0 ? (
          <p className="null-copy">No staff records yet.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Department</th>
                  <th scope="col">Staff</th>
                  <th scope="col">Goals set</th>
                  <th scope="col">Mid-course</th>
                  <th scope="col">Achievements</th>
                  <th scope="col">HOD reviewed</th>
                  <th scope="col">Principal reviewed</th>
                </tr>
              </thead>
              <tbody>
                {departments.map((row) => (
                  <tr key={row.name}>
                    <th scope="row">{row.name}</th>
                    <td>{row.people}</td>
                    <td>{row.goals}</td>
                    <td>{row.midCourse}</td>
                    <td>{row.achievements}</td>
                    <td>
                      {row.hod} / {row.hodTargets}
                    </td>
                    <td>{row.principal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
