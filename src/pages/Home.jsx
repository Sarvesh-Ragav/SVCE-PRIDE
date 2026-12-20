import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Api } from "../lib/api";
import { buildForm, emptyEntries } from "../lib/form";
import { buildReviewerDashboard, buildStaffDashboard } from "../lib/dashboard";
import { formatDate, getPhases } from "../lib/phases";
import GuidelinesLink from "../components/GuidelinesLink";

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

function initialsOf(name) {
  const parts = String(name || "")
    .replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, "")
    .split(/[\s.]+/)
    .filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || "?").slice(0, 2)).toUpperCase();
}

function ProfilePhoto({ employee }) {
  const [broken, setBroken] = useState(false);
  if (employee.photoUrl && !broken) {
    return (
      <img
        className="dash-profile-photo"
        src={employee.photoUrl}
        alt={employee.name}
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <span className="dash-profile-photo is-initials" aria-hidden="true">
      {initialsOf(employee.name)}
    </span>
  );
}

function EmployeeDetails({ employee }) {
  const rows = [
    ["Employee Name", employee.name],
    ["Employee Code", employee.id],
    ["Designation", employee.designation],
    ["Email ID", employee.email],
    ["Department", employee.department],
    ["Date of Joining", formatDate(employee.dateOfJoining)],
    ["Appraiser Name", employee.appraiserName],
    ["Reviewer", employee.reviewerName]
  ];
  return (
    <dl className="dash-details" aria-label="Employee details">
      {rows.map(([label, value]) => (
        <div key={label} className={label === "Email ID" ? "is-wide" : undefined}>
          <dt>{label}</dt>
          <dd>{value || <NullValue label="Not provided" />}</dd>
        </div>
      ))}
    </dl>
  );
}

function DeadlinesCard({ rows, error, actions }) {
  return (
    <motion.section
      className="panel dash-deadlines"
      aria-label="This year's windows"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1, duration: 0.35 }}
    >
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

      {actions ? <div className="dash-status-actions">{actions}</div> : null}

      <div className="dash-deadline-links">
        <GuidelinesLink className="text-link">Appraisal Guidelines</GuidelinesLink>
      </div>
    </motion.section>
  );
}

function StaffHome({ employee }) {
  const [phases, setPhases] = useState(() => getPhases(null));
  const [form, setForm] = useState(() => buildForm(employee.designation, []));
  const [entries, setEntries] = useState(() => emptyEntries(null));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([Api.getDeadlines(), Api.getForm(employee.designation)])
      .then(async ([deadlines, loadedForm]) => {
        const loaded = await Api.getEntries(employee.userId, loadedForm);
        if (!active) return;
        setPhases(getPhases(deadlines));
        setForm(loadedForm);
        setEntries(loaded);
      })
      .catch((err) => active && setError(err.message || "Unable to load dashboard."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [employee.userId, employee.designation]);

  const dash = useMemo(
    () => buildStaffDashboard({ employee, phases, entries, form }),
    [employee, phases, entries, form]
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
          <div className="dash-welcome-head">
            <ProfilePhoto employee={employee} />
            <h1 className="dash-welcome-title">Hello, {employee.name}</h1>
          </div>
          <EmployeeDetails employee={employee} />
        </div>
      </motion.section>

      <DeadlinesCard
        rows={dash.deadlineRows}
        error={error}
        actions={
          <>
            <Link className="btn btn-primary" to="/appraisal/A">
              Open Appraisal Portal
            </Link>
            <Link className="btn btn-outline" to="/reports">
              Past Year Reports
            </Link>
          </>
        }
      />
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
          <div className="dash-welcome-head">
            <ProfilePhoto employee={employee} />
            <h1 className="dash-welcome-title">Hello, {employee.name}</h1>
          </div>
          <EmployeeDetails employee={employee} />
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
              Open Faculty Reviews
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
  if (employee.role === "hr") return <Navigate to="/admin" replace />;
  return employee.role === "staff" ? (
    <StaffHome employee={employee} />
  ) : (
    <ReviewerHome employee={employee} />
  );
}
