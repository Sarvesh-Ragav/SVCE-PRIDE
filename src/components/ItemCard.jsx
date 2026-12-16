import { useRef } from "react";
import { FILE_LIMITS } from "../lib/api";

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function LockNote({ access }) {
  return (
    <span className={`field-note${access.editable ? " is-open" : ""}`}>
      <span aria-hidden="true">{access.editable ? "●" : "🔒"}</span>{" "}
      {access.editable ? access.note : `Locked · ${access.note}`}
    </span>
  );
}

function ScoreField({ label, value, access, invalid, itemId, field, onChange, onKeyDown }) {
  return (
    <label className={`score-field${access.editable ? "" : " is-locked"}`}>
      <span className="score-label">{label}</span>
      <input
        type="number"
        min="0"
        step="any"
        inputMode="decimal"
        data-item={itemId}
        data-column={field}
        disabled={!access.editable}
        value={value}
        placeholder={access.editable ? "0" : "—"}
        aria-label={`${itemId} ${label}`}
        className={invalid ? "is-invalid" : undefined}
        onChange={(event) => onChange(field, event.target.value)}
        onKeyDown={onKeyDown}
      />
      <LockNote access={access} />
    </label>
  );
}

export default function ItemCard({
  item,
  entry,
  access,
  invalid,
  attachments,
  uploading,
  onChange,
  onUpload,
  onRemove,
  onDownload
}) {
  const fileInput = useRef(null);
  const canAttach = access.achievement.editable;
  const text = entry.achievementText;
  const blockKeys = (event) => {
    if (["-", "+", "e", "E"].includes(event.key)) event.preventDefault();
  };

  return (
    <article className="item-card">
      <header className="item-card-head">
        <span className="item-no">{item.id}</span>
        <h3>{item.description}</h3>
      </header>

      <div className="item-scores">
        <ScoreField
          label="Goal Setting"
          field="goalSetting"
          itemId={item.id}
          value={entry.goalSetting}
          access={access.goalSetting}
          invalid={invalid?.goalSetting}
          onChange={onChange}
          onKeyDown={blockKeys}
        />
        <ScoreField
          label="Goal Achievement"
          field="goalAchievement"
          itemId={item.id}
          value={entry.goalAchievement}
          access={access.achievement}
          invalid={invalid?.goalAchievement}
          onChange={onChange}
          onKeyDown={blockKeys}
        />
        <ScoreField
          label="HOD Score"
          field="hodScore"
          itemId={item.id}
          value={entry.hodScore}
          access={access.hodScore}
          invalid={invalid?.hodScore}
          onChange={onChange}
          onKeyDown={blockKeys}
        />
        <ScoreField
          label="Principal Score"
          field="principalScore"
          itemId={item.id}
          value={entry.principalScore}
          access={access.principalScore}
          invalid={invalid?.principalScore}
          onChange={onChange}
          onKeyDown={blockKeys}
        />
      </div>

      <section className={`achievement-block${canAttach ? "" : " is-locked"}`}>
        <div className="achievement-head">
          <h4 id={`ach-${item.id}`}>Achievements &amp; work completed</h4>
          <LockNote access={access.achievement} />
        </div>
        {canAttach ? (
          <>
            <textarea
              aria-labelledby={`ach-${item.id}`}
              rows={4}
              maxLength={5000}
              value={text}
              placeholder="Describe what you have done and completed against this goal, with key outcomes."
              onChange={(event) => onChange("achievementText", event.target.value)}
            />
            <p className="char-count">{text.length} / 5000</p>
          </>
        ) : text.trim() ? (
          <p className="achievement-text">{text}</p>
        ) : (
          <p className="achievement-text is-empty">No achievement details entered yet.</p>
        )}

        <div className="attachments">
          <p className="attachments-title">Supporting documents</p>
          {attachments.length ? (
            <ul className="attachment-list">
              {attachments.map((file) => (
                <li key={file.id}>
                  <button type="button" className="attachment-name" onClick={() => onDownload(file)}>
                    <span aria-hidden="true">📎</span> {file.name}
                  </button>
                  <span className="attachment-size">{formatSize(file.size)}</span>
                  {canAttach ? (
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
          {canAttach ? (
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
                disabled={uploading || attachments.length >= FILE_LIMITS.maxPerItem}
                onClick={() => fileInput.current?.click()}
              >
                {uploading ? "Uploading…" : "Attach files"}
              </button>
              <span className="attachment-hint">
                PDF, image, Word or Excel · up to 10 MB each · max {FILE_LIMITS.maxPerItem} files
              </span>
            </div>
          ) : null}
        </div>
      </section>
    </article>
  );
}
