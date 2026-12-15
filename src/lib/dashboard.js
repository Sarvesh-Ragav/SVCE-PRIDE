import { CATEGORIES, COLUMNS, CONFIG } from "./config";
import { Calc } from "./calc";

function columnHasValues(payload, columnKey) {
  if (!payload?.categories?.length) return false;
  return payload.categories.some((category) =>
    (category.items || []).some((item) => {
      const value = Calc.parseScore(item[columnKey]);
      return value != null && value > 0;
    })
  );
}

function countFilledScores(payload) {
  if (!payload?.categories?.length) return { filled: 0, total: 0 };
  let filled = 0;
  let total = 0;
  for (const category of payload.categories) {
    for (const item of category.items || []) {
      for (const column of COLUMNS) {
        total += 1;
        const value = Calc.parseScore(item[column.key]);
        if (value != null && value > 0) filled += 1;
      }
    }
  }
  return { filled, total };
}

/** Build dashboard view-model from live records. Missing sources stay null. */
export function buildDashboard({ employee, deadlines, appraisal, departmentStats = null }) {
  const payload = appraisal?.payload || null;
  const submitted = appraisal?.status === "submitted";
  const { filled, total } = countFilledScores(payload);
  const progressPercent = total > 0 ? Math.round((filled / total) * 100) : null;

  const hasGoalSetting = columnHasValues(payload, "goalSetting");
  const hasGoalAchievement = columnHasValues(payload, "goalAchievement");
  const hasHod = columnHasValues(payload, "hodScore");
  const hasPrincipal = columnHasValues(payload, "principalScore");

  const cycleSteps = [
    {
      key: "goalSetting",
      label: "Goal Setting",
      status: hasGoalSetting ? (submitted || hasGoalAchievement ? "Completed" : "In progress") : null,
      progress: hasGoalSetting ? 100 : null,
      done: hasGoalSetting
    },
    {
      key: "midYear",
      label: "Mid-Year Review",
      status: null,
      progress: null,
      done: false
    },
    {
      key: "final",
      label: "Final Submission",
      status: submitted ? "Submitted" : progressPercent != null && progressPercent > 0 ? "In progress" : null,
      progress: submitted ? 100 : progressPercent,
      done: submitted
    }
  ];

  const deadlineRows = [
    {
      key: "goalSetting",
      label: "Goal Setting Submission",
      date: deadlines?.goalSetting || null,
      status: hasGoalSetting ? "Completed" : null,
      tone: hasGoalSetting ? "success" : "neutral"
    },
    {
      key: "midYear",
      label: "Mid-Year Review Submission",
      date: null,
      status: null,
      tone: "neutral"
    },
    {
      key: "goalAchievement",
      label: "Goal Achievement Submission",
      date: deadlines?.goalAchievement || null,
      status: hasGoalAchievement ? "Completed" : null,
      tone: hasGoalAchievement ? "success" : "neutral"
    },
    {
      key: "finalSignOff",
      label: "Final Appraisal & HOD Sign-off",
      date: null,
      status: hasHod || hasPrincipal ? "In review" : submitted ? "Awaiting review" : null,
      tone: hasHod || hasPrincipal ? "info" : "neutral"
    }
  ];

  return {
    academicYear: CONFIG.academicYear,
    employee,
    overview: departmentStats
      ? {
          reviewed: departmentStats.reviewed ?? null,
          total: departmentStats.total ?? null,
          pendingHod: departmentStats.pendingHod ?? null
        }
      : null,
    cycleSteps,
    appraisalProgress: progressPercent,
    submitted,
    deadlineRows,
    department: departmentStats
      ? {
          submittedCount: departmentStats.submittedCount ?? null,
          facultyTotal: departmentStats.facultyTotal ?? null,
          pendingHod: departmentStats.pendingHod ?? null,
          averageScore: departmentStats.averageScore ?? null
        }
      : {
          submittedCount: null,
          facultyTotal: null,
          pendingHod: null,
          averageScore: null
        }
  };
}

export function emptyCategoryCount() {
  return CATEGORIES.reduce((sum, category) => sum + category.items.length, 0);
}
