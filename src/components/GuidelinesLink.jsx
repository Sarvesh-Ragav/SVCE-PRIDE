import { useState } from "react";
import { Api } from "../lib/api";

/** Downloads the guidelines workbook HR most recently imported. */
export default function GuidelinesLink({ className, children, onClick }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download(event) {
    event.preventDefault();
    onClick?.();
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await Api.downloadGuidelines();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <a className={className} href="#guidelines" onClick={download} aria-busy={busy}>
      {failed ? "Guidelines unavailable, try again" : children}
    </a>
  );
}
