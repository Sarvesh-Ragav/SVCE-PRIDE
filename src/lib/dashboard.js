import { CONFIG } from "./config";
import { formatDate } from "./phases";
import { overallProgress } from "./progress";

function windowText(phase) {
  if (!phase.opens || !phase.closes) return null;
  return `${formatDate(phase.opens)} – ${formatDate(phase.closes)}`;
}

function phaseStatus(phase, done) {
  if (done) return { status: "Completed", tone: "success" };
  if (phase.state === "open") return { status: "Open now", tone: "info" };
  if (phase.state === "upcoming") return { status: "Upcoming", tone: "neutral" };
  if (phase.state === "closed") return { status: "Closed", tone: "warn" };
  return { status: null, tone: "neutral" };
}

function stepFor(key, label, progress, phase, hintWhenIdle) {
  const done = progress.total > 0 && progress.filled === progress.total;
  const started = progress.filled > 0;
  return {
    key,
    label,
    done,
    progress: started ? progress.percent : null,
    empty: !started,
    status: done
      ? "Completed"
      : started
        ? `${progress.filled}/${progress.total} items`
        : hintWhenIdle || (phase.state === "open" ? "Open now" : "Not started")
  };
}

/** Staff dashboard view-model, built from the real entries and phase windows. */
export function buildStaffDashboard({ employee, phases, entries, form }) {
  const goals = overallProgress(form, entries, "goalSetting");
  const achievements = overallProgress(form, entries, "goalAchievement");
  const hod = overallProgress(form, entries, "hodScore");
  const principal = overallProgress(form, entries, "principalScore");
  const review = {
    filled: hod.filled + principal.filled,
    total: hod.total + principal.total,
    percent: hod.total ? Math.round(((hod.filled + principal.filled) / (hod.total + principal.total)) * 100) : 0
  };

  const cycleSteps = [
    stepFor("goalSetting", "Goal Setting", goals, phases.goalSetting),
    stepFor("goalAchievement", "Goal Achievement", achievements, phases.achievement),
    stepFor("review", "Review", review, phases.principalReview, "Awaiting review")
  ];

  const midCourseDone =
    form.items.length > 0 && form.items.every((item) => (entries[item.id]?.midCourseText || "").trim() !== "");

  const rows = [
    ["goalSetting", "Timeline for Goal Setting", phases.goalSetting, cycleSteps[0].done],
    ["midCourse", "Timeline for Mid-Course Review", phases.midCourse, midCourseDone],
    ["goalAchievement", "Timeline for Goal Achievement", phases.achievement, cycleSteps[1].done],
    ["hodReview", "Timeline for HOD Review", phases.hodReview, hod.total > 0 && hod.filled === hod.total],
    [
      "principalReview",
      "Timeline for Principal Review",
      phases.principalReview,
      principal.total > 0 && principal.filled === principal.total
    ]
  ];
  const deadlineRows = rows.map(([key, label, phase, done]) => ({
    key,
    label,
    date: windowText(phase),
    ...phaseStatus(phase, done)
  }));

  return {
    academicYear: CONFIG.academicYear,
    employee,
    cycleSteps,
    deadlineRows,
    department: { submittedCount: null, facultyTotal: null, pendingHod: null, averageScore: null }
  };
}

export function buildCustomDashboard({ employee, phases, entries, form }) {
  const max = overallProgress(form, entries, "goalSetting");
  const self = overallProgress(form, entries, "goalAchievement");
  const hod = overallProgress(form, entries, "hodScore");
  const principal = overallProgress(form, entries, "principalScore");
  const hodApplies = employee.role === "non_teaching";
  const rows = [
    ["goalSetting", "Goal Setting", phases.goalSetting, max.total > 0 && max.filled === max.total],
    ["achievement", "Self Score", phases.achievement, self.total > 0 && self.filled === self.total],
    ...(hodApplies ? [["hodReview", "HOD Score", phases.hodReview, hod.total > 0 && hod.filled === hod.total]] : []),
    ["principalReview", "Principal Score", phases.principalReview, principal.total > 0 && principal.filled === principal.total]
  ];
  return {
    academicYear: CONFIG.academicYear,
    employee,
    deadlineRows: rows.map(([key, label, phase, done]) => ({
      key,
      label,
      date: windowText(phase),
      ...phaseStatus(phase, done)
    }))
  };
}

/** HOD / Principal dashboard view-model, built from the faculty they can see. */
export function buildReviewerDashboard({ employee, phases, faculty }) {
  const own = employee.role === "hod" ? "hod" : "principal";
  const total = faculty.length;
  const complete = (key) => faculty.filter((f) => (!f.custom || f.totalItems > 0) && f[key] >= f.totalItems).length;
  const reviewed = complete(own);

  const rows = [
    ["goalSetting", "Timeline for Goal Setting", phases.goalSetting],
    ["midCourse", "Timeline for Mid-Course Review", phases.midCourse],
    ["goalAchievement", "Timeline for Goal Achievement", phases.achievement],
    ["hodReview", "Timeline for HOD Review", phases.hodReview],
    ["principalReview", "Timeline for Principal Review", phases.principalReview]
  ];
  const deadlineRows = rows.map(([key, label, phase]) => ({
    key,
    label,
    date: windowText(phase),
    ...phaseStatus(phase, false)
  }));

  return {
    academicYear: CONFIG.academicYear,
    employee,
    deadlineRows,
    stats: {
      total,
      goalsComplete: complete("goals"),
      achievementsComplete: complete("achievements"),
      reviewed,
      pending: total - reviewed
    }
  };
}
