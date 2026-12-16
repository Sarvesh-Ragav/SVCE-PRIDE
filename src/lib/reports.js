// HR dashboard maths and CSV reports, built from the rows returned by Api.adminLoad().
import { emptyEntries } from "./api";
import { Calc } from "./calc";
import { CATEGORIES, COLUMNS, CONFIG, ITEM_IDS } from "./config";

const text = (value) => (value == null ? "" : String(value));

export const ROLE_LABEL = { staff: "Faculty", hod: "HOD", principal: "Principal", hr: "HR" };

/** People with their entries, counts and reporting line. Only staff and HODs have an appraisal. */
export function buildDirectory({ profiles, entries, attachments }) {
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const people = new Map();
  for (const p of profiles) {
    people.set(p.id, {
      userId: p.id,
      staffId: p.staff_id,
      name: p.name,
      designation: p.designation || "",
      department: p.department || "",
      email: p.email || "",
      mobile: p.mobile || "",
      dateOfJoining: p.date_of_joining || "",
      role: p.role,
      reportsTo: p.reports_to,
      reportsToName: p.reports_to ? byId.get(p.reports_to)?.name || "" : "",
      appraised: p.role === "staff" || p.role === "hod",
      hodApplies: byId.get(p.reports_to)?.role === "hod",
      entries: emptyEntries(),
      counts: { goals: 0, achievements: 0, hod: 0, principal: 0, files: 0 },
      files: {}
    });
  }
  for (const row of entries) {
    const person = people.get(row.user_id);
    if (!person || !person.entries[row.item_id]) continue;
    person.entries[row.item_id] = {
      goalSetting: text(row.goal_setting),
      goalAchievement: text(row.achievement_score),
      achievementText: row.achievement_text ?? "",
      hodScore: text(row.hod_score),
      principalScore: text(row.principal_score)
    };
    const c = person.counts;
    if (row.goal_setting != null) c.goals += 1;
    if (row.achievement_score != null || (row.achievement_text || "").trim() !== "") c.achievements += 1;
    if (row.hod_score != null) c.hod += 1;
    if (row.principal_score != null) c.principal += 1;
  }
  for (const file of attachments) {
    const person = people.get(file.user_id);
    if (!person) continue;
    person.counts.files += 1;
    (person.files[file.item_id] ||= []).push(file.file_name);
  }
  return [...people.values()];
}

export const TOTAL_ITEMS = ITEM_IDS.length;

/** Complete / partial / none for one measure of one person. */
export function measureState(count, applicable = true) {
  if (!applicable) return "na";
  if (count >= TOTAL_ITEMS) return "complete";
  return count > 0 ? "partial" : "none";
}

/** Headline numbers for the Overview tab, optionally for one department. */
export function summarize(people) {
  const appraised = people.filter((p) => p.appraised);
  const hodTargets = appraised.filter((p) => p.hodApplies);
  const done = (list, key) => list.filter((p) => p.counts[key] >= TOTAL_ITEMS).length;
  return {
    people: appraised.length,
    goals: done(appraised, "goals"),
    achievements: done(appraised, "achievements"),
    hodTargets: hodTargets.length,
    hod: done(hodTargets, "hod"),
    principal: done(appraised, "principal")
  };
}

export function departmentRows(people) {
  const names = [...new Set(people.filter((p) => p.appraised).map((p) => p.department || "Unassigned"))].sort();
  return names.map((name) => ({
    name,
    ...summarize(people.filter((p) => (p.department || "Unassigned") === name))
  }));
}

// ---------- CSV ----------

