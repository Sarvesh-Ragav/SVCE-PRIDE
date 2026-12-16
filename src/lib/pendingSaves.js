/**
 * Lets code outside the appraisal screen (e.g. Logout) save any edits that are still pending.
 * The appraisal workspace registers a flusher while it is mounted.
 */
let flusher = null;

export function registerFlusher(fn) {
  flusher = fn;
  return () => {
    if (flusher === fn) flusher = null;
  };
}

/** Resolves true when nothing is left unsaved, false if something could not be saved. */
export async function flushPendingSaves() {
  if (!flusher) return true;
  try {
    return await flusher();
  } catch {
    return false;
  }
}
