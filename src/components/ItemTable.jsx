import { useMemo, useRef, useState } from "react";
import { FILE_LIMITS } from "../lib/api";
import { Calc } from "../lib/calc";

const COLUMN_ORDER = ["goalSetting", "goalAchievement", "hodScore", "principalScore"];

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function Details({
  item,
  entry,
  hideMidCourse = false,
  canEditMidCourse,
  canEdit,
  attachments,
  uploading,
  onChange,
  onUpload,
  onRemove,
  onDownload,
  onPreview
}) {
  const fileInput = useRef(null);
  const midCourse = entry.midCourseText || "";
  const text = entry.achievementText;
  // Locked and empty: show the controls greyed out so the layout is visible before the window opens.
  const canPreview = !canEdit && attachments.length === 0;
  return (
    <div className="it-detail" id={`details-${item.id}`}>
      <div className="it-detail-text">
        {hideMidCourse ? null : (
        <>
        <div className="achievement-head">
          <h4 id={`mid-${item.id}`}>Mid-Course Review</h4>
        </div>
        {canEditMidCourse ? (
          <>
            <textarea
              aria-labelledby={`mid-${item.id}`}
              rows={2}
              maxLength={300}
              placeholder="Short mid-course note"
              value={midCourse}
              onChange={(event) => onChange("midCourseText", event.target.value)}
            />
            <p className="char-count">{midCourse.length} / 300</p>
          </>
        ) : midCourse.trim() ? (
          <p className="achievement-text">{midCourse}</p>
        ) : (
          <textarea
            aria-labelledby={`mid-${item.id}`}
            rows={2}
            disabled
            value=""
            readOnly
          />
        )}
        </>
        )}

        <div className="achievement-head" style={{ marginTop: hideMidCourse ? 0 : 14 }}>
          <h4 id={`ach-${item.id}`}>Achievements &amp; work completed</h4>
        </div>
        {canEdit ? (
          <>
            <textarea
              aria-labelledby={`ach-${item.id}`}
              rows={3}
              maxLength={5000}
              value={text}
              onChange={(event) => onChange("achievementText", event.target.value)}
            />
            <p className="char-count">{text.length} / 5000</p>
          </>
        ) : text.trim() ? (
          <p className="achievement-text">{text}</p>
        ) : (
          <textarea
            aria-labelledby={`ach-${item.id}`}
            rows={3}
            disabled
            value=""
            readOnly
          />
        )}
      </div>

      <div className="it-detail-files">
        <p className="attachments-title">Supporting documents</p>
        {attachments.length ? (
          <ul className="attachment-list">
            {attachments.map((file) => (
              <li key={file.id}>
                <button
                  type="button"
                  className="attachment-name"
                  title="Preview"
                  onClick={() => onPreview(file)}
                >
                  {file.name}
                </button>
                <span className="attachment-size">{formatSize(file.size)}</span>
                <button
                  type="button"
                  className="attachment-action"
                  aria-label={`Preview ${file.name}`}
                  onClick={() => onPreview(file)}
                >
                  Preview
                </button>
                <button
                  type="button"
                  className="attachment-action"
                  aria-label={`Download ${file.name}`}
                  onClick={() => onDownload(file)}
                >
                  Download
                </button>
                {canEdit ? (
                  <button
                    type="button"
                    className="attachment-remove"
                    aria-label={`Remove ${file.name}`}
                    onClick={() => onRemove(file)}
                  >
                    Remove
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="attachment-empty">No files attached.</p>
        )}
        {canEdit || canPreview ? (
          <div className="attachment-upload">
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              accept={FILE_LIMITS.accept}
              onChange={(event) => {
                const files = [...event.target.files];
                event.target.value = "";
                if (files.length) onUpload(files);
              }}
            />
            <button
              type="button"
              className="btn btn-outline"
              disabled={!canEdit || uploading || attachments.length >= FILE_LIMITS.maxPerItem}
              onClick={() => fileInput.current?.click()}
            >
              {uploading ? "Uploading…" : "Attach files"}
            </button>
            <span className="attachment-hint">
              PDF only · 25 KB each
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function DetailsToggle({ open, onToggle }) {
  return (
    <button type="button" className="details-toggle" aria-expanded={open} onClick={onToggle}>
      {open ? "Hide all details" : "Show all details"}
    </button>
  );
}

/**
 * Compact entry table for one category: the four scores sit side by side on one row per item
 * (Tab / Enter moves down a column, spreadsheet style); text and files live in a collapsible
 * "Details" row so they stay out of the way.
 */
export default function ItemTable({
  category,
  entries,
  access,
  invalid,
  attachments,
  uploadingItem,
  onChange,
  onUpload,
  onRemove,
  onDownload,
  onPreview
}) {
  const tableRef = useRef(null);
  const [expanded, setExpanded] = useState(() => new Set());

  const columns = useMemo(
    () => [
      { key: "goalSetting", label: "Goal Setting", short: "Setting", access: access.goalSetting },
      { key: "goalAchievement", label: "Goal Achievement", short: "Achieved", access: access.achievement },
      { key: "hodScore", label: "HOD Score", short: "HOD", access: access.hodScore },
      { key: "principalScore", label: "Principal Score", short: "Principal", access: access.principalScore }
    ],
    [access]
  );
  const totals = Calc.categoryTotals(category, entries);
  const canEditMidCourse = Boolean(access.midCourse?.editable);
  const canEditDetails = access.achievement.editable;
  const canEditAnyDetail = canEditMidCourse || canEditDetails;

  const hasDetails = (item) =>
    (entries[item.id].midCourseText || "").trim() !== "" ||
    entries[item.id].achievementText.trim() !== "" ||
    (attachments[item.id] || []).length > 0;
  const expandable = category.items;
  const allOpen = expandable.length > 0 && expandable.every((item) => expanded.has(item.id));

  function toggle(id) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setExpanded(allOpen ? new Set() : new Set(expandable.map((item) => item.id)));
  }

  function handleKeyDown(event, field) {
    if (["-", "+", "e", "E"].includes(event.key) || (field === "goalSetting" && event.key === ".")) {
      event.preventDefault();
      return;
    }
    const isTab = event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey;
    if (!isTab && event.key !== "Enter") return;
    const inputs = [...tableRef.current.querySelectorAll("input[data-item]:not(:disabled)")];
    inputs.sort(
      (a, b) =>
        COLUMN_ORDER.indexOf(a.dataset.column) - COLUMN_ORDER.indexOf(b.dataset.column) ||
        Number(a.dataset.row) - Number(b.dataset.row)
    );
    const next = inputs[inputs.indexOf(event.target) + (event.shiftKey ? -1 : 1)];
    if (!next) return; // end of the table: let Tab leave normally
    event.preventDefault();
    next.focus();
  }

  return (
    <div className="item-table" ref={tableRef} role="table" aria-label={`${category.name} items`}>
      {expandable.length > 0 ? (
        <div className="it-toolbar">
          <DetailsToggle open={allOpen} onToggle={toggleAll} />
        </div>
      ) : null}

      <div className="it-head" role="row">
        <span role="columnheader">Key Research Area</span>
        {columns.map((column) => (
          <span key={column.key} role="columnheader" className={column.access.editable ? "is-open" : "is-locked"}>
            <strong>{column.label}</strong>
          </span>
        ))}
        <span role="columnheader">
          <DetailsToggle open={allOpen} onToggle={toggleAll} />
        </span>
      </div>

      {category.items.map((item, row) => {
        const entry = entries[item.id];
        const files = attachments[item.id] || [];
        const open = expanded.has(item.id);
        const hasText = entry.achievementText.trim() !== "";
        const canOpen = true;
        return (
          <div className="it-item" key={item.id}>
            <div className="it-row" role="row">
              <div className="it-desc" role="cell">
                <span className="item-no">{row + 1}</span>
                <span className="it-desc-text">
                  <span>{item.description}</span>
                  <small className="it-target">
                    Target: {item.target} · Maximum {item.max}
                  </small>
                </span>
              </div>

              {columns.map((column) => {
                const isFixedGoal = column.key === "goalSetting";
                const editable = !isFixedGoal && column.access.editable;
                return (
                  <label className={`it-cell${editable ? "" : " is-locked"}`} key={column.key} role="cell">
                    <span className="it-label">
                      {column.short}
                      {isFixedGoal ? " (fixed)" : editable ? "" : " (locked)"}
                    </span>
                    <input
                      type="number"
                      min={isFixedGoal ? item.max : 0}
                      max={item.max}
                      step={isFixedGoal ? 1 : "any"}
                      inputMode={isFixedGoal ? "numeric" : "decimal"}
                      data-item={item.id}
                      data-column={column.key}
                      data-row={row}
                      disabled={!editable}
                      readOnly={isFixedGoal}
                      value={isFixedGoal ? item.max : entry[column.key]}
                      placeholder={editable ? `0–${item.max}` : "—"}
                      title={isFixedGoal ? undefined : invalid[item.id]?.[column.key] || undefined}
                      aria-label={`Item ${row + 1} ${column.label}`}
                      className={!isFixedGoal && invalid[item.id]?.[column.key] ? "is-invalid" : undefined}
                      onChange={isFixedGoal ? undefined : (event) => onChange(item.id, column.key, event.target.value)}
                      onFocus={(event) => event.target.select()}
                      onKeyDown={(event) => handleKeyDown(event, column.key)}
                    />
                  </label>
                );
              })}

              <div className="it-details-cell" role="cell">
                <button
                  type="button"
                  className={`details-btn${hasDetails(item) ? " has-content" : ""}`}
                  disabled={!canOpen}
                  aria-expanded={open}
                  aria-controls={`details-${item.id}`}
                  onClick={() => toggle(item.id)}
                >
                  <span>
                    {open
                      ? "Hide"
                      : canEditAnyDetail
                        ? hasDetails(item)
                          ? "Edit"
                          : "Add"
                        : hasDetails(item)
                          ? "View"
                          : "Details"}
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
                item={item}
                entry={entry}
                canEditMidCourse={canEditMidCourse}
                canEdit={canEditDetails}
                attachments={files}
                uploading={uploadingItem === item.id}
                onChange={(field, value) => onChange(item.id, field, value)}
                onUpload={(list) => onUpload(item.id, list)}
                onRemove={onRemove}
                onDownload={onDownload}
                onPreview={onPreview}
              />
            ) : null}
          </div>
        );
      })}

      <div className="it-foot" role="row">
        <span className="it-foot-label" role="cell">
          Total <small>(maximum {Calc.maxOf(category.items)})</small>
        </span>
        {columns.map((column) => (
          <output key={column.key} role="cell" aria-label={`${column.label} total`}>
            <span className="it-foot-short">{column.short}</span>
            {Calc.format(column.key === "goalSetting" ? Calc.maxOf(category.items) : totals[column.key])}
          </output>
        ))}
        <span className="it-foot-spacer" />
      </div>
    </div>
  );
}
