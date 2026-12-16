import { useMemo, useState } from "react";
import Modal from "../../components/Modal";
import Charts from "./Charts";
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
  const [preview, setPreview] = useState(null);
  const departments = useMemo(() => [...new Set(people.map((p) => p.department).filter(Boolean))].sort(), [people]);
  const scoped = useMemo(
    () => (department === "all" ? people : people.filter((p) => p.department === department)),
    [people, department]
  );

  return (
    <>
      <section className="panel" aria-label="Report scope">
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
      </section>

      <Charts people={scoped} />

      <section className="panel" aria-label="Download reports">
        <h2 className="section-title">Download reports</h2>
        <p className="muted-copy">
          Preview a report on screen, or download it as a CSV file that opens in Excel. Reports hold the latest saved
          data.
        </p>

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
                <div className="report-buttons">
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={count === 0}
                    onClick={() => setPreview({ title: report.title, rows: report.build(scoped) })}
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={count === 0}
                    onClick={() => downloadCsv(fileName(report.key, department), report.build(scoped))}
                  >
                    Download CSV
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <Modal
        open={Boolean(preview)}
        title={preview ? preview.title : ""}
        onClose={() => setPreview(null)}
        actions={
          preview ? (
            <>
              <button type="button" className="btn btn-outline" onClick={() => setPreview(null)}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const report = REPORTS.find((r) => r.title === preview.title);
                  downloadCsv(fileName(report.key, department), preview.rows);
                }}
              >
                Download CSV
              </button>
            </>
          ) : null
        }
      >
        {preview ? <ReportTable rows={preview.rows} /> : null}
      </Modal>
    </>
  );
}

const PREVIEW_ROWS = 25;

function ReportTable({ rows }) {
  const [head, ...body] = rows;
  const shown = body.slice(0, PREVIEW_ROWS);
  return (
    <div className="report-preview">
      <p className="admin-sub">
        {body.length > shown.length
          ? `Showing the first ${shown.length} of ${body.length} rows. Download the CSV for all rows.`
          : `${body.length} ${body.length === 1 ? "row" : "rows"}`}
      </p>
      <div className="admin-table-wrap report-preview-scroll">
        <table className="admin-table">
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, r) => (
              <tr key={r}>
                {row.map((value, c) => (
                  <td key={c}>{value === "" || value == null ? "" : String(value)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
