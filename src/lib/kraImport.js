// Turns the HR guidelines workbook (one sheet per designation) into appraisal-form rows, with checks.
import { normalizeYear } from "./config";
import { readWorkbook } from "./xlsx";

const norm = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const key = (value) => norm(value).toLowerCase();

// Names HR may use in a sheet title, mapped to the designation staff records carry.
const ALIASES = {
  "assistant professor": "Assistant Professor",
  "asst professor": "Assistant Professor",
  "associate professor": "Associate Professor",
  "assoc professor": "Associate Professor",
  professor: "Professor",
  "head of department": "Head of the Department",
  "head of the department": "Head of the Department",
  hod: "Head of the Department",
  dean: "Dean"
};

const HEAD_ALIASES = {
  "deemed univ.": "Deemed University",
  "deemed univ": "Deemed University",
  "deemed uni": "Deemed University",
  institutional: "Institutional Responsibilities"
};

const AREA_KEYS = ["T", "R", "A"];

function findHeader(rows) {
  for (const { row, cells } of rows.slice(0, 25)) {
    const names = Array.from(cells, (c) => key(c));
    const col = (...options) => names.findIndex((n) => options.includes(n));
    const kra = col("kra");
    const score = col("score");
    const area = col("area");
    const head = col("head");
    if (kra >= 0 && score >= 0 && area >= 0 && head >= 0) {
      return {
        row,
        sno: col("s.no", "s.no.", "sno", "s no", "sl.no", "sl no"),
        head,
        kra,
        target: col("annual target", "target"),
        area,
        score
      };
    }
  }
  return null;
}

function designationFor(sheet, headerRow) {
  for (const { row, cells } of sheet.rows) {
    if (row >= headerRow) break;
    const title = Array.from(cells).find((c) => typeof c === "string" && /kra assessment form/i.test(c));
    if (title) {
      const name = norm(title.split(":").slice(1).join(":") || "");
      if (name) return ALIASES[key(name)] || name;
    }
  }
  return ALIASES[key(sheet.name)] || norm(sheet.name);
}

/** An academic year written anywhere in the workbook's text (a title, a header), e.g. "AY 2027-28". */
function detectYear(sheets) {
  for (const sheet of sheets) {
    for (const { cells } of sheet.rows.slice(0, 12)) {
      for (const cell of cells) {
        if (typeof cell !== "string") continue;
        const found = normalizeYear(cell);
        if (found) return found;
      }
    }
  }
  return null;
}

/** Reads the workbook and returns { forms, errors, warnings, year }. Nothing is saved here. */
export async function parseWorkbook(arrayBuffer) {
  const sheets = await readWorkbook(arrayBuffer);
  const forms = [];
  const errors = [];
  const warnings = [];

  for (const sheet of sheets) {
    const header = findHeader(sheet.rows);
    if (!header) {
      if (!/summary/i.test(sheet.name)) {
        warnings.push(`Sheet "${sheet.name}" was skipped: no table with Head, KRA, Area and Score columns.`);
      }
      continue;
    }
    const designation = designationFor(sheet, header.row);
    const where = (row) => `${sheet.name}, row ${row}`;
    const items = [];
    const heads = [];
    const seen = new Set();

    for (const { row, cells } of sheet.rows) {
      if (row <= header.row) continue;
      const snoRaw = header.sno >= 0 ? cells[header.sno] : items.length + 1;
      const sno = Number(snoRaw);
      if (snoRaw === undefined || snoRaw === "" || !Number.isFinite(sno)) {
        if (items.length) break; // the table ended (Total row or blank)
        continue;
      }
      const head = HEAD_ALIASES[key(cells[header.head])] || norm(cells[header.head]);
      const kra = norm(cells[header.kra]);
      const target = header.target >= 0 ? norm(cells[header.target]) : "";
      const area = norm(cells[header.area]).toUpperCase();
      const scoreRaw = cells[header.score];
      const max = Number(scoreRaw);

      let bad = false;
      const fail = (text) => {
        errors.push(`${where(row)}: ${text}`);
        bad = true;
      };
      if (!head) fail("Head is empty.");
      if (!kra) fail("KRA is empty.");
      if (!AREA_KEYS.includes(area)) fail(`Area must be T, R or A (found "${norm(cells[header.area])}").`);
      if (scoreRaw === undefined || !Number.isInteger(max) || max < 1) {
        fail(`Score must be a whole number of 1 or more (found "${norm(scoreRaw)}").`);
      }
      if (kra && seen.has(key(kra))) fail(`"${kra}" appears twice on this sheet.`);
      if (bad) continue;
      seen.add(key(kra));
      if (!heads.includes(head)) heads.push(head);
      items.push({ sno, head, headOrder: heads.indexOf(head) + 1, kra, target, area, max });
    }

    if (!items.length) {
      errors.push(`Sheet "${sheet.name}" has a KRA table but no valid lines under it.`);
      continue;
    }
    const total = items.reduce((sum, item) => sum + item.max, 0);
    if (total !== 100) warnings.push(`${designation}: the scores add up to ${total}, not 100.`);
    forms.push({ sheet: sheet.name, designation, items, total });
  }

  const names = new Map();
  for (const form of forms) {
    if (names.has(key(form.designation))) {
      errors.push(`Two sheets are for "${form.designation}" ("${names.get(key(form.designation))}" and "${form.sheet}").`);
    }
    names.set(key(form.designation), form.sheet);
  }
  if (!forms.length && !errors.length) errors.push("No appraisal forms were found in this workbook.");
  return { forms, errors, warnings, year: detectYear(sheets) };
}

