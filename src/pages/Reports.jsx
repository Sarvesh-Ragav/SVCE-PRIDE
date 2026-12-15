import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import Modal from "../components/Modal";
import { Api } from "../lib/api";

const DOWNLOAD_ICON = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12" />
    <path d="m7 10 5 5 5-5" />
    <path d="M5 21h14" />
  </svg>
);

export default function Reports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [missingYear, setMissingYear] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Api.getPastReports()
      .then((data) => {
        if (active) setReports(data);
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load reports.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <h1 className="page-title">Past Year Reports</h1>
      <motion.section
        className="panel reports-panel"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        {loading ? <p className="muted-copy">Loading reports…</p> : null}
        {error ? <p className="form-error">{error}</p> : null}
        {!loading && !error ? (
          <ul className="reports-list">
            {reports.map((report, index) => (
              <motion.li
                key={report.academicYear}
                className="report-row"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.05, duration: 0.25 }}
              >
                <span className="report-year">Academic Year {report.academicYear}</span>
                {report.fileUrl ? (
                  <a
                    className="icon-btn"
                    href={report.fileUrl.startsWith("http") ? report.fileUrl : `/${report.fileUrl.replace(/^\//, "")}`}
                    download
                    aria-label={`Download report ${report.academicYear}`}
                    title={`Download report ${report.academicYear}`}
                  >
                    {DOWNLOAD_ICON}
                  </a>
                ) : (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Download report ${report.academicYear}`}
                    title={`Download report ${report.academicYear}`}
                    onClick={() => setMissingYear(report.academicYear)}
                  >
                    {DOWNLOAD_ICON}
                  </button>
                )}
              </motion.li>
            ))}
          </ul>
        ) : null}
      </motion.section>

      <Modal
        open={Boolean(missingYear)}
        title="Report Not Available"
        onClose={() => setMissingYear("")}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setMissingYear("")}>
            Close
          </button>
        }
      >
        <p>
          The report for <span>{missingYear}</span> cannot be downloaded yet, because no report file has
          been added.
        </p>
      </Modal>
    </>
  );
}
