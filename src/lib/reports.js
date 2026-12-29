// HR dashboard maths and CSV reports, built from the rows returned by Api.adminLoad().
import { Calc } from "./calc";
import { AREAS, COLUMNS, CONFIG, CUSTOM_COLUMNS, isCustomRole } from "./config";
import { buildCustomForm, buildForm, emptyEntries } from "./form";

const text = (value) => (value == null ? "" : String(value));

export const ROLE_LABEL = {
  staff: "Faculty",
  hod: "HOD",
  principal: "Principal",
  hr: "HR",
  non_teaching: "Non-teaching faculty",
  non_academic: "Non-academic faculty"
};

/** People with their entries, counts and reporting line. */
export function buildDirectory({ profiles, entries, attachments, limits }) {
  const forms = new Map();
  const formFor = (designation) => {
    if (!forms.has(designation)) forms.set(designation, buildForm(designation, limits));
    return forms.get(designation);
  };
  const customRows = new Map();
  const customIds = new Set(profiles.filter((p) => isCustomRole(p.role)).map((p) => p.id));
  for (const row of entries) {
    if (!customIds.has(row.user_id)) continue;
    if (!customRows.has(row.user_id)) customRows.set(row.user_id, []);
    customRows.get(row.user_id).push(row);
  }
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const people = new Map();
  for (const p of profiles) {
    const custom = isCustomRole(p.role);
    const form = custom ? buildCustomForm(customRows.get(p.id) || []) : formFor(p.designation);
    const personEntries = emptyEntries(form);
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
      custom,
      photoUrl: p.photo_url || "",
      reportsTo: p.reports_to,
      reportsToName: p.reports_to ? byId.get(p.reports_to)?.name || "" : "",
      appraised: p.role === "staff" || p.role === "hod" || custom,
      hodApplies: custom ? p.role === "non_teaching" : byId.get(p.reports_to)?.role === "hod",
      form,
      totalItems: form.items.length,
      entries: personEntries,
      counts: {
        goals: 0,
        midCourse: 0,
        achievements: 0,
        hod: 0,
        principal: 0,
        files: 0
      },
      files: {}
    });
  }
  for (const row of entries) {
    const person = people.get(row.user_id);
    if (!person || !person.entries[row.item_id]) continue;
    person.entries[row.item_id] = {
      goalSetting: text(row.goal_setting),
      midCourseText: row.mid_course_text ?? "",
      goalAchievement: text(row.achievement_score),
      achievementText: row.achievement_text ?? "",
      hodScore: text(row.hod_score),
      principalScore: text(row.principal_score)
    };
    const c = person.counts;
    if (row.goal_setting != null) c.goals += 1;
    if ((row.mid_course_text || "").trim() !== "") c.midCourse += 1;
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
  const all = [...people.values()];
  const principal = all.find((p) => p.role === "principal");
  for (const person of all) {
    // Faculty and Deans are appraised by their department's HOD; HODs by the Principal.
    const hod =
      all.find((p) => p.role === "hod" && p.userId === person.reportsTo) ||
      all.find((p) => p.role === "hod" && p.department && p.department === person.department);
    person.appraiserName =
      person.role === "hod" || person.role === "non_academic"
        ? principal?.name || ""
        : person.role === "staff" || person.role === "non_teaching"
          ? hod?.name || person.reportsToName
          : "";
    person.reviewerName = person.appraised ? principal?.name || "" : "";
  }
  return all;
}

/** Complete / partial / none for one measure of one person. */
export function measureState(count, total, applicable = true) {
  if (!applicable) return "na";
  if (total > 0 && count >= total) return "complete";
  return count > 0 ? "partial" : "none";
}

/** Headline numbers for the Overview tab, optionally for one department. */
export function summarize(people) {
  const appraised = people.filter((p) => p.appraised);
  const hodTargets = appraised.filter((p) => p.hodApplies);
  const done = (list, key) => list.filter((p) => p.totalItems > 0 && p.counts[key] >= p.totalItems).length;
  return {
    people: appraised.length,
    goals: done(appraised, "goals"),
    midCourse: done(appraised, "midCourse"),
    achievements: done(appraised, "achievements"),
    hodTargets: hodTargets.length,
    hod: done(hodTargets, "hod"),
    principal: done(appraised, "principal")
  };
}

