export const CONFIG = {
  academicYear: "2027–28",
  supabaseUrl: "https://jtxbzyxepguqazxmxezg.supabase.co",
  supabaseAnonKey: "sb_publishable_gvYGeQ1GP-DSGBqNvYny5w_uOEpisee"
};

/** The year HR has made active. Set once the settings are loaded after sign-in. */
export function setAcademicYear(year) {
  if (year) CONFIG.academicYear = year;
}

/** "2027-28", "2027/28", "2027 – 2028" and "2027–28" all become "2027–28"; anything else is null. */
export function normalizeYear(text) {
  const m = String(text ?? "").match(/(20\d\d)\s*[-–—/]\s*(20\d\d|\d\d)\b/);
  if (!m) return null;
  const start = Number(m[1]);
  const end = m[2].length === 4 ? Number(m[2]) : Math.floor(start / 100) * 100 + Number(m[2]);
  if (end !== start + 1) return null;
  return `${start}–${String(end % 100).padStart(2, "0")}`;
}

/** The year after this one: "2026–27" becomes "2027–28". */
export function nextYear(year) {
  const start = Number(String(year).slice(0, 4)) + 1;
  return `${start}–${String((start + 1) % 100).padStart(2, "0")}`;
}

// Fallback appraisal guidelines, used until HR imports a workbook (served from /public/downloads).
export const GUIDELINES_FILE = {
  url: "/downloads/SVCE-PRIDE-Faculty-KRA-Assessment-Forms.xlsx",
  name: "SVCE-PRIDE-Faculty-KRA-Assessment-Forms.xlsx"
};

export const COLUMNS = [
  { key: "goalSetting", label: "Goal Setting" },
  { key: "goalAchievement", label: "Goal Achievement" },
  { key: "hodScore", label: "HOD Score" },
  { key: "principalScore", label: "Principal Score" }
];

export const CUSTOM_COLUMNS = [
  { key: "goalSetting", label: "Goal Setting", short: "Setting" },
  { key: "goalAchievement", label: "Self Score", short: "Self" },
  { key: "hodScore", label: "HOD Score", short: "HOD" },
  { key: "principalScore", label: "Principal Score", short: "Principal" }
];

export const CUSTOM_ROLES = ["non_teaching", "non_academic"];

export function isCustomRole(role) {
  return CUSTOM_ROLES.includes(role);
}

export function hasOwnAppraisal(role) {
  return role === "staff" || isCustomRole(role);
}

// Teaching, Research and Admin: every appraisal line carries one of these tags.
export const AREAS = [
  { key: "T", label: "Teaching (T)" },
  { key: "R", label: "Research (R)" },
  { key: "A", label: "Admin (A)" }
];

export const COLUMN_KEYS = COLUMNS.map((column) => column.key);
