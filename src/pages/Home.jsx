import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Api } from "../lib/api";
import { CONFIG } from "../lib/config";
import { buildDashboard } from "../lib/dashboard";

function StatusPill({ tone, children }) {
  return <span className={`status-pill status-pill-${tone}`}>{children}</span>;
}

function NullValue({ label = "No data yet" }) {
  return (
    <span className="null-value" title={label}>
      —
    </span>
  );
}

export default function Home() {
  const { employee } = useAuth();
  const [deadlines, setDeadlines] = useState(null);
  const [appraisal, setAppraisal] = useState(null);
  const [departmentStats, setDepartmentStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      Api.getDeadlines(),
      Api.getAppraisal(CONFIG.academicYear),
      // Department aggregates are not wired yet — stay null until a real source exists.
      Promise.resolve(null)
    ])
      .then(([deadlineData, appraisalData, deptData]) => {
        if (!active) return;
        setDeadlines(deadlineData);
        setAppraisal(appraisalData);
        setDepartmentStats(deptData);
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const dash = useMemo(
    () =>
      buildDashboard({
        employee,
        deadlines,
        appraisal,
        departmentStats
      }),
    [employee, deadlines, appraisal, departmentStats]
  );

  return (
    <div className="home-layout dash-home">
      <motion.section
        className="panel dash-welcome"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <div className="dash-welcome-copy">
          <h1 className="dash-welcome-title">Hello, {employee.name}</h1>
          <p className="dash-welcome-meta">
            {employee.designation} · {employee.department}
          </p>
          <p className="dash-welcome-text">
            Continue your staff performance appraisal for Academic Year {CONFIG.academicYear}, review
            department progress, or access past-year reports.
          </p>
        </div>
        <div className="dash-overview-chip" role="status">
          <span className="dash-overview-label">Department Overview</span>
          {dash.overview ? (
            <>
              <strong>
                {dash.overview.reviewed ?? "—"} / {dash.overview.total ?? "—"}
              </strong>{" "}
              Submissions Reviewed · <strong>{dash.overview.pendingHod ?? "—"}</strong> Pending HOD
              Review
            </>
          ) : (
            <p className="null-copy">No department performance data yet.</p>
          )}
        </div>
      </motion.section>

      <div className="dash-mid-grid">
        <motion.section
          className="panel dash-status"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05, duration: 0.35 }}
        >
          <div className="dash-status-head">
            <h2 className="dash-card-title">SVCE PRIDE</h2>
            <span className="cycle-badge">{loading ? "Loading" : "Active Cycle"}</span>
          </div>

          <div className="cycle-track" aria-label="Appraisal cycle progress">
            {dash.cycleSteps.map((step) => {
              const isCurrent = !step.done && step.progress != null && step.progress > 0;
              return (
                <div
                  key={step.key}
                  className={`cycle-step${step.done ? " is-done" : ""}${isCurrent ? " is-current" : ""}${
                    step.status == null ? " is-empty" : ""
                  }`}
                >
                  <div className="cycle-node">
                    {step.done ? (
                      <span aria-hidden="true">✓</span>
                    ) : step.progress != null ? (
                      <span className="cycle-progress">{step.progress}%</span>
                    ) : (
                      <span className="cycle-empty-dot" aria-hidden="true" />
                    )}
                  </div>
                  <div className="cycle-copy">
                    <p className="cycle-label">{step.label}</p>
                    <p className="cycle-hint">{step.status ?? "Not started"}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="dash-status-actions">
            <Link className="btn btn-primary" to="/appraisal">
              Open Appraisal Portal <span aria-hidden="true">→</span>
            </Link>
            <Link className="btn btn-outline" to="/reports">
              Past Year Reports
            </Link>
          </div>
        </motion.section>

        <motion.section
          className="panel dash-deadlines"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.35 }}
        >
          <div className="dash-deadlines-head">
            <h2 className="section-title">This year&apos;s deadlines</h2>
            <p className="dash-year-tag">Academic Year {CONFIG.academicYear}</p>
          </div>

          <ul className="deadline-list">
            {dash.deadlineRows.map((row) => (
              <li key={row.key} className="deadline-row">
                <div>
                  <p className="deadline-label">{row.label}</p>
                  <p className="deadline-date">{row.date || "Date not set"}</p>
                </div>
                {row.status ? (
                  <StatusPill tone={row.tone}>{row.status}</StatusPill>
                ) : (
                  <StatusPill tone="neutral">Not started</StatusPill>
                )}
              </li>
            ))}
          </ul>

          {error ? <p className="form-error">{error}</p> : null}

          <div className="dash-deadline-links">
            <button
              type="button"
              className="text-link"
              onClick={() => document.dispatchEvent(new CustomEvent("svce:guidelines"))}
            >
              Appraisal Guidelines
            </button>
            <span aria-hidden="true">·</span>
            <span className="text-link is-muted">FAQ &amp; Support</span>
          </div>
        </motion.section>
      </div>

      <motion.section
        className="panel dash-dept"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.14, duration: 0.35 }}
      >
        <h2 className="section-title">Department Progress ({employee.department})</h2>
        <div className="dept-stats">
          <article className="dept-stat">
            <p className="dept-stat-label">Faculty Appraisals Submitted</p>
            <p className="dept-stat-value">
              {dash.department.submittedCount != null && dash.department.facultyTotal != null ? (
                `${dash.department.submittedCount} / ${dash.department.facultyTotal}`
              ) : (
                <NullValue />
              )}
            </p>
            <p className="dept-stat-note">
              {dash.department.submittedCount != null && dash.department.facultyTotal
                ? `${Math.round((dash.department.submittedCount / dash.department.facultyTotal) * 100)}% completed`
                : "Awaiting department data"}
            </p>
          </article>
          <article className="dept-stat">
            <p className="dept-stat-label">Pending HOD Review</p>
            <p className="dept-stat-value">
              {dash.department.pendingHod != null ? dash.department.pendingHod : <NullValue />}
            </p>
            <p className="dept-stat-note">
              {dash.department.pendingHod != null ? "Needs action" : "No pending reviews loaded"}
            </p>
          </article>
          <article className="dept-stat">
            <p className="dept-stat-label">Average Score Trend</p>
            <p className="dept-stat-value">
              {dash.department.averageScore != null ? (
                `${dash.department.averageScore} / 5.0`
              ) : (
                <NullValue />
              )}
            </p>
            <p className="dept-stat-note">
              {dash.department.averageScore != null ? "Department average" : "No scores recorded yet"}
            </p>
          </article>
        </div>
      </motion.section>
    </div>
  );
}