/** True when every stage that applies to the person is fully filled in. */
export function appraisalComplete(p) {
  const full = (key) => p.totalItems > 0 && p.counts[key] >= p.totalItems;
  return full("goals") && full("achievements") && (!p.hodApplies || full("hod")) && full("principal");
}

/** Completed / In progress slices for the Overview pie, each with its people grouped by department. */
export function completionSlices(people) {
  const appraised = people.filter((p) => p.appraised && p.totalItems > 0);
  return [
    { key: "complete", label: "Completed", list: appraised.filter(appraisalComplete) },
    { key: "progress", label: "In progress", list: appraised.filter((p) => !appraisalComplete(p)) }
  ].map((slice) => {
    const byDept = new Map();
    for (const p of slice.list) {
      const name = p.department || "Unassigned";
      if (!byDept.has(name)) byDept.set(name, []);
      byDept.get(name).push(p);
    }
    const departments = [...byDept]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, list]) => ({ name, people: list.slice().sort((a, b) => a.name.localeCompare(b.name)) }));
    return { key: slice.key, label: slice.label, count: slice.list.length, total: appraised.length, departments };
  });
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

/** Heads (NAAC, NBA, ...) in form order, across everyone's forms. */
function headNames(people) {
  const names = [];
  for (const p of people) {
    if (p.custom) continue;
    for (const c of p.form.categories) if (!names.includes(c.name)) names.push(c.name);
  }
  return names;
}

/** One row per person: totals per head, per area (T, R, A) and overall, for all four score columns. */
export function summaryReport(people) {
  const appraised = people.filter((x) => x.appraised);
  const heads = headNames(appraised);
  const head = [...WHO_HEAD, "Maximum"];
  for (const name of heads) for (const column of COLUMNS) head.push(`${name} - ${column.label}`);
  for (const area of AREAS) for (const column of COLUMNS) head.push(`${area.label} - ${column.label}`);
  for (const column of COLUMNS) head.push(`Total ${column.label}`);
  const rows = [head];
  for (const p of appraised) {
    const row = [...who(p), p.form.total];
    for (const name of heads) {
      const category = p.form.categories.find((c) => c.name === name);
      const totals = category ? Calc.categoryTotals(category, p.entries) : null;
      for (const column of COLUMNS) row.push(totals ? totals[column.key] : "");
    }
    const areas = Calc.areaTotals(p.form, p.entries);
    for (const area of AREAS) for (const column of COLUMNS) row.push(areas[area.key][column.key]);
    const grand = Calc.finalTotals(p.form, p.entries);
    for (const column of COLUMNS) row.push(grand[column.key]);
    rows.push(row);
  }
  return rows;
}

/** One row per person per line: every score, the written achievement and the attached file names. */
export function detailReport(people) {
  const rows = [
    [
      ...WHO_HEAD,
      "Head",
      "Item No",
      "KRA",
      "Annual Target",
      "Area",
      "Maximum",
      "Goal Setting",
      "Goal Achievement",
      "HOD Score",
      "Principal Score",
      "Mid-Course Review",
      "Achievements & Work Completed",
      "Files Attached",
      "File Names"
    ]
  ];
  for (const p of people.filter((x) => x.appraised)) {
    for (const category of p.form.categories) {
      category.items.forEach((item, index) => {
        const e = p.entries[item.id];
        const files = p.files[item.id] || [];
        rows.push([
          ...who(p),
          category.name,
          index + 1,
          item.description,
          item.target,
          item.area,
          item.max,
          e.goalSetting,
          e.goalAchievement,
          e.hodScore,
          e.principalScore,
          e.midCourseText,
          e.achievementText,
          files.length,
          files.join("; ")
        ]);
      });
    }
  }
  return rows;
}

/** Overall master document: every line of every appraisal, with all four scores and the evidence. */
export function masterReport(people) {
  return detailReport(people);
}

