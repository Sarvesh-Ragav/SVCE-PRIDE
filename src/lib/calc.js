import { CATEGORIES, COLUMNS, CONFIG } from "./config";

export const Calc = {
  parseScore(raw) {
    const text = raw == null ? "" : String(raw).trim();
    if (text === "") return 0;
    if (!/^\d*\.?\d+$|^\d+\.$/.test(text)) return null;
    const value = Number(text);
    return Number.isFinite(value) && value >= 0 ? value : null;
  },

  sum(values) {
    let total = 0;
    for (const value of values) total += Calc.parseScore(value) || 0;
    return Math.round(total * 10000) / 10000;
  },

  categoryTotals(category, entries) {
    const totals = {};
    for (const column of COLUMNS) {
      totals[column.key] = Calc.sum(
        category.items.map((item) => (entries[item.id] || {})[column.key])
      );
    }
    return totals;
  },

  finalTotals(entries) {
    const totals = {};
    for (const column of COLUMNS) {
      totals[column.key] = Calc.sum(
        CATEGORIES.map((category) => Calc.categoryTotals(category, entries)[column.key])
      );
    }
    return totals;
  },

  nextField(ids, columnKeys, id, column, step) {
    const row = ids.indexOf(id);
    const col = columnKeys.indexOf(column);
    if (row === -1 || col === -1) return null;
    const position = col * ids.length + row + step;
    if (position < 0 || position >= ids.length * columnKeys.length) return null;
    return {
      id: ids[position % ids.length],
      column: columnKeys[Math.floor(position / ids.length)]
    };
  },

  format(value) {
    return value.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4
    });
  },

  buildSubmission(employee, entries, submittedAt) {
    return {
      academicYear: CONFIG.academicYear,
      submittedAt,
      employee,
      categories: CATEGORIES.map((category) => ({
        code: category.code,
        name: category.name,
        weightage: category.weightage,
        items: category.items.map((item) => {
          const entry = entries[item.id] || {};
          const row = { id: item.id, description: item.description };
          for (const column of COLUMNS) {
            row[column.key] = Calc.parseScore(entry[column.key]) || 0;
          }
          return row;
        }),
        totals: Calc.categoryTotals(category, entries)
      })),
      finalTotals: Calc.finalTotals(entries)
    };
  }
};
