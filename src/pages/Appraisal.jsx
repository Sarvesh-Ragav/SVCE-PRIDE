import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";
import { Api } from "../lib/api";
import { Calc } from "../lib/calc";
import { CATEGORIES, COLUMN_KEYS, COLUMNS, CONFIG, ITEM_IDS } from "../lib/config";

function emptyEntries() {
  const entries = {};
  for (const id of ITEM_IDS) {
    entries[id] = {
      goalSetting: "",
      goalAchievement: "",
      hodScore: "",
      principalScore: ""
    };
  }
  return entries;
}

function entriesFromPayload(payload) {
  const entries = emptyEntries();
  if (!payload?.categories) return entries;
  for (const category of payload.categories) {
    for (const item of category.items || []) {
      if (!entries[item.id]) continue;
      for (const column of COLUMNS) {
        const value = item[column.key];
        entries[item.id][column.key] = value == null || value === "" ? "" : String(value);
      }
    }
  }
  return entries;
}

export default function Appraisal() {
  const { employee } = useAuth();
  const [entries, setEntries] = useState(emptyEntries);
  const [invalid, setInvalid] = useState({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    Api.getAppraisal(CONFIG.academicYear)
      .then((saved) => {
        if (!active) return;
        if (saved?.payload) setEntries(entriesFromPayload(saved.payload));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const finals = useMemo(() => Calc.finalTotals(entries), [entries]);

  function isInvalidValue(raw) {
    return Calc.parseScore(raw) === null;
  }

  function updateScore(itemId, columnKey, value) {
    setEntries((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], [columnKey]: value }
    }));
    setInvalid((prev) => ({
      ...prev,
      [`${itemId}:${columnKey}`]: isInvalidValue(value)
    }));
    setFormError("");
  }

  function handleKeyDown(event, itemId, columnKey) {
    if (["-", "+", "e", "E"].includes(event.key)) {
      event.preventDefault();
      return;
    }
    if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
    const next = Calc.nextField(
      ITEM_IDS,
      COLUMN_KEYS,
      itemId,
      columnKey,
      event.shiftKey ? -1 : 1
    );
    if (!next) return;
    event.preventDefault();
    const field = document.querySelector(
      `input[data-item="${next.id}"][data-column="${next.column}"]`
    );
    field?.focus();
    field?.select();
  }

  function resetForm() {
    setEntries(emptyEntries());
    setInvalid({});
    setFormError("");
  }

  function handleSubmit(event) {
    event.preventDefault();
    const nextInvalid = {};
    let firstInvalid = null;
    let hasValue = false;

    for (const id of ITEM_IDS) {
      for (const column of COLUMNS) {
        const value = entries[id][column.key];
        if (String(value).trim() !== "") hasValue = true;
        if (isInvalidValue(value)) {
          nextInvalid[`${id}:${column.key}`] = true;
          if (!firstInvalid) firstInvalid = { id, column: column.key };
        }
      }
    }

    setInvalid(nextInvalid);
    if (Object.keys(nextInvalid).length) {
      setFormError("Enter only numbers that are zero or more in the highlighted fields.");
      document
        .querySelector(`input[data-item="${firstInvalid.id}"][data-column="${firstInvalid.column}"]`)
        ?.focus();
      return;
    }
    if (!hasValue) {
      setFormError("Enter at least one value before submitting.");
      document.querySelector("input[data-item]")?.focus();
      return;
    }
    setConfirmOpen(true);
  }

  async function confirmSubmit() {
    setSubmitting(true);
    try {
      const submission = Calc.buildSubmission(employee, entries, new Date().toISOString());
      await Api.submitAppraisal(submission);
      setConfirmOpen(false);
      setResultOpen(true);
    } catch (err) {
      setConfirmOpen(false);
      setFormError(err.message || "Unable to save appraisal.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1 className="page-title">Staff Appraisal</h1>

      <motion.section
        className="panel"
        aria-labelledby="employee-heading"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <h2 id="employee-heading" className="section-title">
          Employee Details
        </h2>
        <dl className="employee-grid">
          <div>
            <dt>Employee Name</dt>
            <dd>{employee.name}</dd>
          </div>
          <div>
            <dt>Employee ID</dt>
            <dd>{employee.id}</dd>
          </div>
          <div>
            <dt>Designation</dt>
            <dd>{employee.designation}</dd>
          </div>
          <div>
            <dt>Department</dt>
            <dd>{employee.department}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{employee.email}</dd>
          </div>
          <div>
            <dt>Academic Year</dt>
            <dd>{employee.academicYear}</dd>
          </div>
        </dl>
      </motion.section>

      {loading ? <p className="muted-copy">Loading saved appraisal…</p> : null}

      <form id="appraisal-form" onSubmit={handleSubmit} noValidate>
        {CATEGORIES.map((category, categoryIndex) => {
          const totals = Calc.categoryTotals(category, entries);
          return (
            <motion.section
              key={category.code}
              className="panel category"
              data-category={category.code}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.04 * categoryIndex, duration: 0.3 }}
            >
              <div className="category-head">
                <h2 className="category-name">
                  Category {category.code} – {category.name}
                </h2>
                <p className="category-weight">
                  Weightage: <strong>{category.weightage}%</strong>
                </p>
              </div>

              <div className="grid-row grid-head">
                <span>Contribution</span>
                {COLUMNS.map((column) => (
                  <span key={column.key}>{column.label}</span>
                ))}
              </div>

              {category.items.map((item) => (
                <div className="grid-row item-row" key={item.id}>
                  <div className="item-desc">
                    <span className="item-no">{item.id}</span>
                    <span>{item.description}</span>
                  </div>
                  {COLUMNS.map((column) => {
                    const key = `${item.id}:${column.key}`;
                    return (
                      <label className="cell" key={column.key}>
                        <span className="cell-label">{column.label}</span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          data-item={item.id}
                          data-column={column.key}
                          aria-label={`${item.id} ${column.label}`}
                          className={invalid[key] ? "is-invalid" : undefined}
                          value={entries[item.id][column.key]}
                          onChange={(event) => updateScore(item.id, column.key, event.target.value)}
                          onKeyDown={(event) => handleKeyDown(event, item.id, column.key)}
                        />
                      </label>
                    );
                  })}
                </div>
              ))}

              <div className="grid-row totals-row">
                <span className="totals-spacer" />
                {COLUMNS.map((column) => (
                  <div className="total" key={column.key}>
                    <span className="total-label">{column.label} Total</span>
                    <output>{Calc.format(totals[column.key])}</output>
                  </div>
                ))}
              </div>
            </motion.section>
          );
        })}

        <section className="panel final-panel" aria-labelledby="final-heading">
          <h2 id="final-heading" className="section-title">
            Final Cumulative Total
          </h2>
          <div className="final-grid">
            {COLUMNS.map((column) => (
              <div className="final-box" key={column.key}>
                <span className="final-label">Final {column.label} Total</span>
                <output>{Calc.format(finals[column.key])}</output>
              </div>
            ))}
          </div>
        </section>

        {formError ? (
          <p id="form-error" className="form-error" role="alert">
            {formError}
          </p>
        ) : null}

        <div className="form-actions">
          <button type="button" className="btn btn-outline" onClick={resetForm}>
            Reset Form
          </button>
          <button type="submit" className="btn btn-primary">
            Submit Appraisal
          </button>
        </div>
      </form>

      <Modal
        open={confirmOpen}
        title="Submit Appraisal"
        onClose={() => (!submitting ? setConfirmOpen(false) : null)}
        actions={
          <>
            <button
              type="button"
              className="btn btn-outline"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={submitting} onClick={confirmSubmit}>
              {submitting ? "Saving…" : "Confirm"}
            </button>
          </>
        }
      >
        <p>Do you want to submit this appraisal?</p>
        <dl className="summary">
          {COLUMNS.map((column) => (
            <div key={column.key}>
              <dt>Final {column.label} Total</dt>
              <dd>{Calc.format(finals[column.key])}</dd>
            </div>
          ))}
        </dl>
      </Modal>

      <Modal
        open={resultOpen}
        title="Appraisal Submitted"
        onClose={() => setResultOpen(false)}
        actions={
          <Link className="btn btn-primary" to="/home" onClick={() => setResultOpen(false)}>
            Back to Home
          </Link>
        }
      >
        <p>Your appraisal for Academic Year 2026–27 has been saved.</p>
        <ol className="guidelines-list result-next-steps">
          <li>Your Goal Setting / Goal Achievement entries are stored against your staff record.</li>
          <li>You can reopen this form anytime to review or update and submit again.</li>
          <li>HOD Score and Principal Score are entered later by the Head of Department and Principal.</li>
          <li>Past-year PDF reports will appear under Staff → Past Year Reports when published.</li>
        </ol>
      </Modal>
    </>
  );
}