/** One person's appraisal: their details, every line, then totals by head, by area and overall. */
export function individualReport(person) {
  const rows = [
    ["Name", person.name],
    ["Staff ID", person.staffId],
    ["Designation", person.designation],
    ["Department", person.department],
    ["Appraiser", person.appraiserName],
    ["Reviewer", person.reviewerName],
    ["Academic Year", CONFIG.academicYear],
    []
  ];
  if (person.custom) {
    const columns = CUSTOM_COLUMNS.filter((c) => c.key !== "hodScore" || person.hodApplies);
    rows.push(["Item No", "Key Research Area", ...columns.map((c) => c.label), "Achievements & Work Completed", "File Names"]);
    person.form.items.forEach((item, index) => {
      const e = person.entries[item.id];
      rows.push([index + 1, item.description, ...columns.map((c) => e[c.key]), e.achievementText, (person.files[item.id] || []).join("; ")]);
    });
    const totals = Calc.finalTotals(person.form, person.entries);
    rows.push([], ["", "Total", ...columns.map((c) => totals[c.key])]);
    return rows;
  }
  rows.push(
    ["Head", "Item No", "KRA", "Annual Target", "Area", "Maximum", ...COLUMNS.map((c) => c.label), "Mid-Course Review", "Achievements & Work Completed", "File Names"]
  );
  for (const category of person.form.categories) {
    category.items.forEach((item, index) => {
      const e = person.entries[item.id];
      rows.push([
        category.name,
        index + 1,
        item.description,
        item.target,
        item.area,
        item.max,
        ...COLUMNS.map((c) => e[c.key]),
        e.midCourseText,
        e.achievementText,
        (person.files[item.id] || []).join("; ")
      ]);
    });
  }
  rows.push([], ["Totals", "", "", "", "", "Maximum", ...COLUMNS.map((c) => c.label)]);
  for (const category of person.form.categories) {
    const t = Calc.categoryTotals(category, person.entries);
    rows.push([category.name, "", "", "", "", Calc.maxOf(category.items), ...COLUMNS.map((c) => t[c.key])]);
  }
  const areas = Calc.areaTotals(person.form, person.entries);
  for (const area of AREAS) {
    const max = Calc.maxOf(person.form.items.filter((item) => item.area === area.key));
    rows.push([area.label, "", "", "", "", max, ...COLUMNS.map((c) => areas[area.key][c.key])]);
  }
  const grand = Calc.finalTotals(person.form, person.entries);
  rows.push(["Total", "", "", "", "", person.form.total, ...COLUMNS.map((c) => grand[c.key])]);
  return rows;
}

/** Department-wise data: one row per person with totals by head, area and overall, then the department average. */
export function departmentReport(people) {
  const rows = summaryReport(people);
  if (rows.length < 2) return rows;
  const body = rows.slice(1);
  const average = rows[0].map((_, i) => {
    if (i < WHO_HEAD.length) return i === 0 ? "Department average" : "";
    const values = body.map((row) => Number(row[i])).filter((v) => Number.isFinite(v));
    return values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100 : "";
  });
  return [...rows, average];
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
    const states = applicable.map((p) => measureState(p.counts[key], p.totalItems));
    return {
      label: column.label,
      complete: states.filter((s) => s === "complete").length,
      partial: states.filter((s) => s === "partial").length,
      none: states.filter((s) => s === "none").length
    };
  });
}

const startedBy = (people, column) => people.filter((p) => p.counts[COUNT_KEY[column.key]] > 0);

/** Average points per head and stage, over the people who have entered anything for that stage. */
export function headAverages(people) {
  const appraised = people.filter((p) => p.appraised);
  return headNames(appraised).map((name) => ({
    label: name,
    values: COLUMNS.map((column) => {
      const totals = startedBy(appraised, column)
        .map((p) => ({ p, category: p.form.categories.find((c) => c.name === name) }))
        .filter((x) => x.category)
        .map((x) => Calc.categoryTotals(x.category, x.p.entries)[column.key]);
      return average(totals);
    })
  }));
}

/** Average Teaching, Research and Admin points per stage, over the people who have started that stage. */
export function areaAverages(people) {
  const appraised = people.filter((p) => p.appraised);
  return AREAS.map((area) => ({
    label: area.label,
    values: COLUMNS.map((column) =>
      average(startedBy(appraised, column).map((p) => Calc.areaTotals(p.form, p.entries)[area.key][column.key]))
    )
  }));
}

/** Average overall total per department and stage, over the people who have started that stage. */
export function departmentAverages(people) {
  const appraised = people.filter((p) => p.appraised);
  const names = [...new Set(appraised.map((p) => p.department || "Unassigned"))].sort();
  return names.map((name) => {
    const group = appraised.filter((p) => (p.department || "Unassigned") === name);
    return {
      label: name,
      values: COLUMNS.map((column) =>
        average(startedBy(group, column).map((p) => Calc.finalTotals(p.form, p.entries)[column.key]))
      )
    };
  });
}
