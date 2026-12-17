import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, NavLink, useParams } from "react-router-dom";
import PageLoader from "../components/PageLoader";
import { Api } from "../lib/api";
import { getPhases } from "../lib/phases";
import { buildDirectory } from "../lib/reports";
import Deadlines from "./admin/Deadlines";
import Import from "./admin/Import";
import Overview from "./admin/Overview";
import Reports from "./admin/Reports";
import Staff from "./admin/Staff";

const TABS = [
  { key: "overview", label: "Overview", to: "/admin" },
  { key: "staff", label: "Staff", to: "/admin/staff" },
  { key: "deadlines", label: "Deadlines", to: "/admin/deadlines" },
  { key: "reports", label: "Reports", to: "/admin/reports" },
  { key: "import", label: "Import", to: "/admin/import" }
];

/** HR dashboard: master control over deadlines and staff records, with every score and report. */
export default function Admin() {
  const { tab = "overview" } = useParams();
  const [data, setData] = useState(null);
  const [deadlines, setDeadlines] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [rows, windows] = await Promise.all([Api.adminLoad(), Api.getDeadlines()]);
      setData(rows);
      setDeadlines(windows);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load the HR dashboard.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const people = useMemo(() => (data ? buildDirectory(data) : []), [data]);
  const designations = useMemo(() => [...new Set((data?.limits || []).map((row) => row.designation))], [data]);
  const phases = useMemo(() => (deadlines ? getPhases(deadlines) : null), [deadlines]);

  if (!TABS.some((t) => t.key === tab)) return <Navigate to="/admin" replace />;
  if (error && !data) return <p className="form-error">{error}</p>;
  if (!data || !phases) return <PageLoader label="Loading HR dashboard" />;

  return (
    <>
      <h1 className="page-title">HR Dashboard</h1>
      <nav className="admin-tabs" aria-label="HR dashboard sections">
        {TABS.map((t) => (
          <NavLink key={t.key} to={t.to} end className={({ isActive }) => (isActive ? "is-active" : undefined)}>
            {t.label}
          </NavLink>
        ))}
      </nav>

      {tab === "overview" ? <Overview people={people} phases={phases} /> : null}
      {tab === "staff" ? <Staff people={people} designations={designations} onChanged={load} /> : null}
      {tab === "deadlines" ? <Deadlines deadlines={deadlines} onSaved={load} /> : null}
      {tab === "reports" ? <Reports people={people} /> : null}
      {tab === "import" ? <Import data={data} onImported={load} /> : null}
    </>
  );
}
