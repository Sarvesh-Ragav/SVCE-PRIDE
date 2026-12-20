import { useMemo, useState } from "react";
import Modal from "../../components/Modal";
import Charts from "./Charts";
import { departmentReport, downloadCsv, fileName, individualReport, masterReport } from "../../lib/reports";

const slug = (text) => String(text).replace(/[^A-Za-z0-9]+/g, "_");

export default function Reports({ people }) {
  const appraised = useMemo(() => people.filter((p) => p.appraised && p.totalItems > 0), [people]);
  const departments = useMemo(
    () => [...new Set(appraised.map((p) => p.department).filter(Boolean))].sort(),
    [appraised]
  );
  const [personId, setPersonId] = useState("");
  const [department, setDepartment] = useState("");
  const [preview, setPreview] = useState(null);

  const person = appraised.find((p) => p.userId === personId);
  const reports = [
    {
      key: "master",
      title: "Overall master document",
      build: () => masterReport(appraised),
      file: () => fileName("master"),
      ready: appraised.length > 0
    },
    {
      key: "individual",
      title: "Individual faculty data",
      picker: (
        <select
          className="admin-input"
          aria-label="Faculty member"
          value={personId}
          onChange={(e) => setPersonId(e.target.value)}
        >
          <option value="">Select faculty</option>
          {appraised.map((p) => (
            <option key={p.userId} value={p.userId}>
              {p.name} ({p.staffId})
            </option>
          ))}
        </select>
      ),
      build: () => individualReport(person),
      file: () => fileName(`individual-${slug(person.staffId)}`),
      ready: Boolean(person)
    },
    {
      key: "department",
      title: "Department wise data",
      picker: (
        <select
          className="admin-input"
          aria-label="Department"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        >
          <option value="">Select department</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      ),
      build: () => departmentReport(appraised.filter((p) => p.department === department)),
      file: () => fileName("department", department),
      ready: Boolean(department)
    }
  ];

  return (
    <>
      <Charts people={people} />

      <section className="panel" aria-label="Download reports">
        <h2 className="section-title">Reports</h2>
        <ul className="report-list">
          {reports.map((report) => (
            <li key={report.key} className="report-row">
              <div className="report-main">
                <p className="deadline-label">{report.title}</p>
                {report.picker || null}
              </div>
              <div className="report-buttons">
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={!report.ready}
                  onClick={() => setPreview({ title: report.title, rows: report.build(), file: report.file() })}
                >
                  Preview
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!report.ready}
                  onClick={() => downloadCsv(report.file(), report.build())}
                >
                  Download CSV
                </button>
              </div>
            </li>
          ))}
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
              <button type="button" className="btn btn-primary" onClick={() => downloadCsv(preview.file, preview.rows)}>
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

const PREVIEW_ROWS = 40;

function ReportTable({ rows }) {
  const width = Math.max(...rows.map((row) => row.length));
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
              {Array.from({ length: width }, (_, i) => (
                <th key={i} scope="col">
                  {head[i] ?? ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, r) => (
              <tr key={r}>
                {Array.from({ length: width }, (_, c) => (
                  <td key={c}>{row[c] === "" || row[c] == null ? "" : String(row[c])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
