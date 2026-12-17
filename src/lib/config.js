export const CONFIG = {
  academicYear: "2026–27",
  supabaseUrl: "https://jtxbzyxepguqazxmxezg.supabase.co",
  supabaseAnonKey: "sb_publishable_gvYGeQ1GP-DSGBqNvYny5w_uOEpisee"
};

// Appraisal guidelines: downloaded as a spreadsheet (served from /public/downloads).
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

// Teaching, Research and Admin: every appraisal line carries one of these tags.
export const AREAS = [
  { key: "T", label: "Teaching (T)" },
  { key: "R", label: "Research (R)" },
  { key: "A", label: "Admin (A)" }
];

export const COLUMN_KEYS = COLUMNS.map((column) => column.key);
