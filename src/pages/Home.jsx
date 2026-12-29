import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Api } from "../lib/api";
import { buildCustomForm, buildForm, emptyEntries } from "../lib/form";
import { buildCustomDashboard, buildReviewerDashboard, buildStaffDashboard } from "../lib/dashboard";
import { isCustomRole } from "../lib/config";
import { formatDate, getPhases } from "../lib/phases";
import GuidelinesLink from "../components/GuidelinesLink";
import CompletionPie from "./admin/CompletionPie";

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

function DeadlinesCard({ rows, error, actions, guidelines = true }) {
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

      {guidelines ? (
        <div className="dash-deadline-links">
          <GuidelinesLink className="text-link">Appraisal Guidelines</GuidelinesLink>
        </div>
      ) : null}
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
          <Link className="btn btn-primary" to="/appraisal/A">
            Open Appraisal Portal
          </Link>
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
  const piePeople = useMemo(
    () =>
      faculty.map((f) => ({
        userId: f.userId,
        staffId: f.id,
        name: f.name,
        designation: f.designation,
        department: f.department,
        appraised: true,
        hodApplies: true,
        totalItems: f.totalItems,
        counts: { goals: f.goals, achievements: f.achievements, hod: f.hod, principal: f.principal }
      })),
    [faculty]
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
        <div className="dash-overview-chip" role="status">
          <span className="dash-overview-label">Review Queue</span>
          <strong>{stat(dash.stats.pending)}</strong> faculty awaiting your score
        </div>
      </motion.section>

      <CompletionPie people={piePeople} />

      <motion.section
        className="panel review-cta"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05, duration: 0.35 }}
      >
        <div className="review-cta-copy">
          <div className="review-cta-title">
            <h2>Faculty Reviews</h2>
          </div>
          <p>Read goals and achievement notes, check attachments and score each item.</p>
        </div>
        <Link className="btn btn-primary review-cta-btn" to="/review">
          Open Faculty Reviews
          <span aria-hidden="true">→</span>
        </Link>
      </motion.section>

      <DeadlinesCard rows={dash.deadlineRows} error={error} />
    </div>
  );
}

function CustomHome({ employee }) {
  const [phases, setPhases] = useState(() => getPhases(null));
  const [form, setForm] = useState(() => buildCustomForm([]));
  const [entries, setEntries] = useState(() => emptyEntries(null));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([Api.getDeadlines(), Api.getCustomForm(employee.userId)])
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
  }, [employee.userId]);

  const dash = useMemo(
    () => buildCustomDashboard({ employee, phases, entries, form }),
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
        guidelines={false}
        actions={
          <Link className="btn btn-primary" to="/appraisal">
            Open Appraisal
          </Link>
        }
      />
    </div>
  );
}

export default function Home() {
  const { employee } = useAuth();
  if (employee.role === "hr") return <Navigate to="/admin" replace />;
  if (isCustomRole(employee.role)) return <CustomHome employee={employee} />;
  return employee.role === "staff" ? (
    <StaffHome employee={employee} />
  ) : (
    <ReviewerHome employee={employee} />
  );
}
