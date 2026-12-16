import { CATEGORIES } from "./config";

export function hasValue(entry, field) {
  if (!entry) return false;
  if (field === "goalAchievement") {
    return entry.goalAchievement !== "" || String(entry.achievementText || "").trim() !== "";
  }
  return entry[field] !== "";
}

/** The column that matters most for this viewer right now (drives timeline ticks and dashboards). */
export function focusField(viewerRole, isSelf, phases) {
  if (viewerRole === "hod" && !isSelf) return "hodScore";
  if (viewerRole === "principal") return "principalScore";
  const s = phases.achievement.state;
  return s === "open" || s === "closed" ? "goalAchievement" : "goalSetting";
}

export function categoryStatus(category, entries, field) {
  const filled = category.items.filter((item) => hasValue(entries[item.id], field)).length;
  const total = category.items.length;
  return { filled, total, state: filled === 0 ? "empty" : filled === total ? "done" : "partial" };
}

export function overallProgress(entries, field) {
  let filled = 0;
  let total = 0;
  for (const category of CATEGORIES) {
    for (const item of category.items) {
      total += 1;
      if (hasValue(entries[item.id], field)) filled += 1;
    }
  }
  return { filled, total, percent: total ? Math.round((filled / total) * 100) : 0 };
}
