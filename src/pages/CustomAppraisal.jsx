import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import PageLoader from "../components/PageLoader";
import { useAuth } from "../context/AuthContext";
import { Api } from "../lib/api";
import { Calc } from "../lib/calc";
import { emptyEntries } from "../lib/form";
import { getPhases } from "../lib/phases";

function scoreError(value, max) {
  const text = String(value ?? "").trim();
  if (text === "") return "";
  const parsed = Calc.parseScore(text);
  if (parsed === null || parsed > max) return `Must be from 0 to ${max}.`;
  return "";
}

function maxError(value) {
  const text = String(value ?? "").trim();
  if (!/^\d+$/.test(text)) return "Whole number from 1 to 1000.";
  const n = Number(text);
  if (n < 1 || n > 1000) return "Whole number from 1 to 1000.";
  return "";
}

export default function CustomAppraisal({ subject, backLink }) {
  const { employee: viewer } = useAuth();
  const isSelf = subject.userId === viewer.userId;
  const hodApplies = subject.role === "non_teaching";
  const [phases, setPhases] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState({ title: "", maxMarks: "" });
  const savedRef = useRef({});
  const timerRef = useRef(null);

  const canEditCriteria = isSelf && phases?.achievement.state === "open";
  const canEditSelf = isSelf && phases?.achievement.state === "open";
  const canEditHod = hodApplies && viewer.role === "hod" && !isSelf && phases?.hodReview.state === "open";
  const canEditPrincipal = viewer.role === "principal" && !isSelf && phases?.principalReview.state === "open";

  const load = useCallback(async () => {
    const [deadlines, criteria, form] = await Promise.all([
      Api.getDeadlines(),
      Api.listCriteria(subject.userId),
      Api.getCustomForm(subject.userId)
    ]);
    const entries = await Api.getEntries(subject.userId, form);
    const next = criteria.map((row) => ({
      itemId: row.item_id,
      title: row.title,
      maxMarks: String(row.max_marks),
      selfScore: entries[row.item_id]?.goalAchievement || "",
      hodScore: entries[row.item_id]?.hodScore || "",
      principalScore: entries[row.item_id]?.principalScore || ""
    }));
    setPhases(getPhases(deadlines));
    setRows(next);
    savedRef.current = Object.fromEntries(next.map((row) => [row.itemId, { ...row }]));
  }, [subject.userId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    load()
      .catch((err) => active && setError(err.message || "Unable to load appraisal."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [load]);

  const dirty = useMemo(
    () =>
      rows.filter((row) => {
        const saved = savedRef.current[row.itemId];
        if (!saved) return false;
        return (
          (canEditCriteria && (row.title !== saved.title || row.maxMarks !== saved.maxMarks)) ||
          (canEditSelf && row.selfScore !== saved.selfScore) ||
          (canEditHod && row.hodScore !== saved.hodScore) ||
          (canEditPrincipal && row.principalScore !== saved.principalScore)
        );
      }),
    [rows, canEditCriteria, canEditSelf, canEditHod, canEditPrincipal]
  );

  const persist = useCallback(async () => {
    for (const row of dirty) {
      const max = Number(row.maxMarks);
      if (canEditCriteria) {
        if (!row.title.trim()) throw new Error("Criterion is required.");
        const problem = maxError(row.maxMarks);
        if (problem) throw new Error(problem);
        await Api.updateCriterion(subject.userId, row.itemId, { title: row.title, maxMarks: max });
      }
      const fields = [];
      const entries = emptyEntries({ itemIds: [row.itemId] });
      if (canEditSelf) {
        const problem = scoreError(row.selfScore, max);
        if (problem) throw new Error(`Self score ${problem}`);
        entries[row.itemId].goalAchievement = row.selfScore;
        fields.push("goalAchievement");
      }
      if (canEditHod) {
        const problem = scoreError(row.hodScore, max);
        if (problem) throw new Error(`HOD score ${problem}`);
        entries[row.itemId].hodScore = row.hodScore;
        fields.push("hodScore");
      }
      if (canEditPrincipal) {
        const problem = scoreError(row.principalScore, max);
        if (problem) throw new Error(`Principal score ${problem}`);
        entries[row.itemId].principalScore = row.principalScore;
        fields.push("principalScore");
      }
      if (fields.length) await Api.saveEntries(subject.userId, entries, [row.itemId], fields);
      savedRef.current[row.itemId] = { ...row };
    }
  }, [dirty, canEditCriteria, canEditSelf, canEditHod, canEditPrincipal, subject.userId]);

  useEffect(() => {
    if (!dirty.length) return undefined;
    timerRef.current = window.setTimeout(() => {
      persist().catch((err) => setMessage(err.message || "Unable to save."));
    }, 800);
    return () => window.clearTimeout(timerRef.current);
  }, [dirty, persist]);

  function change(itemId, field, value) {
    setRows((prev) => prev.map((row) => (row.itemId === itemId ? { ...row, [field]: value } : row)));
    setMessage("");
  }

  async function addRow(event) {
    event.preventDefault();
    const title = draft.title.trim();
    const problem = maxError(draft.maxMarks);
    if (!title) {
      setMessage("Criterion is required.");
      return;
    }
    if (problem) {
      setMessage(problem);
      return;
    }
    try {
      await persist();
      await Api.addCriterion(subject.userId, {
        title,
        maxMarks: Number(draft.maxMarks),
        sortOrder: rows.length + 1
      });
      setDraft({ title: "", maxMarks: "" });
      await load();
    } catch (err) {
      setMessage(err.message || "Unable to add criterion.");
    }
  }

  async function removeRow(itemId) {
    try {
      await Api.deleteCriterion(subject.userId, itemId);
      await load();
    } catch (err) {
      setMessage(err.message || "Unable to remove criterion.");
    }
  }

  async function save() {
    try {
      await persist();
      setMessage(dirty.length ? "Saved." : "");
    } catch (err) {
      setMessage(err.message || "Unable to save.");
    }
  }

  if (loading) return <PageLoader label="Loading appraisal" />;
  if (error) return <p className="form-error">{error}</p>;

  const totals = rows.reduce(
    (sum, row) => ({
      max: sum.max + (Number(row.maxMarks) || 0),
      self: sum.self + (Calc.parseScore(row.selfScore) || 0),
      hod: sum.hod + (Calc.parseScore(row.hodScore) || 0),
      principal: sum.principal + (Calc.parseScore(row.principalScore) || 0)
    }),
    { max: 0, self: 0, hod: 0, principal: 0 }
  );

  return (
    <>
      {backLink ? (
        <Link className="back-link" to={backLink.to}>
          {backLink.label}
        </Link>
      ) : null}
      <h1 className="page-title">{isSelf ? "Self Appraisal" : subject.name}</h1>
      <section className="panel criteria-panel">
        <div className="admin-table-wrap">
          <table className="admin-table criteria-table">
            <thead>
              <tr>
                <th scope="col">Criterion</th>
                <th scope="col">Max marks</th>
                <th scope="col">Self score</th>
                {hodApplies ? <th scope="col">HOD score</th> : null}
                <th scope="col">Principal score</th>
                {canEditCriteria ? <th scope="col" /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.itemId}>
                  <td>
                    {canEditCriteria ? (
                      <input
                        className="criteria-input"
                        value={row.title}
                        maxLength={200}
                        onChange={(event) => change(row.itemId, "title", event.target.value)}
                      />
                    ) : (
                      row.title
                    )}
                  </td>
                  <td>
                    {canEditCriteria ? (
                      <input
                        className="criteria-score"
                        inputMode="numeric"
                        value={row.maxMarks}
                        onChange={(event) => change(row.itemId, "maxMarks", event.target.value)}
                      />
                    ) : (
                      row.maxMarks
                    )}
                  </td>
                  <td>
                    {canEditSelf ? (
                      <input
                        className="criteria-score"
                        inputMode="decimal"
                        value={row.selfScore}
                        onChange={(event) => change(row.itemId, "selfScore", event.target.value)}
                      />
                    ) : (
                      row.selfScore || "–"
                    )}
                  </td>
                  {hodApplies ? (
                    <td>
                      {canEditHod ? (
                        <input
                          className="criteria-score"
                          inputMode="decimal"
                          value={row.hodScore}
                          onChange={(event) => change(row.itemId, "hodScore", event.target.value)}
                        />
                      ) : (
                        row.hodScore || "–"
                      )}
                    </td>
                  ) : null}
                  <td>
                    {canEditPrincipal ? (
                      <input
                        className="criteria-score"
                        inputMode="decimal"
                        value={row.principalScore}
                        onChange={(event) => change(row.itemId, "principalScore", event.target.value)}
                      />
                    ) : (
                      row.principalScore || "–"
                    )}
                  </td>
                  {canEditCriteria ? (
                    <td>
                      <button type="button" className="text-link" onClick={() => removeRow(row.itemId)}>
                        Remove
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
              {rows.length ? (
                <tr className="fv-total">
                  <th scope="row">Total</th>
                  <td>{totals.max}</td>
                  <td>{totals.self}</td>
                  {hodApplies ? <td>{totals.hod}</td> : null}
                  <td>{totals.principal}</td>
                  {canEditCriteria ? <td /> : null}
                </tr>
              ) : (
                <tr>
                  <td colSpan={hodApplies ? 6 : 5} className="null-copy">
                    No criteria yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {canEditCriteria ? (
          <form className="criteria-add" onSubmit={addRow}>
            <input
              className="criteria-input"
              placeholder="Criterion"
              maxLength={200}
              value={draft.title}
              onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
            />
            <input
              className="criteria-score"
              placeholder="Max marks"
              inputMode="numeric"
              value={draft.maxMarks}
              onChange={(event) => setDraft((prev) => ({ ...prev, maxMarks: event.target.value }))}
            />
            <button type="submit" className="btn btn-primary">
              Add
            </button>
          </form>
        ) : null}
        {canEditCriteria || canEditSelf || canEditHod || canEditPrincipal ? (
          <div className="workspace-actions">
            <p className="workspace-message" role="status">
              {message}
            </p>
            <button type="button" className="btn btn-primary" onClick={save}>
              Save
            </button>
          </div>
        ) : message ? (
          <p className="form-error">{message}</p>
        ) : null}
      </section>
    </>
  );
}
