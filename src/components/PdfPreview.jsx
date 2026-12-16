import { useEffect, useState } from "react";
import { Api } from "../lib/api";

/**
 * On-screen preview of one attached PDF. The file is fetched with the viewer's own permissions
 * and shown from a temporary in-browser URL, so nothing has to be downloaded first.
 */
export default function PdfPreview({ file, onClose, onDownload }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!file) return undefined;
    let active = true;
    let made = "";
    setUrl("");
    setError("");
    Api.getAttachmentPreviewUrl(file).then(
      (next) => {
        made = next;
        if (active) setUrl(next);
        else URL.revokeObjectURL(next);
      },
      (err) => active && setError(err.message || "Unable to open file.")
    );
    return () => {
      active = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [file]);

  useEffect(() => {
    if (!file) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [file, onClose]);

  if (!file) return null;

  return (
    <div className="preview-layer">
      <button type="button" className="modal-backdrop" aria-label="Close preview" onClick={onClose} />
      <div className="preview-dialog" role="dialog" aria-modal="true" aria-label={`Preview of ${file.name}`}>
        <div className="preview-head">
          <h2 className="preview-title">{file.name}</h2>
          <div className="preview-actions">
            {url ? (
              <a className="btn btn-outline" href={url} target="_blank" rel="noreferrer">
                Open in new tab
              </a>
            ) : null}
            <button type="button" className="btn btn-outline" onClick={() => onDownload(file)}>
              Download
            </button>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        <div className="preview-body">
          {error ? (
            <p className="form-error">{error}</p>
          ) : url ? (
            <iframe className="preview-frame" src={url} title={`Preview of ${file.name}`} />
          ) : (
            <p className="muted-copy">Loading preview…</p>
          )}
        </div>
      </div>
    </div>
  );
}
