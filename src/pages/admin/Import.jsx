import { useEffect, useMemo, useRef, useState } from "react";
import Modal from "../../components/Modal";
import { Api } from "../../lib/api";
import { AREAS, CONFIG, nextYear, normalizeYear } from "../../lib/config";
import { buildRows, importImpact, parseWorkbook } from "../../lib/kraImport";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

function stats(items) {
  const out = { lines: items.length, total: 0, T: 0, R: 0, A: 0 };
  for (const item of items) {
    out.total += item.max;
    out[item.area] += item.max;
  }
  return out;
}

function SummaryTable({ forms }) {
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th scope="col">Designation</th>
            <th scope="col">Lines</th>
            {AREAS.map((area) => (
              <th scope="col" key={area.key}>
                {area.label}
              </th>
            ))}
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {forms.map((form) => {
            const s = stats(form.items);
            return (
              <tr key={form.designation}>
                <th scope="row">{form.designation}</th>
                <td>{s.lines}</td>
                {AREAS.map((area) => (
                  <td key={area.key}>{s[area.key]}</td>
                ))}
                <td>
                  <strong>{s.total}</strong>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}


/** HR: upload the guidelines workbook for the year, check it, and replace the appraisal forms. */
export default function Import({ data, onImported }) {
  const input = useRef(null);
  const [result, setResult] = useState(null); // { file, fileName, forms, errors, warnings, rows }
  const [yearText, setYearText] = useState("");
  const [reading, setReading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [history, setHistory] = useState([]);

  const loadHistory = () =>
    Api.listKraImports().then(setHistory, () => setHistory([]));
  useEffect(() => {
    loadHistory();
  }, []);

  const current = useMemo(() => {
    const byDesignation = new Map();
    for (const row of data.limits) {
      if (!byDesignation.has(row.designation)) byDesignation.set(row.designation, []);
      byDesignation.get(row.designation).push({ area: row.area, max: row.max_score });
    }
    return [...byDesignation].map(([designation, items]) => ({ designation, items }));
  }, [data.limits]);


  async function choose(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setDone("");
    setResult(null);
    if (!/\.xlsx$/i.test(file.name)) {
      setError("Choose an Excel workbook saved as .xlsx.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("The file is larger than 5 MB.");
      return;
    }
    setReading(true);
    try {
      const parsed = await parseWorkbook(await file.arrayBuffer());
      const rows = parsed.errors.length ? [] : buildRows(parsed.forms, data.limits);
      setYearText(parsed.year || CONFIG.academicYear);
      setResult({ file, fileName: file.name, ...parsed, rows });
    } catch (err) {
      setError(err.message || "Unable to read this file.");
    } finally {
      setReading(false);
    }
  }

  const year = normalizeYear(yearText);
  const startsNewYear = Boolean(year) && year !== CONFIG.academicYear;
  // A year that was imported before: going back to it keeps the scores people saved in it.
  const returning = startsNewYear && history.some((row) => row.academic_year === year);
  // Saved scores only matter when this replaces the year that is running now.
  const impact = useMemo(() => {
    if (!result?.rows.length) return null;
    return importImpact(startsNewYear ? { ...data, entries: [] } : data, result.rows);
  }, [result, data, startsNewYear]);

  async function runImport() {
    setImporting(true);
    setError("");
    try {
      await Api.importKraForms(result.file, year, result.rows);
      await onImported();
      setDone(
        startsNewYear
          ? `Imported ${result.fileName}. Academic year ${year} is now active${returning ? "" : ", with the new forms. Check its dates on the Timelines tab"}.`
          : `Imported ${result.fileName}. The new appraisal forms are in use now.`
      );
      setResult(null);
      setConfirming(false);
      loadHistory();
    } catch (err) {
      setError(err.message || "Unable to import.");
      setConfirming(false);
    } finally {
      setImporting(false);
    }
  }

  const canImport = result && !result.errors.length && result.forms.length > 0 && Boolean(year);

  return (
    <>
      <section className="panel" aria-label="Current appraisal forms">
        <h2 className="section-title">Appraisal forms for AY {CONFIG.academicYear}</h2>
        {current.length ? (
          <SummaryTable forms={current} />
        ) : (
          <p className="null-copy">No appraisal forms have been imported for this year yet.</p>
        )}
      </section>

      <section className="panel" aria-label="Upload workbook">
        <h2 className="section-title">Import workbook</h2>
        <div className="import-actions">
          <input ref={input} type="file" accept=".xlsx" hidden onChange={choose} />
          <button type="button" className="btn btn-primary" onClick={() => input.current?.click()} disabled={reading}>
            {reading ? "Reading…" : "Choose Excel workbook"}
          </button>
        </div>

        {error ? <p className="form-error import-message">{error}</p> : null}
        {done ? <p className="import-done import-message">{done}</p> : null}

        {result ? (
          <div className="import-result">
            <h3 className="chart-title">{result.fileName}</h3>

            <div className="import-year">
              <label htmlFor="import-year-input">Academic year</label>
              <input
                id="import-year-input"
                type="text"
                value={yearText}
                onChange={(event) => setYearText(event.target.value)}
                placeholder="2027–28"
                inputMode="numeric"
                maxLength={9}
                aria-invalid={!year}
              />
              <button type="button" className="text-link" onClick={() => setYearText(CONFIG.academicYear)}>
                Current ({CONFIG.academicYear})
              </button>
              <button type="button" className="text-link" onClick={() => setYearText(nextYear(CONFIG.academicYear))}>
                Next ({nextYear(CONFIG.academicYear)})
              </button>
            </div>
            {!year ? (
              <p className="form-error">Enter the year like 2027–28.</p>
            ) : startsNewYear ? (
              <p className="admin-sub import-sub">{returning ? `Switches back to ${year}.` : `Starts academic year ${year}.`}</p>
            ) : null}

            {result.errors.length ? (
              <div className="import-box import-box-error" role="alert">
                <p>
                  <strong>This workbook cannot be imported. Fix these and upload it again.</strong>
                </p>
                <ul>
                  {result.errors.slice(0, 30).map((text, i) => (
                    <li key={i}>{text}</li>
                  ))}
                </ul>
                {result.errors.length > 30 ? <p>and {result.errors.length - 30} more.</p> : null}
              </div>
            ) : null}

            {result.warnings.length ? (
              <div className="import-box import-box-warn">
                <p>
                  <strong>Please check</strong>
                </p>
                <ul>
                  {result.warnings.map((text, i) => (
                    <li key={i}>{text}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {result.forms.length ? (
              <>
                <p className="admin-sub import-sub">
                  {result.forms.length} designation{result.forms.length === 1 ? "" : "s"} found
                </p>
                <SummaryTable forms={result.forms} />
                <div className="import-previews">
                  {result.forms.map((form) => (
                    <details key={form.designation} className="import-preview">
                      <summary>
                        {form.designation} <span>{form.items.length} lines</span>
                      </summary>
                      <div className="admin-table-wrap">
                        <table className="admin-table import-lines">
                          <thead>
                            <tr>
                              <th scope="col">Head</th>
                              <th scope="col">KRA</th>
                              <th scope="col">Annual target</th>
                              <th scope="col">Area</th>
                              <th scope="col">Score</th>
                            </tr>
                          </thead>
                          <tbody>
                            {form.items.map((item) => (
                              <tr key={item.kra}>
                                <td>{item.head}</td>
                                <td>{item.kra}</td>
                                <td>{item.target}</td>
                                <td>{item.area}</td>
                                <td>{item.max}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  ))}
                </div>
              </>
            ) : null}

            {impact && (impact.orphaned || impact.overLimit || impact.withoutForm.length) ? (
              <div className="import-box import-box-warn">
                <p>
                  <strong>Effect on saved data</strong>
                </p>
                <ul>
                  {impact.orphaned ? (
                    <li>
                      {impact.orphaned} saved line{impact.orphaned === 1 ? " is" : "s are"} not on the new forms. They
                      stay on record but no longer count.
                    </li>
                  ) : null}
                  {impact.overLimit ? (
                    <li>
                      {impact.overLimit} saved line{impact.overLimit === 1 ? " is" : "s are"} above the new maximum or
                      outside the allowed range. They stay as entered, and the person has to correct them.
                    </li>
                  ) : null}
                  {impact.withoutForm.length ? (
                    <li>
                      No form for: {impact.withoutForm.join(", ")}. Change their designation in Staff, or add a sheet
                      for it.
                    </li>
                  ) : null}
                </ul>
              </div>
            ) : null}

            <div className="import-actions">
              <button type="button" className="btn btn-outline" onClick={() => setResult(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" disabled={!canImport} onClick={() => setConfirming(true)}>
                Import and replace forms
              </button>
            </div>
          </div>
        ) : null}
      </section>


      <Modal
        open={confirming}
        title={startsNewYear ? `Start academic year ${year}?` : "Replace the appraisal forms?"}
        onClose={() => !importing && setConfirming(false)}
        actions={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setConfirming(false)} disabled={importing}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={runImport} disabled={importing}>
              {importing ? "Importing…" : "Import"}
            </button>
          </>
        }
      >
        <p className="muted-copy">
          {startsNewYear
            ? `Academic year ${year} becomes the active year, using the forms in ${result?.fileName}. Everyone sees it straight away${returning ? ", with the scores already saved in it" : ", with nothing filled in yet"}. ${CONFIG.academicYear} stays on record.`
            : `The forms for AY ${year} will be replaced with the contents of ${result?.fileName}. Everyone sees the new lines and maximum scores straight away.`}
        </p>
      </Modal>
    </>
  );
}