const slug = (text) =>
  key(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "line";

/**
 * Rows ready to save. A line keeps the identifier it already has (matched on its KRA text) so saved
 * scores stay attached; new lines get an identifier made from their text.
 */
export function buildRows(forms, existingLimits) {
  const ids = new Map();
  for (const row of existingLimits) if (!ids.has(key(row.kra))) ids.set(key(row.kra), row.item_id);
  const used = new Set(ids.values());
  const idFor = (kra) => {
    if (ids.has(key(kra))) return ids.get(key(kra));
    let id = slug(kra);
    for (let n = 2; used.has(id); n += 1) id = `${slug(kra).slice(0, 44)}-${n}`;
    used.add(id);
    ids.set(key(kra), id);
    return id;
  };
  const rows = [];
  forms.forEach((form, order) => {
    for (const item of form.items) {
      rows.push({
        designation: form.designation,
        designation_order: order + 1,
        item_id: idFor(item.kra),
        sno: item.sno,
        head: item.head,
        head_order: item.headOrder,
        kra: item.kra,
        target: item.target,
        area: item.area,
        max_score: item.max
      });
    }
  });
  return rows;
}

/** What the new forms would do to scores people have already saved, and to people without a form. */
export function importImpact({ profiles, entries }, rows) {
  const limit = new Map(rows.map((r) => [`${r.designation}|${r.item_id}`, r.max_score]));
  const designations = new Set(rows.map((r) => r.designation));
  const designationOf = new Map(profiles.map((p) => [p.id, p.designation]));

  let orphaned = 0;
  let overLimit = 0;
  for (const e of entries) {
    const scores = [e.goal_setting, e.achievement_score, e.hod_score, e.principal_score];
    const hasData = scores.some((v) => v != null) || (e.achievement_text || "").trim() !== "";
    if (!hasData) continue;
    const max = limit.get(`${designationOf.get(e.user_id)}|${e.item_id}`);
    if (max === undefined) {
      orphaned += 1;
      continue;
    }
    const goal = e.goal_setting;
    const goalBad = goal != null && (!Number.isInteger(Number(goal)) || Number(goal) < 1 || Number(goal) > max);
    const otherBad = [e.achievement_score, e.hod_score, e.principal_score].some((v) => v != null && Number(v) > max);
    if (goalBad || otherBad) overLimit += 1;
  }
  const withoutForm = profiles
    .filter((p) => (p.role === "staff" || p.role === "hod") && !designations.has(p.designation))
    .map((p) => `${p.name} (${p.designation || "no designation"})`);
  return { orphaned, overLimit, withoutForm };
}
