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

export const CATEGORIES = [
  {
    code: "A",
    name: "NAAC Contribution",
    weightage: 15,
    items: [
      { id: "1.1", description: "NAAC Core / Sub-Committee and Documentation" },
      { id: "1.2", description: "Institutional Best Practices" }
    ]
  },
  {
    code: "B",
    name: "NIRF Contribution",
    weightage: 15,
    items: [
      { id: "2.1", description: "Research Grants" },
      { id: "2.2", description: "Annual Citations" },
      { id: "2.3", description: "Start-up and Incubation" }
    ]
  },
  {
    code: "C",
    name: "NBA Contribution",
    weightage: 10,
    items: [
      { id: "3.1", description: "NBA Self Assessment Report Preparation" },
      { id: "3.2", description: "Outcome Based Attainment Audit & Lab Readiness" }
    ]
  },
  {
    code: "D",
    name: "Deemed-to-be University Initiatives",
    weightage: 25,
    items: [
      { id: "4.1", description: "Deemed-to-be University Core Committee" },
      { id: "4.2", description: "Institutional Development Plan" },
      { id: "4.3", description: "Infrastructure Development Plan" },
      { id: "4.4", description: "Regulatory Approval Process" },
      { id: "4.5", description: "Student Admission" },
      { id: "4.6", description: "Alumni Engagement Plan" },
      { id: "4.7", description: "Research Park & Entrepreneurship" },
      { id: "4.8", description: "Globalization and Collaboration" }
    ]
  },
  {
    code: "E",
    name: "Research, Innovation & Industry Contribution",
    weightage: 15,
    items: [
      { id: "5.1", description: "PhD Enrollment & National Fellowships" },
      { id: "5.2", description: "Research Publications" },
      { id: "5.3", description: "Industry Collaborations" }
    ]
  },
  {
    code: "F",
    name: "Academic Contribution",
    weightage: 10,
    items: [
      { id: "6.1", description: "Academic Curriculum Reforms" },
      { id: "6.2", description: "Skill Development on Emerging Technologies" }
    ]
  },
  {
    code: "G",
    name: "Administrative Contribution",
    weightage: 10,
    items: [
      { id: "7.1", description: "Department Administrative Roles" },
      { id: "7.2", description: "Institution Level Work" }
    ]
  }
];

export const ITEM_IDS = CATEGORIES.flatMap((category) => category.items.map((item) => item.id));
export const COLUMN_KEYS = COLUMNS.map((column) => column.key);
