// The appraisal form for one designation, built from the kra_limits rows (the guidelines workbook).
// Heads (NAAC, NBA, ...) are the screens; every line carries its target, its T/R/A tag and the
// maximum score that limits every entry on it.

const CODES = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function buildForm(designation, rows) {
  const mine = (rows || [])
    .filter((row) => row.designation === designation)
    .sort((a, b) => a.head_order - b.head_order || a.sno - b.sno);

  const categories = [];
  const byHead = new Map();
  for (const row of mine) {
    if (!byHead.has(row.head)) {
      const category = { code: CODES[categories.length], name: row.head, items: [] };
      byHead.set(row.head, category);
      categories.push(category);
    }
    byHead.get(row.head).items.push({
      id: row.item_id,
      description: row.kra,
      target: row.target,
      area: row.area,
      max: Number(row.max_score)
    });
  }
  const items = categories.flatMap((category) => category.items);
  return {
    designation,
    categories,
    items,
    itemIds: items.map((item) => item.id),
    itemById: new Map(items.map((item) => [item.id, item])),
    total: items.reduce((sum, item) => sum + item.max, 0)
  };
}

export const CUSTOM_MIN_ROWS = 3;

export const customRowId = (n) => `row-${String(n).padStart(3, "0")}`;
export const isCustomRow = (id) => /^row-\d{3}$/.test(id || "");

/** True once anything has been entered on a self-defined contribution row. */
export function customRowFilled(row) {
  return (
    String(row.contribution || "").trim() !== "" ||
    row.goal_setting != null ||
    row.achievement_score != null ||
    String(row.achievement_text || "").trim() !== "" ||
    row.hod_score != null ||
    row.principal_score != null
  );
}

/** Form for non-teaching and non-academic faculty, built from the rows they entered. */
export function buildCustomForm(rows = []) {
  const items = rows
    .filter((row) => isCustomRow(row.item_id) && customRowFilled(row))
    .sort((a, b) => a.item_id.localeCompare(b.item_id))
    .map((row) => ({
      id: row.item_id,
      description: row.contribution || "",
      target: "",
      area: "",
      max: Number(row.goal_setting) || 0
    }));
  return {
    designation: "",
    custom: true,
    categories: items.length ? [{ code: "A", name: "Key Research Areas", items }] : [],
    items,
    itemIds: items.map((item) => item.id),
    itemById: new Map(items.map((item) => [item.id, item])),
    total: items.reduce((sum, item) => sum + item.max, 0)
  };
}

export function emptyEntry() {
  return { goalSetting: "", midCourseText: "", goalAchievement: "", achievementText: "", hodScore: "", principalScore: "" };
}

export function emptyEntries(form) {
  const entries = {};
  for (const id of form ? form.itemIds : []) entries[id] = emptyEntry();
  return entries;
}
