import { useState } from "react";
import { Api } from "../../lib/api";
import { CONFIG } from "../../lib/config";
import { getPhases } from "../../lib/phases";

const WINDOWS = [
  {
    key: "goalSetting",
    phase: "goalSetting",
    label: "Goal Setting",
    who: "Faculty and HODs set the goals for their own appraisal."
  },
  {
    key: "midCourse",
    phase: "midCourse",
    label: "Mid-Course Review",
    who: "Faculty and HODs enter a short mid-course review note."
  },
  {
    key: "achievement",
    phase: "achievement",
    label: "Goal Achievement",
    who: "Faculty and HODs enter their achievements, notes and PDF proof."
  },
  {
    key: "hodReview",
    phase: "hodReview",
    label: "Final HOD Review",
    who: "HODs score the faculty who report to them."
  },
  {
    key: "principalReview",
    phase: "principalReview",
    label: "Final Principal Review",
    who: "The Principal scores all faculty and HODs."
  }
];

const PILL = {
  open: ["info", "Open now"],
  upcoming: ["neutral", "Upcoming"],
  closed: ["warn", "Closed"],
  unset: ["neutral", "Not set"]
};

/** Master control: when each stage opens and closes. The database enforces these dates for everyone. */
export default function Timelines({ deadlines, onSaved }) {
  const [form, setForm] = useState({ ...deadlines });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const dirty = Object.keys(deadlines).some((k) => form[k] !== deadlines[k]);
  const preview = getPhases(form);

  function set(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setMessage(null);
  }

  async function save(event) {
    event.preventDefault();
    for (const w of WINDOWS) {
      const opens = form[`${w.key}Opens`];
      const closes = form[`${w.key}Closes`];
      if (!opens || !closes) return setMessage({ tone: "error", text: `Set both dates for ${w.label}.` });
      if (closes < opens) return setMessage({ tone: "error", text: `${w.label} cannot close before it opens.` });
    }
    setSaving(true);
    try {
      await Api.saveDeadlines(form);
      await onSaved();
      setMessage({ tone: "success", text: "Timelines saved. They apply to everyone immediately." });
    } catch (err) {
      setMessage({ tone: "error", text: err.message || "Unable to save timelines." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="panel" onSubmit={save} aria-label="Timelines">
      <h2 className="section-title">Timelines for {CONFIG.academicYear}</h2>
      <p className="muted-copy">
        Each stage is open from its first date to its last date, both included, in Indian time. Outside its window a
        stage is locked for everyone, whatever they do on screen.
      </p>

      <ul className="deadline-editor">
        {WINDOWS.map((w) => {
          const [tone, label] = PILL[preview[w.phase].state];
          return (
            <li key={w.key} className="deadline-edit-row">
              <div className="deadline-edit-who">
                <p className="deadline-label">{w.label}</p>
                <p className="deadline-date">{w.who}</p>
                <span className={`status-pill status-pill-${tone}`}>{label}</span>
              </div>
              <div className="field">
                <label htmlFor={`${w.key}-opens`}>Opens</label>
                <input
                  id={`${w.key}-opens`}
                  type="date"
                  className="admin-input"
                  value={form[`${w.key}Opens`] || ""}
                  onChange={(e) => set(`${w.key}Opens`, e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor={`${w.key}-closes`}>Closes</label>
                <input
                  id={`${w.key}-closes`}
                  type="date"
                  className="admin-input"
                  value={form[`${w.key}Closes`] || ""}
                  min={form[`${w.key}Opens`] || undefined}
                  onChange={(e) => set(`${w.key}Closes`, e.target.value)}
                  required
                />
              </div>
            </li>
          );
        })}
      </ul>

      <div className="admin-actions">
        <p className={`workspace-message${message ? ` is-${message.tone}` : ""}`} role="status" aria-live="polite">
          {message?.text || (dirty ? "You have unsaved changes." : "")}
        </p>
        <div className="workspace-buttons">
          <button
            type="button"
            className="btn btn-outline"
            disabled={!dirty || saving}
            onClick={() => {
              setForm({ ...deadlines });
              setMessage(null);
            }}
          >
            Discard
          </button>
          <button type="submit" className="btn btn-primary" disabled={!dirty || saving}>
            {saving ? "Saving…" : "Save timelines"}
          </button>
        </div>
      </div>
    </form>
  );
}
