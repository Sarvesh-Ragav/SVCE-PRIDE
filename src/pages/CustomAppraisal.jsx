import { motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BreakthroughPanel } from "../components/AppraisalWorkspace";
import { Details } from "../components/ItemTable";
import PageLoader from "../components/PageLoader";
import PdfPreview from "../components/PdfPreview";
import { useAuth } from "../context/AuthContext";
import { Api, FILE_LIMITS } from "../lib/api";
import { Calc } from "../lib/calc";
import { CUSTOM_COLUMNS } from "../lib/config";
import { CUSTOM_MIN_ROWS, customRowId, emptyEntry, isCustomRow } from "../lib/form";
import { registerFlusher } from "../lib/pendingSaves";
import { getPhases } from "../lib/phases";

const BT_CODE = "A";
const BT_ITEM = `breakthrough-${BT_CODE}`;
const SCORE_FIELDS = ["goalAchievement", "hodScore", "principalScore"];

const blankRow = () => ({ ...emptyEntry(), contribution: "" });

function filled(entry) {
  return ["contribution", "goalSetting", "goalAchievement", "achievementText", "hodScore", "principalScore"].some(
    (key) => String(entry?.[key] ?? "").trim() !== ""
  );
}

function nextRowId(ids) {
  const used = ids.map((id) => Number(id.slice(4)));
  return customRowId(Math.max(0, ...used) + 1);
}

function rowErrors(entry) {
  const errors = {};
  const maxText = String(entry.goalSetting ?? "").trim();
  const max = maxText === "" ? null : Calc.parseScore(maxText);
  if (maxText !== "" && (max === null || max < 1 || max > 1000)) {
    errors.goalSetting = "Max Marks must be a number from 1 to 1000.";
  }
  for (const field of SCORE_FIELDS) {
    const text = String(entry[field] ?? "").trim();
    if (text === "") continue;
    const label = CUSTOM_COLUMNS.find((c) => c.key === field).label;
    const value = Calc.parseScore(text);
    if (value === null) errors[field] = `${label} must be a number.`;
    else if (max !== null && !errors.goalSetting && value > max) errors[field] = `${label} must be from 0 to ${max}.`;
  }
  return errors;
}

