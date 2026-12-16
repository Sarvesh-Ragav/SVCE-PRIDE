import { useMemo, useState } from "react";
import {
  detailReport,
  directoryReport,
  downloadCsv,
  fileName,
  progressReport,
  summaryReport
} from "../../lib/reports";

const REPORTS = [
  {
    key: "summary",
    title: "Score summary",
    text: "One row per person with the total of every area (Goal Setting, Goal Achievement, HOD and Principal scores) and the grand totals.",
    build: summaryReport,
    appraisalOnly: true
  },
  {
    key: "detail",
    title: "Item-level detail",
    text: "Every item for every person: all four scores, the achievements they wrote and the names of the files attached.",
    build: detailReport,
    appraisalOnly: true
  },
  {
    key: "progress",
    title: "Progress and status",
    text: "How many items each person has completed at each stage, and whether each stage is complete, in progress or not started.",
    build: progressReport,
    appraisalOnly: true
  },
  {
    key: "directory",
    title: "Staff directory",
    text: "Every account with designation, department, role, reporting line, email, mobile and date of joining.",
    build: directoryReport,
    appraisalOnly: false
  }
];

export default function Reports({ people }) {
  const [department, setDepartment] = useState("all");
  const departments = useMemo(() => [...new Set(people.map((p) => p.department).filter(Boolean))].sort(), [people]);
  const scoped = useMemo(
    () => (department === "all" ? people : people.filter((p) => p.department === department)),
    [people, department]
  );

  return (
    <section className="panel" aria-label="Reports">
      <h2 className="section-title">Download reports</h2>
      <p className="muted-copy">
        Reports download as CSV files that open in Excel. They hold the latest saved data at the moment you click.
      </p>

      <div className="field admin-scope">
        <label htmlFor="report-dept">Department</label>
        <select
          id="report-dept"
          className="admin-input"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        >
          <option value="all">All departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      <ul className="report-list">
        {REPORTS.map((report) => {
          const count = scoped.filter((p) => !report.appraisalOnly || p.appraised).length;
          return (
            <li key={report.key} className="report-row">
              <div>
                <p className="deadline-label">{report.title}</p>
                <p className="deadline-date">{report.text}</p>
                <p className="admin-sub">
                  {count} {count === 1 ? "person" : "people"}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={count === 0}
                onClick={() => downloadCsv(fileName(report.key, department), report.build(scoped))}
              >
                Download CSV
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
