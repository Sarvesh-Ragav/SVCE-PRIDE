import { motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Api, FILE_LIMITS } from "../lib/api";
import { emptyEntries } from "../lib/form";
import { Calc } from "../lib/calc";
import { registerFlusher } from "../lib/pendingSaves";
import { AREAS, COLUMNS } from "../lib/config";
import { editableFields, formatDate, getAccess, getPhases } from "../lib/phases";
import { focusField, overallProgress } from "../lib/progress";
import CategoryTimeline from "./CategoryTimeline";
import ItemTable from "./ItemTable";
import PageLoader from "./PageLoader";
import PdfPreview from "./PdfPreview";

const NUMERIC_FIELDS = ["goalSetting", "goalAchievement", "hodScore", "principalScore"];

function PhaseStrip({ phases }) {
  return (
    <ul className="phase-strip" aria-label="Appraisal windows">
      {[phases.goalSetting, phases.midCourse, phases.achievement, phases.hodReview, phases.principalReview].map((phase) => (
        <li key={phase.label} className={`phase-chip is-${phase.state}`}>
          <span className="phase-chip-label">{phase.label}</span>
          <span className="phase-chip-hint">{phase.hint}</span>
        </li>
      ))}
    </ul>
  );
}

const SUMMARY_COLUMNS = [
  { key: "goalAchievement", label: "Self Score" },
  { key: "hodScore", label: "Score by HOD" },
  { key: "principalScore", label: "Final Score by Principal" }
];

