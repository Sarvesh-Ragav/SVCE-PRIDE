import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageLoader from "../components/PageLoader";
import { useAuth } from "../context/AuthContext";
import { Api } from "../lib/api";
import { Calc } from "../lib/calc";
import { CUSTOM_COLUMNS, CUSTOM_ITEM_ID } from "../lib/config";
import { buildCustomForm, emptyEntry } from "../lib/form";
import { getPhases } from "../lib/phases";

const form = buildCustomForm();

export default function CustomAppraisal({ subject, backLink }) {
  const { employee: viewer } = useAuth();
  const isSelf = subject.userId === viewer.userId;
  const hodApplies = subject.role === "non_teaching";
  const [phases, setPhases] = useState(null);
  const [entry, setEntry] = useState(emptyEntry);
  const [saved, setSaved] = useState(emptyEntry);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([Api.getDeadlines(), Api.getEntries(subject.userId, form)])
      .then(([deadlines, entries]) => {
        if (!active) return;
        setPhases(getPhases(deadlines));
        setEntry(entries[CUSTOM_ITEM_ID]);
        setSaved(entries[CUSTOM_ITEM_ID]);
      })
      .catch((err) => active && setError(err.message || "Unable to load appraisal."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [subject.userId]);

  if (loading) return <PageLoader label="Loading appraisal" />;
  if (error) return <p className="form-error">{error}</p>;

  const editable = {
    goalAchievement: isSelf && phases.achievement.state === "open",
    hodScore: hodApplies && viewer.role === "hod" && !isSelf && phases.hodReview.state === "open",
    principalScore: viewer.role === "principal" && !isSelf && phases.principalReview.state === "open"
  };
  const columns = CUSTOM_COLUMNS.filter((c) => c.key !== "hodScore" || hodApplies);
  const own = columns.find((c) => editable[c.key]);
  const value = own ? String(entry[own.key]).trim() : "";
  const invalid = own ? Calc.parseScore(value) === null : false;
  const dirty = own ? value !== String(saved[own.key]).trim() : false;

  function change(key, next) {
    setEntry((prev) => ({ ...prev, [key]: next }));
    setStatus(null);
  }

  async function save(event) {
    event.preventDefault();
    if (!own || saving) return;
    if (invalid) {
      setStatus({ error: true, text: `${own.label} must be a number.` });
      return;
    }
    if (!dirty) return;
    const next = { ...entry, [own.key]: value };
    setSaving(true);
    try {
      await Api.saveEntries(subject.userId, { [CUSTOM_ITEM_ID]: next }, [CUSTOM_ITEM_ID], [own.key]);
      setEntry(next);
      setSaved(next);
      setStatus({ text: "Saved" });
    } catch (err) {
      setStatus({ error: true, text: err.message || "Unable to save." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="score-page">
      {backLink ? (
        <Link className="back-link" to={backLink.to}>
          {backLink.label}
        </Link>
      ) : null}
      <h1 className="page-title">{isSelf ? "Self Appraisal" : subject.name}</h1>
      <form className="panel score-card" onSubmit={save}>
        <div className="score-grid">
          {columns.map((c) =>
            editable[c.key] ? (
              <label className="score-field is-editable" key={c.key}>
                <span className="score-label">{c.label}</span>
                <input
                  className={`score-input${invalid ? " is-invalid" : ""}`}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="–"
                  maxLength={10}
                  value={entry[c.key]}
                  onChange={(event) => change(c.key, event.target.value)}
                />
              </label>
            ) : (
              <div className="score-field" key={c.key}>
                <span className="score-label">{c.label}</span>
                <span className="score-value">{entry[c.key] === "" ? "–" : entry[c.key]}</span>
              </div>
            )
          )}
        </div>
        {own ? (
          <div className="score-actions">
            <span className={`score-status${status?.error ? " is-error" : ""}`} role="status">
              {status?.text}
            </span>
            <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        ) : null}
      </form>
    </div>
  );
}
