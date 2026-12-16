import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Api, emptyEntries } from "../lib/api";
import { CONFIG } from "../lib/config";
import { buildReviewerDashboard, buildStaffDashboard } from "../lib/dashboard";
import { getPhases } from "../lib/phases";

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

function DeadlinesCard({ rows, error }) {
  return (
    <motion.section
      className="panel dash-deadlines"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1, duration: 0.35 }}
    >
      <div className="dash-deadlines-head">
        <h2 className="section-title">This year&apos;s windows</h2>
        <p className="dash-year-tag">Academic Year {CONFIG.academicYear}</p>
      </div>

      <ul className="deadline-list">
        {rows.map((row) => (
          <li key={row.key} className="deadline-row">
            <div>
              <p className="deadline-label">{row.label}</p>
              <p className="deadline-date">{row.date || "Date not set"}</p>
            </div>
            <StatusPill tone={row.tone}>{row.status || "Not set"}</StatusPill>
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
  );
}

function StaffHome({ employee }) {
  const [phases, setPhases] = useState(() => getPhases(null));
  const [entries, setEntries] = useState(emptyEntries);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([Api.getDeadlines(), Api.getEntries(employee.userId)])
      .then(([deadlines, loaded]) => {
        if (!active) return;
        setPhases(getPhases(deadlines));
        setEntries(loaded);
      })
      .catch((err) => active && setError(err.message || "Unable to load dashboard."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [employee.userId]);

  const dash = useMemo(
    () => buildStaffDashboard({ employee, phases, entries }),
    [employee, phases, entries]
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
          <p className="null-copy">No department performance data yet.</p>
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
              const isCurrent = !step.done && !step.empty;
              return (
                <div
                  key={step.key}
                  className={`cycle-step${step.done ? " is-done" : ""}${isCurrent ? " is-current" : ""}${
                    step.empty ? " is-empty" : ""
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
                    <p className="cycle-hint">{step.status}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="dash-status-actions">
            <Link className="btn btn-primary" to="/appraisal/A">
              Open Appraisal Portal <span aria-hidden="true">→</span>
            </Link>
            <Link className="btn btn-outline" to="/reports">
              Past Year Reports
            </Link>
          </div>
        </motion.section>

        <DeadlinesCard rows={dash.deadlineRows} error={error} />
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
              <NullValue />
            </p>
            <p className="dept-stat-note">Awaiting department data</p>
          </article>
          <article className="dept-stat">
            <p className="dept-stat-label">Pending HOD Review</p>
            <p className="dept-stat-value">
              <NullValue />
            </p>
            <p className="dept-stat-note">No pending reviews loaded</p>
          </article>
          <article className="dept-stat">
            <p className="dept-stat-label">Average Score Trend</p>
            <p className="dept-stat-value">
              <NullValue />
            </p>
            <p className="dept-stat-note">No scores recorded yet</p>
          </article>
        </div>
      </motion.section>
    </div>
  );
}

function ReviewerHome({ employee }) {
  const [phases, setPhases] = useState(() => getPhases(null));
  const [faculty, setFaculty] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([Api.getDeadlines(), Api.listReviewees()])
      .then(([deadlines, list]) => {
        if (!active) return;
        setPhases(getPhases(deadlines));
        setFaculty(list);
      })
      .catch((err) => active && setError(err.message || "Unable to load dashboard."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const dash = useMemo(
    () => buildReviewerDashboard({ employee, phases, faculty }),
    [employee, phases, faculty]
  );
  const scope = employee.role === "hod" ? "Your team" : "All staff and HODs";
  const stat = (value) => (loading ? <NullValue /> : value);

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
            {employee.designation} · {employee.role === "hod" ? employee.department : scope}
          </p>
          <p className="dash-welcome-text">
            Review each person&apos;s goals, achievements and supporting documents, and enter the{" "}
            {employee.role === "hod" ? "HOD" : "Principal"} score during the review window.
            {employee.role === "hod"
              ? " Your own appraisal is reviewed by the Principal."
              : ""}
          </p>
        </div>
        <div className="dash-overview-chip" role="status">
          <span className="dash-overview-label">Review Queue</span>
          <strong>{stat(dash.stats.pending)}</strong> faculty awaiting your score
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
            <h2 className="dash-card-title">Faculty Reviews</h2>
            <span className="cycle-badge">{loading ? "Loading" : scope}</span>
          </div>
          <p className="dash-welcome-text">
            Open a faculty member to read their goals and achievement notes, download attachments and
            score each item.
          </p>
          <div className="dash-status-actions">
            <Link className="btn btn-primary" to="/review">
              Open Faculty Reviews <span aria-hidden="true">→</span>
            </Link>
            {employee.role === "hod" ? (
              <Link className="btn btn-outline" to="/appraisal/A">
                My Self Appraisal
              </Link>
            ) : null}
          </div>
        </motion.section>

        <DeadlinesCard rows={dash.deadlineRows} error={error} />
      </div>

      <motion.section
        className="panel dash-dept"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.14, duration: 0.35 }}
      >
        <h2 className="section-title">Review Progress ({scope})</h2>
        <div className="dept-stats">
          <article className="dept-stat">
            <p className="dept-stat-label">Faculty</p>
            <p className="dept-stat-value">{stat(dash.stats.total)}</p>
            <p className="dept-stat-note">
              {loading ? "Loading…" : `${dash.stats.goalsComplete} have set all goals`}
            </p>
          </article>
          <article className="dept-stat">
            <p className="dept-stat-label">Achievements Submitted</p>
            <p className="dept-stat-value">
              {stat(`${dash.stats.achievementsComplete} / ${dash.stats.total}`)}
            </p>
            <p className="dept-stat-note">Faculty with every item filled</p>
          </article>
          <article className="dept-stat">
            <p className="dept-stat-label">Reviews Completed</p>
            <p className="dept-stat-value">{stat(`${dash.stats.reviewed} / ${dash.stats.total}`)}</p>
            <p className="dept-stat-note">{loading ? "Loading…" : `${dash.stats.pending} pending`}</p>
          </article>
        </div>
      </motion.section>
    </div>
  );
}

export default function Home() {
  const { employee } = useAuth();
  return employee.role === "staff" ? (
    <StaffHome employee={employee} />
  ) : (
    <ReviewerHome employee={employee} />
  );
}