function cell(value) {
  let s = value == null ? "" : String(value);
  // Stop spreadsheet formula injection from free-text fields.
  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows) {
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

export function downloadCsv(filename, rows) {
  // BOM so Excel opens UTF-8 (en dashes, Tamil names) correctly.
  const blob = new Blob(["\ufeff", toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const who = (p) => [p.staffId, p.name, p.designation, p.department, ROLE_LABEL[p.role] || p.role, p.reportsToName];
const WHO_HEAD = ["Staff ID", "Name", "Designation", "Department", "Role", "Reports To"];

export function fileName(kind, department) {
  const scope = department && department !== "all" ? `-${department.replace(/[^A-Za-z0-9]+/g, "_")}` : "";
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  return `SVCE-PRIDE-${CONFIG.academicYear.replace("–", "-")}-${kind}${scope}-${day}.csv`;
}

/** One row per person: category totals for all four score columns, plus grand totals. */
export function summaryReport(people) {
  const head = [...WHO_HEAD];
  for (const category of CATEGORIES) {
    for (const column of COLUMNS) head.push(`${category.name} - ${column.label}`);
  }
  for (const column of COLUMNS) head.push(`Total ${column.label}`);
  const rows = [head];
  for (const p of people.filter((x) => x.appraised)) {
    const row = who(p);
    for (const category of CATEGORIES) {
      const totals = Calc.categoryTotals(category, p.entries);
      for (const column of COLUMNS) row.push(totals[column.key]);
    }
    const grand = Calc.finalTotals(p.entries);
    for (const column of COLUMNS) row.push(grand[column.key]);
    rows.push(row);
  }
  return rows;
}

/** One row per person per item: every score, the written achievement and the attached file names. */
export function detailReport(people) {
  const rows = [
    [
      ...WHO_HEAD,
      "Area",
      "Item No",
      "Contribution",
      "Goal Setting",
      "Goal Achievement",
      "HOD Score",
      "Principal Score",
      "Achievements & Work Completed",
      "Files Attached",
      "File Names"
    ]
  ];
  for (const p of people.filter((x) => x.appraised)) {
    for (const category of CATEGORIES) {
      category.items.forEach((item, index) => {
        const e = p.entries[item.id];
        const files = p.files[item.id] || [];
        rows.push([
          ...who(p),
          category.name,
          index + 1,
          item.description,
          e.goalSetting,
          e.goalAchievement,
          e.hodScore,
          e.principalScore,
          e.achievementText,
          files.length,
          files.join("; ")
        ]);
      });
    }
  }
  return rows;
}

const STATE_TEXT = { complete: "Complete", partial: "In progress", none: "Not started", na: "Not applicable" };

/** One row per person showing how far each stage has got. */
export function progressReport(people) {
  const rows = [
    [
      ...WHO_HEAD,
      `Goals Set (of ${TOTAL_ITEMS})`,
      "Goal Setting Status",
      `Achievements Entered (of ${TOTAL_ITEMS})`,
      "Goal Achievement Status",
      `HOD Scored (of ${TOTAL_ITEMS})`,
      "HOD Review Status",
      `Principal Scored (of ${TOTAL_ITEMS})`,
      "Principal Review Status",
      "Files Attached"
    ]
  ];
  for (const p of people.filter((x) => x.appraised)) {
    const c = p.counts;
    rows.push([
      ...who(p),
      c.goals,
      STATE_TEXT[measureState(c.goals)],
      c.achievements,
      STATE_TEXT[measureState(c.achievements)],
      c.hod,
      STATE_TEXT[measureState(c.hod, p.hodApplies)],
      c.principal,
      STATE_TEXT[measureState(c.principal)],
      c.files
    ]);
  }
  return rows;
}

/** Staff directory with contact details, as held on record. */
export function directoryReport(people) {
  const rows = [[...WHO_HEAD, "Email", "Mobile", "Date of Joining"]];
  for (const p of people) rows.push([...who(p), p.email, p.mobile, p.dateOfJoining]);
  return rows;
}

// ---------- Chart data ----------

const COUNT_KEY = { goalSetting: "goals", goalAchievement: "achievements", hodScore: "hod", principalScore: "principal" };
const average = (values) => (values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100 : 0);

/** For each stage: how many people have finished, started or not begun it. */
export function stageProgress(people) {
  const appraised = people.filter((p) => p.appraised);
  return COLUMNS.map((column) => {
    const key = COUNT_KEY[column.key];
    const applicable = column.key === "hodScore" ? appraised.filter((p) => p.hodApplies) : appraised;
    const states = applicable.map((p) => measureState(p.counts[key]));
    return {
      label: column.label,
      complete: states.filter((s) => s === "complete").length,
      partial: states.filter((s) => s === "partial").length,
      none: states.filter((s) => s === "none").length
    };
  });
}

/** Average score per area and stage, over the people who have entered anything for that stage. */
export function areaAverages(people) {
  const appraised = people.filter((p) => p.appraised);
  return CATEGORIES.map((category) => ({
    label: category.name,
    values: COLUMNS.map((column) => {
      const started = appraised.filter((p) => p.counts[COUNT_KEY[column.key]] > 0);
      return average(started.map((p) => Calc.categoryTotals(category, p.entries)[column.key]));
    })
  }));
}

/** Average total score per department and stage, over the people who have started that stage. */
export function departmentAverages(people) {
  const appraised = people.filter((p) => p.appraised);
  const names = [...new Set(appraised.map((p) => p.department || "Unassigned"))].sort();
  return names.map((name) => {
    const group = appraised.filter((p) => (p.department || "Unassigned") === name);
    return {
      label: name,
      values: COLUMNS.map((column) => {
        const started = group.filter((p) => p.counts[COUNT_KEY[column.key]] > 0);
        return average(started.map((p) => Calc.finalTotals(p.entries)[column.key]));
      })
    };
  });
}