function SummaryView({ subject, entries, form }) {
  const finals = Calc.finalTotals(form, entries);
  const areas = Calc.areaTotals(form, entries);
  return (
    <>
      <section className="panel" aria-labelledby="employee-heading">
        <h2 id="employee-heading" className="section-title">
          Employee Details
        </h2>
        <dl className="employee-grid">
          <div>
            <dt>Employee Name</dt>
            <dd>{subject.name}</dd>
          </div>
          <div>
            <dt>Employee ID</dt>
            <dd>{subject.id}</dd>
          </div>
          <div>
            <dt>Designation</dt>
            <dd>{subject.designation}</dd>
          </div>
          <div>
            <dt>Department</dt>
            <dd>{subject.department}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{subject.email}</dd>
          </div>
          <div>
            <dt>Date of Joining</dt>
            <dd>{formatDate(subject.dateOfJoining) || "—"}</dd>
          </div>
          <div>
            <dt>Appraiser Name</dt>
            <dd>{subject.appraiserName || "—"}</dd>
          </div>
          <div>
            <dt>Reviewer</dt>
            <dd>{subject.reviewerName || "—"}</dd>
          </div>
          <div>
            <dt>Academic Year</dt>
            <dd>{subject.academicYear}</dd>
          </div>
        </dl>
      </section>

      <section className="panel" aria-labelledby="totals-heading">
        <h2 id="totals-heading" className="section-title">
          Score by head
        </h2>
        <div className="table-scroll">
          <table className="summary-table">
            <thead>
              <tr>
                <th scope="col">Head</th>
                <th scope="col">Maximum</th>
                {SUMMARY_COLUMNS.map((column) => (
                  <th scope="col" key={column.key}>
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {form.categories.map((category) => {
                const totals = Calc.categoryTotals(category, entries);
                return (
                  <tr key={category.code}>
                    <th scope="row">{category.name}</th>
                    <td>{Calc.maxOf(category.items)}</td>
                    {SUMMARY_COLUMNS.map((column) => (
                      <td key={column.key}>{Calc.format(totals[column.key])}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td>{form.total}</td>
                {SUMMARY_COLUMNS.map((column) => (
                  <td key={column.key}>{Calc.format(finals[column.key])}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Score by area table commented out for now — uncomment to restore.
      <section className="panel" aria-labelledby="areas-heading">
        <h2 id="areas-heading" className="section-title">
          Score by area
        </h2>
        <div className="table-scroll">
          <table className="summary-table">
            <thead>
              <tr>
                <th scope="col">Area</th>
                <th scope="col">Maximum</th>
                {SUMMARY_COLUMNS.map((column) => (
                  <th scope="col" key={column.key}>
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {AREAS.map((area) => (
                <tr key={area.key}>
                  <th scope="row">{area.label}</th>
                  <td>{Calc.maxOf(form.items.filter((item) => item.area === area.key))}</td>
                  {SUMMARY_COLUMNS.map((column) => (
                    <td key={column.key}>{Calc.format(areas[area.key][column.key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td>{form.total}</td>
                {SUMMARY_COLUMNS.map((column) => (
                  <td key={column.key}>{Calc.format(finals[column.key])}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
      */}
    </>
  );
}

export function BreakthroughPanel({
  category,
  placeholder,
  value,
  canEdit,
  canUpload,
  files,
  uploading,
  onChange,
  onUpload,
  onRemove,
  onDownload,
  onPreview
}) {
  const fileInput = useRef(null);
  return (
    <section className="panel breakthrough-panel" aria-label="Breakthrough">
      <div className="bt-head">
        <h3 className="bt-title">Breakthrough</h3>
        <label className="bt-score">
          <span>Score</span>
          <input
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            disabled={!canEdit}
            value={value.score}
            placeholder="0"
            onChange={(event) => onChange({ score: event.target.value })}
          />
        </label>
      </div>

      <div className="bt-body">
        <textarea
          rows={2}
          maxLength={2000}
          disabled={!canEdit}
          placeholder={canEdit ? placeholder || `Key breakthrough contribution under ${category.name}…` : "No breakthrough recorded."}
          value={value.notes}
          onChange={(event) => onChange({ notes: event.target.value })}
        />

        <div className="bt-files">
          <div className="bt-file-bar">
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              accept={FILE_LIMITS.accept}
              onChange={(event) => {
                const list = [...event.target.files];
                event.target.value = "";
                if (list.length) onUpload(list);
              }}
            />
            <button
              type="button"
              className="btn btn-outline bt-upload-btn"
              disabled={!canUpload || uploading || files.length >= FILE_LIMITS.maxPerItem}
              onClick={() => fileInput.current?.click()}
            >
              {uploading ? "Uploading…" : "Attach PDF"}
            </button>
            <span className="bt-hint">PDF · max 25 KB</span>
          </div>

          {files.length ? (
            <ul className="bt-file-list">
              {files.map((file) => (
                <li key={file.id}>
                  <button type="button" className="attachment-name" onClick={() => onPreview(file)}>
                    {file.name}
                  </button>
                  <button type="button" className="attachment-action" onClick={() => onDownload(file)}>
                    Download
                  </button>
                  {canUpload ? (
                    <button type="button" className="attachment-remove" onClick={() => onRemove(file)}>
                      Remove
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/**
 * One staff member's appraisal, one category per screen.
 * `viewerRole` decides which columns are editable and `basePath` where the timeline links go.
 */
export default function AppraisalWorkspace({ subject, basePath, backLink }) {
  const { employee: viewer } = useAuth();
  const { cat } = useParams();
  const navigate = useNavigate();
  const viewerRole = viewer.role;
  const isSelf = subject.userId === viewer.userId;

  const [phases, setPhases] = useState(null);
  const [form, setForm] = useState(null);
  const [entries, setEntries] = useState({});
  const [breakthroughs, setBreakthroughs] = useState({});
  const [attachments, setAttachments] = useState({});
  const savedRef = useRef({});
  const btTimerRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [invalid, setInvalid] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadingItem, setUploadingItem] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      Api.getDeadlines(),
      Api.getForm(subject.designation),
      Api.listAttachments(subject.userId),
      Api.getBreakthroughs(subject.userId)
    ])
      .then(async ([deadlines, loadedForm, files, loadedBt]) => {
        const loaded = await Api.getEntries(subject.userId, loadedForm);
        if (!active) return;
        setPhases(getPhases(deadlines));
        setForm(loadedForm);
        setEntries(loaded);
        savedRef.current = loaded;
        setAttachments(files);
        setBreakthroughs(loadedBt);
      })
      .catch((err) => active && setLoadError(err.message || "Unable to load appraisal."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [subject.userId, subject.designation]);

  const access = useMemo(
    () => (phases ? getAccess(viewerRole, isSelf, phases) : null),
    [phases, viewerRole, isSelf]
  );
  const fields = useMemo(() => (access ? editableFields(access) : []), [access]);

  const dirtyIds = useMemo(
    () =>
      Object.keys(entries).filter((id) =>
        fields.some((field) => entries[id][field] !== savedRef.current[id][field])
      ),
    // savedRef is mutated after saves together with entries, so entries is a sufficient dependency
    [entries, fields]
  );

  useEffect(() => {
    if (!dirtyIds.length) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirtyIds.length]);

  // Everything that reaches the database goes through persist(): writes are queued one after another,
  // and only items whose numbers are valid are sent (empty boxes are fine, so partial work is kept).
  const latest = useRef({ entries, fields, subject, form });
  latest.current = { entries, fields, subject, form };
  const queue = useRef(Promise.resolve());

  /** Error text for one typed value against the line's maximum, or "" when it is fine. */
  const problem = (frm, itemId, field, value) => {
    const item = frm?.itemById.get(itemId);
    return item ? Calc.checkScore(field, value, item.max) : "";
  };

  const handleChange = useCallback((itemId, field, value) => {
    setEntries((prev) => ({ ...prev, [itemId]: { ...prev[itemId], [field]: value } }));
    if (NUMERIC_FIELDS.includes(field)) {
      const message = problem(latest.current.form, itemId, field, value);
      setInvalid((prev) => ({ ...prev, [itemId]: { ...prev[itemId], [field]: message } }));
    }
    setMessage(null);
  }, []);

  const persist = useCallback(() => {
    const run = async () => {
      const { entries: current, fields: editable, subject: who, form: frm } = latest.current;
      if (!editable.length) return true;
      const dirty = Object.keys(current).filter((id) =>
        editable.some((field) => current[id][field] !== savedRef.current[id]?.[field])
      );
      const ready = dirty.filter((id) =>
        NUMERIC_FIELDS.every((field) => !editable.includes(field) || problem(frm, id, field, current[id][field]) === "")
      );
      if (!ready.length) return dirty.length === 0;
      setSaving(true);
      try {
        await Api.saveEntries(who.userId, current, ready, editable);
        savedRef.current = { ...savedRef.current };
        for (const id of ready) savedRef.current[id] = { ...current[id] };
        setEntries((prev) => ({ ...prev }));
        return ready.length === dirty.length;
      } finally {
        setSaving(false);
      }
    };
    const result = queue.current.then(run, run);
    queue.current = result.catch(() => {});
    return result;
  }, []);

  async function save() {
    for (const id of dirtyIds) {
      for (const field of NUMERIC_FIELDS) {
        const text = fields.includes(field) ? problem(form, id, field, entries[id][field]) : "";
        if (text) {
          const head = form.categories.find((c) => c.items.some((item) => item.id === id));
          const row = head.items.findIndex((item) => item.id === id) + 1;
          setMessage({ tone: "error", text: `${head.name}, item ${row}: ${text}` });
          setInvalid((prev) => ({ ...prev, [id]: { ...prev[id], [field]: text } }));
          document.querySelector(`input[data-item="${id}"][data-column="${field}"]`)?.focus();
          return false;
        }
      }
    }
    if (!dirtyIds.length) {
      setMessage({ tone: "info", text: "No changes to save." });
      return true;
    }
    const count = dirtyIds.length;
    try {
      await persist();
      setMessage({ tone: "success", text: `Saved ${count} item${count > 1 ? "s" : ""}.` });
      return true;
    } catch (err) {
      setMessage({ tone: "error", text: err.message || "Unable to save." });
      return false;
    }
  }

  // Autosave shortly after the last keystroke, so nothing depends on pressing Save.
  useEffect(() => {
    if (!dirtyIds.length) return undefined;
    const timer = setTimeout(() => {
      persist().then(
        () => setMessage((current) => (current?.auto ? null : current)),
        () =>
          setMessage({
            tone: "error",
            auto: true,
            text: "Could not save automatically. Check your connection, then press Save."
          })
      );
    }, 1200);
    return () => clearTimeout(timer);
  }, [entries, dirtyIds.length, persist]);

  // Save when the tab is hidden or closed, when leaving the appraisal, and before logging out.
  useEffect(() => {
    const flush = () => persist().catch(() => {});
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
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
      setAttachments((prev) => ({
        ...prev,
        [file.itemId]: (prev[file.itemId] || []).filter((f) => f.id !== file.id)
      }));
    } catch (err) {
      setMessage({ tone: "error", text: err.message || "Unable to remove file." });
    }
  }

  const closePreview = useCallback(() => setPreviewFile(null), []);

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

  const isSummary = cat === "summary";

  if (!cat) return <Navigate to={`${basePath}/A`} replace />;
  if (loading) return <PageLoader label="Loading appraisal" />;
  if (loadError) return <p className="form-error">{loadError}</p>;
  if (!form || form.items.length === 0) {
    return (
      <p className="form-error">
        No appraisal form is set up for the designation "{subject.designation || "none"}". Please contact HR.
      </p>
    );
  }
  const category = form.categories.find((c) => c.code === cat);
  if (!category && !isSummary) return <Navigate to={`${basePath}/A`} replace />;

  const field = focusField(viewerRole, isSelf, phases);
  const progress = overallProgress(form, entries, field);
  const index = category ? form.categories.indexOf(category) : form.categories.length;
  const prevCode = index > 0 ? form.categories[index - 1].code : null;
  const nextCode = isSummary ? null : index < form.categories.length - 1 ? form.categories[index + 1].code : "summary";
  const canEdit = fields.length > 0;
  const heading = isSelf ? "Staff Appraisal" : `Appraisal · ${subject.name}`;

  async function saveAndGo(code) {
    if (canEdit && dirtyIds.length && !(await save())) return;
    navigate(`${basePath}/${code}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <>
      {backLink ? (
        <Link className="back-link" to={backLink.to}>
          {backLink.label}
        </Link>
      ) : null}
      <PdfPreview file={previewFile} onClose={closePreview} onDownload={handleDownload} />
      <h1 className="page-title">{heading}</h1>
      <p className="workspace-meta">
        {subject.name} · {subject.id} · {subject.designation} · {subject.department} · AY{" "}
        {subject.academicYear}
      </p>

      <PhaseStrip phases={phases} />
      <CategoryTimeline categories={form.categories} basePath={basePath} entries={entries} field={field} active={cat} />
      <p className="progress-note">
        {progress.filled} of {progress.total} items completed in{" "}
        {field === "goalSetting"
          ? "Goal Setting"
          : field === "goalAchievement"
            ? "Goal Achievement"
            : field === "hodScore"
              ? "HOD Score"
              : "Principal Score"}
      </p>

      <motion.div
        key={cat}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        {isSummary ? (
          <SummaryView subject={subject} entries={entries} form={form} />
        ) : (
          <>
            <section className="panel category" data-category={category.code}>
              <div className="category-head">
                <h2 className="category-name">
                  {category.name}
                </h2>
              </div>

              <ItemTable
                category={category}
                entries={entries}
                access={access}
                invalid={invalid}
                attachments={attachments}
                uploadingItem={uploadingItem}
                onChange={handleChange}
                onUpload={handleUpload}
                onRemove={handleRemove}
                onDownload={handleDownload}
                onPreview={setPreviewFile}
              />
            </section>

            <BreakthroughPanel
              category={category}
              value={breakthroughs[category.code] || { notes: "", score: "" }}
              canEdit={isSelf && (viewerRole === "staff" || viewerRole === "hod")}
              canUpload={Boolean(access.achievement?.editable)}
              files={attachments[`breakthrough-${category.code}`] || []}
              uploading={uploadingItem === `breakthrough-${category.code}`}
              onChange={(patch) => {
                const next = { ...(breakthroughs[category.code] || { notes: "", score: "" }), ...patch };
                setBreakthroughs((prev) => ({ ...prev, [category.code]: next }));
                window.clearTimeout(btTimerRef.current);
                btTimerRef.current = window.setTimeout(() => {
                  Api.saveBreakthrough(subject.userId, category.code, next).catch((err) =>
                    setMessage({ tone: "error", text: err.message || "Unable to save breakthrough." })
                  );
                }, 500);
              }}
              onUpload={(list) => handleUpload(`breakthrough-${category.code}`, list)}
              onRemove={handleRemove}
              onDownload={handleDownload}
              onPreview={setPreviewFile}
            />
          </>
        )}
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
          {prevCode ? (
            <button type="button" className="btn btn-outline" onClick={() => saveAndGo(prevCode)} disabled={saving}>
              Back
            </button>
          ) : null}
          {canEdit && !isSummary ? (
            <button type="button" className="btn btn-outline" onClick={save} disabled={saving || !dirtyIds.length}>
              {saving ? "Saving…" : "Save"}
            </button>
          ) : null}
          {nextCode ? (
            <button type="button" className="btn btn-primary" onClick={() => saveAndGo(nextCode)} disabled={saving}>
              {nextCode === "summary" ? "Summary" : canEdit ? "Save & Next" : "Next"}
            </button>
          ) : (
            <Link className="btn btn-primary" to={backLink?.to || "/home"}>
              {backLink ? backLink.label : "Back to Home"}
            </Link>
          )}
        </div>
      </div>
    </>
  );
}
