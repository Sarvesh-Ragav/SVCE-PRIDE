import { AREAS, COLUMNS } from "./config";

const LABEL = Object.fromEntries(COLUMNS.map((column) => [column.key, column.label]));

export const Calc = {
  parseScore(raw) {
    const text = raw == null ? "" : String(raw).trim();
    if (text === "") return 0;
    if (!/^\d*\.?\d+$|^\d+\.$/.test(text)) return null;
    const value = Number(text);
    return Number.isFinite(value) && value >= 0 ? value : null;
  },

  /** Lowest value a column accepts: Goal Setting starts at 1, the other scores at 0. */
  minFor(field) {
    return field === "goalSetting" ? 1 : 0;
  },

  /**
   * Checks one typed value against the line's maximum. Returns an error message, or "" when the
   * value is fine. A blank box is allowed (it just means "not entered yet").
   */
  checkScore(field, raw, max) {
    const text = raw == null ? "" : String(raw).trim();
    if (text === "") return "";
    if (field === "goalSetting") {
      const whole = /^\d+$/.test(text) ? Number(text) : NaN;
      if (!(whole >= 1 && whole <= max)) return `${LABEL[field]} must be a whole number from 1 to ${max}.`;
      return "";
    }
    const value = Calc.parseScore(text);
    if (value === null || value > max) return `${LABEL[field]} must be a number from 0 to ${max}.`;
    return "";
  },

  sum(values) {
    let total = 0;
    for (const value of values) total += Calc.parseScore(value) || 0;
    return Math.round(total * 10000) / 10000;
  },

  /** Total per column over any list of items. */
  itemTotals(items, entries) {
    const totals = {};
    for (const column of COLUMNS) {
      totals[column.key] = Calc.sum(items.map((item) => (entries[item.id] || {})[column.key]));
    }
    return totals;
  },

  categoryTotals(category, entries) {
    return Calc.itemTotals(category.items, entries);
  },

  finalTotals(form, entries) {
    return Calc.itemTotals(form.items, entries);
  },

  /** Totals for Teaching, Research and Admin lines. */
  areaTotals(form, entries) {
    const result = {};
    for (const area of AREAS) {
      result[area.key] = Calc.itemTotals(
        form.items.filter((item) => item.area === area.key),
        entries
      );
    }
    return result;
  },

  /** Sum of the maximum scores of some items. */
  maxOf(items) {
    return items.reduce((sum, item) => sum + item.max, 0);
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
  }
};