export default function CustomAppraisal({ subject, backLink }) {
  const { employee: viewer } = useAuth();
  const navigate = useNavigate();
  const isSelf = subject.userId === viewer.userId;
  const hodApplies = subject.role === "non_teaching";

  const [phases, setPhases] = useState(null);
  const [ids, setIds] = useState([]);
  const [entries, setEntries] = useState({});
  const [attachments, setAttachments] = useState({});
  const [breakthrough, setBreakthrough] = useState({ notes: "", score: "" });
  const [expanded, setExpanded] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadingItem, setUploadingItem] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);

  const savedRef = useRef({});
  const storedRef = useRef(new Set());
  const queue = useRef(Promise.resolve());
  const btPending = useRef(null);
  const btTimer = useRef(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      Api.getDeadlines(),
      Api.getCustomEntries(subject.userId),
      Api.listAttachments(subject.userId),
      Api.getBreakthroughs(subject.userId)
    ])
      .then(([deadlines, loaded, files, bt]) => {
        if (!active) return;
        const next = { ...loaded.entries };
        storedRef.current = new Set(Object.keys(next));
        const used = [...new Set([...Object.keys(next), ...Object.keys(files).filter(isCustomRow)])].filter(
          (id) => filled(next[id]) || files[id]?.length
        );
        const last = Math.max(CUSTOM_MIN_ROWS, ...used.map((id) => Number(id.slice(4))));
        const rows = Array.from({ length: last }, (_, i) => customRowId(i + 1));
        for (const id of rows) next[id] ||= blankRow();
        savedRef.current = { ...next };
        setPhases(getPhases(deadlines));
        setIds(rows);
        setEntries(next);
        setAttachments(files);
        setBreakthrough(bt[BT_CODE] || { notes: "", score: "" });
      })
      .catch((err) => active && setLoadError(err.message || "Unable to load appraisal."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [subject.userId]);

  const access = useMemo(() => {
    if (!phases) return null;
    const gate = (allowed, phase, otherwise) =>
      allowed ? { editable: phase.state === "open", note: phase.hint } : { editable: false, note: otherwise };
    return {
      goalSetting: gate(isSelf, phases.goalSetting, "Set by the faculty member"),
      goalAchievement: gate(isSelf, phases.achievement, "Entered by the faculty member"),
      hodScore: gate(hodApplies && viewer.role === "hod" && !isSelf, phases.hodReview, "Entered by the HOD"),
      principalScore: gate(viewer.role === "principal" && !isSelf, phases.principalReview, "Entered by the Principal")
    };
  }, [phases, isSelf, hodApplies, viewer.role]);

  const canEditRows = Boolean(access && (access.goalSetting.editable || access.goalAchievement.editable));
  const canEditDetails = Boolean(access?.goalAchievement.editable);
  const fields = useMemo(() => {
    if (!access) return [];
    const list = [];
    if (canEditRows) list.push("contribution");
    if (access.goalSetting.editable) list.push("goalSetting");
    if (access.goalAchievement.editable) list.push("goalAchievement", "achievementText");
    if (access.hodScore.editable) list.push("hodScore");
    if (access.principalScore.editable) list.push("principalScore");
    return list;
  }, [access, canEditRows]);

  const isDirty = useCallback(
    (id, source, editable) => editable.some((field) => source[id][field] !== savedRef.current[id]?.[field]),
    []
  );
  const dirtyIds = useMemo(() => ids.filter((id) => isDirty(id, entries, fields)), [ids, entries, fields, isDirty]);

  const latest = useRef({});
  latest.current = { ids, entries, fields, userId: subject.userId };

  const flushBreakthrough = useCallback(async () => {
    window.clearTimeout(btTimer.current);
    const pending = btPending.current;
    if (!pending) return;
    btPending.current = null;
    try {
      await Api.saveBreakthrough(latest.current.userId, BT_CODE, pending);
    } catch (err) {
      btPending.current ||= pending;
      throw err;
    }
  }, []);

  const persist = useCallback(() => {
    const run = async () => {
      await flushBreakthrough();
      const { ids: rows, entries: current, fields: editable, userId } = latest.current;
      const dirty = rows.filter((id) => isDirty(id, current, editable));
      const ready = dirty.filter((id) => Object.keys(rowErrors(current[id])).length === 0);
      if (!ready.length) return dirty.length === 0;
      setSaving(true);
      try {
        await Api.saveEntries(userId, current, ready, editable);
        savedRef.current = { ...savedRef.current };
        for (const id of ready) {
          savedRef.current[id] = { ...current[id] };
          storedRef.current.add(id);
        }
        setEntries((prev) => ({ ...prev }));
        return ready.length === dirty.length;
      } finally {
        setSaving(false);
      }
    };
    const result = queue.current.then(run, run);
    queue.current = result.catch(() => {});
    return result;
  }, [flushBreakthrough, isDirty]);

  useEffect(() => {
    if (!dirtyIds.length) return undefined;
    const timer = setTimeout(() => {
      persist().catch(() => setMessage({ tone: "error", text: "Could not save automatically. Press Save." }));
    }, 1200);
    return () => clearTimeout(timer);
  }, [entries, dirtyIds.length, persist]);

  useEffect(() => {
    const flush = () => persist().catch(() => {});
    const onVisibility = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    const unregister = registerFlusher(persist);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      unregister();
      flush();
    };
  }, [persist]);

  const closePreview = useCallback(() => setPreviewFile(null), []);

  if (loading) return <PageLoader label="Loading appraisal" />;
  if (loadError) return <p className="form-error">{loadError}</p>;

  const columns = CUSTOM_COLUMNS.filter((c) => c.key !== "hodScore" || hodApplies);
  const canEdit = fields.length > 0;
  const strip = [
    { ...phases.goalSetting, label: "Max Marks" },
    { ...phases.achievement, label: "Self Score" },
    ...(hodApplies ? [phases.hodReview] : []),
    phases.principalReview
  ];
  const focus = isSelf
    ? phases.achievement.state === "open" || phases.achievement.state === "closed"
      ? "goalAchievement"
      : "goalSetting"
    : viewer.role === "hod"
      ? "hodScore"
      : "principalScore";
  const completed = ids.filter((id) => String(entries[id][focus]).trim() !== "").length;
  const allOpen = ids.every((id) => expanded.has(id));
  const totals = Object.fromEntries(columns.map((c) => [c.key, Calc.sum(ids.map((id) => entries[id][c.key]))]));

  function change(id, field, value) {
    setEntries((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
    setMessage(null);
  }

  function addRow() {
    const id = nextRowId([...new Set([...ids, ...storedRef.current])]);
    if (Number(id.slice(4)) > 999) return;
    const row = blankRow();
    savedRef.current = { ...savedRef.current, [id]: row };
    setEntries((prev) => ({ ...prev, [id]: row }));
    setIds((prev) => [...prev, id]);
    setTimeout(() => document.querySelector(`[data-contribution="${id}"]`)?.focus(), 0);
  }

  async function removeRow(id) {
    try {
      await queue.current;
      for (const file of attachments[id] || []) await Api.deleteAttachment(file);
      if (storedRef.current.has(id)) {
        await Api.deleteCustomEntry(subject.userId, id);
        storedRef.current.delete(id);
      }
      latest.current = { ...latest.current, ids: latest.current.ids.filter((x) => x !== id) };
      setIds((prev) => prev.filter((x) => x !== id));
      setAttachments((prev) => ({ ...prev, [id]: [] }));
      setMessage(null);
    } catch (err) {
      setMessage({ tone: "error", text: err.message || "Unable to remove row." });
    }
  }

  async function save() {
    for (const [index, id] of ids.entries()) {
      const problem = Object.entries(rowErrors(entries[id])).find(([field]) => fields.includes(field) || fields.includes("goalSetting"));
      if (problem && dirtyIds.includes(id)) {
        setMessage({ tone: "error", text: `Item ${index + 1}: ${problem[1]}` });
        return false;
      }
    }
    try {
      await persist();
      setMessage({ tone: "success", text: "Saved." });
      return true;
    } catch (err) {
      setMessage({ tone: "error", text: err.message || "Unable to save." });
      return false;
    }
  }

  async function saveAndLeave() {
    if (canEdit && (dirtyIds.length || btPending.current) && !(await save())) return;
    navigate(backLink?.to || "/home");
  }

  async function handleUpload(itemId, files) {
    setUploadingItem(itemId);
    setMessage(null);
    const added = [];
    try {
      for (const file of files) {
        if ((attachments[itemId]?.length || 0) + added.length >= FILE_LIMITS.maxPerItem) {
          throw new Error(`You can attach at most ${FILE_LIMITS.maxPerItem} files per item.`);
        }
        added.push(await Api.uploadAttachment(subject.userId, itemId, file));
      }
    } catch (err) {
      setMessage({ tone: "error", text: err.message || "Unable to upload file." });
    } finally {
      if (added.length) setAttachments((prev) => ({ ...prev, [itemId]: [...(prev[itemId] || []), ...added] }));
      setUploadingItem(null);
    }
  }

  async function handleRemove(file) {
    try {
      await Api.deleteAttachment(file);
      setAttachments((prev) => ({ ...prev, [file.itemId]: (prev[file.itemId] || []).filter((f) => f.id !== file.id) }));
    } catch (err) {
      setMessage({ tone: "error", text: err.message || "Unable to remove file." });
    }
  }

  async function handleDownload(file) {
    try {
      const url = await Api.getAttachmentUrl(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      setMessage({ tone: "error", text: err.message || "Unable to open file." });
    }
  }

  function toggle(id) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      {backLink ? (
        <Link className="back-link" to={backLink.to}>
          {backLink.label}
        </Link>
      ) : null}
      <PdfPreview file={previewFile} onClose={closePreview} onDownload={handleDownload} />
      <h1 className="page-title">{isSelf ? "Staff Appraisal" : `Appraisal · ${subject.name}`}</h1>
      <p className="workspace-meta">
        {subject.name} · {subject.id} · {subject.designation} · {subject.department} · AY {subject.academicYear}
      </p>

      <ul className="phase-strip custom-phase-strip" aria-label="Appraisal windows">
        {strip.map((phase) => (
          <li key={phase.label} className={`phase-chip is-${phase.state}`}>
            <span className="phase-chip-label">{phase.label}</span>
            <span className="phase-chip-hint">{phase.hint}</span>
          </li>
        ))}
      </ul>
      <p className="progress-note">
        {completed} of {ids.length} items completed in {CUSTOM_COLUMNS.find((c) => c.key === focus).label}
      </p>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <section className="panel category">
          <div className="category-head">
            <h2 className="category-name">Contributions</h2>
          </div>
          <div className={`item-table custom-table cols-${columns.length}`} role="table" aria-label="Contributions">
            <div className="it-toolbar">
              <button type="button" className="text-link" onClick={() => setExpanded(allOpen ? new Set() : new Set(ids))}>
                {allOpen ? "Hide all details" : "Show all details"}
              </button>
            </div>

            <div className="it-head" role="row">
              <span role="columnheader">Contribution</span>
              {columns.map((column) => (
                <span key={column.key} role="columnheader" className={access[column.key].editable ? "is-open" : "is-locked"}>
                  <strong>{column.label}</strong>
                  <small>{access[column.key].note}</small>
                </span>
              ))}
              <span role="columnheader">Details</span>
            </div>

            {ids.map((id, row) => {
              const entry = entries[id];
              const errors = rowErrors(entry);
              const files = attachments[id] || [];
              const open = expanded.has(id);
              const hasText = entry.achievementText.trim() !== "";
              const hasDetails = hasText || files.length > 0;
              const max = String(entry.goalSetting).trim();
              const reviewable = storedRef.current.has(id) && filled(savedRef.current[id]);
              const removable =
                canEditRows &&
                ids.length > CUSTOM_MIN_ROWS &&
                row === ids.length - 1 &&
                entry.hodScore === "" &&
                entry.principalScore === "";
              return (
                <div className="it-item" key={id}>
                  <div className="it-row" role="row">
                    <div className="it-desc custom-desc" role="cell">
                      <span className="item-no">{row + 1}</span>
                      {canEditRows ? (
                        <input
                          type="text"
                          className="custom-contribution"
                          data-contribution={id}
                          aria-label={`Item ${row + 1} Contribution`}
                          placeholder="Enter contribution"
                          maxLength={500}
                          value={entry.contribution}
                          onChange={(event) => change(id, "contribution", event.target.value)}
                        />
                      ) : (
                        <span className="it-desc-text">{entry.contribution || "—"}</span>
                      )}
                      {removable ? (
                        <button
                          type="button"
                          className="custom-remove"
                          aria-label={`Remove item ${row + 1}`}
                          title="Remove row"
                          onClick={() => removeRow(id)}
                        >
                          ×
                        </button>
                      ) : null}
                    </div>

                    {columns.map((column) => {
                      const editable = access[column.key].editable && (isSelf || reviewable);
                      const isMax = column.key === "goalSetting";
                      return (
                        <label className={`it-cell${editable ? "" : " is-locked"}`} key={column.key} role="cell">
                          <span className="it-label">
                            {column.short}
                            {editable ? "" : " (locked)"}
                          </span>
                          <input
                            type="number"
                            min={isMax ? 1 : 0}
                            max={isMax ? 1000 : max || undefined}
                            step="any"
                            inputMode="decimal"
                            disabled={!editable}
                            value={entry[column.key]}
                            placeholder={editable ? (isMax ? "Max" : max ? `0–${max}` : "0") : "—"}
                            title={errors[column.key] || access[column.key].note}
                            aria-label={`Item ${row + 1} ${column.label}`}
                            className={errors[column.key] ? "is-invalid" : undefined}
                            onChange={(event) => change(id, column.key, event.target.value)}
                            onFocus={(event) => event.target.select()}
                            onKeyDown={(event) => ["-", "+", "e", "E"].includes(event.key) && event.preventDefault()}
                          />
                        </label>
                      );
                    })}

                    <div className="it-details-cell" role="cell">
                      <button
                        type="button"
                        className={`details-btn${hasDetails ? " has-content" : ""}`}
                        aria-expanded={open}
                        aria-controls={`details-${id}`}
                        onClick={() => toggle(id)}
                      >
                        <span>
                          {open ? "Hide" : canEditDetails ? (hasDetails ? "Edit" : "Add") : hasDetails ? "View" : "Details"}
                        </span>
                        {hasText ? <span className="details-badge">Notes</span> : null}
                        {files.length ? (
                          <span className="details-badge">
                            {files.length} {files.length === 1 ? "file" : "files"}
                          </span>
                        ) : null}
                      </button>
                    </div>
                  </div>

                  {open ? (
                    <Details
                      item={{ id }}
                      entry={entry}
                      hideMidCourse
                      canEditMidCourse={false}
                      canEdit={canEditDetails}
                      attachments={files}
                      uploading={uploadingItem === id}
                      onChange={(field, value) => change(id, field, value)}
                      onUpload={(list) => handleUpload(id, list)}
                      onRemove={handleRemove}
                      onDownload={handleDownload}
                      onPreview={setPreviewFile}
                    />
                  ) : null}
                </div>
              );
            })}

            {canEditRows ? (
              <div className="custom-add">
                <button type="button" className="btn btn-outline" onClick={addRow}>
                  + Add row
                </button>
              </div>
            ) : null}

            <div className="it-foot" role="row">
              <span className="it-foot-label" role="cell">
                Total
              </span>
              {columns.map((column) => (
                <output key={column.key} role="cell" aria-label={`${column.label} total`}>
                  <span className="it-foot-short">{column.short}</span>
                  {Calc.format(totals[column.key])}
                </output>
              ))}
              <span className="it-foot-spacer" />
            </div>
          </div>
        </section>

        <BreakthroughPanel
          category={{ code: BT_CODE, name: "Contributions" }}
          placeholder="Key breakthrough contribution…"
          value={breakthrough}
          canEdit={isSelf}
          canUpload={canEditDetails}
          files={attachments[BT_ITEM] || []}
          uploading={uploadingItem === BT_ITEM}
          onChange={(patch) => {
            const next = { ...breakthrough, ...patch };
            setBreakthrough(next);
            btPending.current = next;
            window.clearTimeout(btTimer.current);
            btTimer.current = window.setTimeout(() => {
              flushBreakthrough().catch((err) =>
                setMessage({ tone: "error", text: err.message || "Unable to save breakthrough." })
              );
            }, 500);
          }}
          onUpload={(list) => handleUpload(BT_ITEM, list)}
          onRemove={handleRemove}
          onDownload={handleDownload}
          onPreview={setPreviewFile}
        />
      </motion.div>

      <div className="workspace-actions" role="group" aria-label="Appraisal navigation">
        <p className={`workspace-message${message ? ` is-${message.tone}` : ""}`} role="status" aria-live="polite">
          {message?.text ||
            (canEdit
              ? dirtyIds.length
                ? `${dirtyIds.length} unsaved item${dirtyIds.length > 1 ? "s" : ""}`
                : "All changes saved"
              : "Read-only right now")}
        </p>
        <div className="workspace-buttons">
          {canEdit ? (
            <button type="button" className="btn btn-outline" onClick={save} disabled={saving || !dirtyIds.length}>
              {saving ? "Saving…" : "Save"}
            </button>
          ) : null}
          <button type="button" className="btn btn-primary" onClick={saveAndLeave} disabled={saving}>
            {canEdit ? "Save & Finish" : backLink ? backLink.label : "Back to Home"}
          </button>
        </div>
      </div>
    </>
  );
}
