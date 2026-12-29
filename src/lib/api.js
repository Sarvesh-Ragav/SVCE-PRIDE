import { CONFIG, GUIDELINES_FILE, isCustomRole, setAcademicYear } from "./config";
import { buildCustomForm, buildForm, emptyEntries } from "./form";
import { supabase } from "./supabase";

const BUCKET = "appraisal-files";
const GUIDELINES_BUCKET = "guidelines";
let limitsPromise = null;
const year = () => CONFIG.academicYear;
const yearSlug = () => year().replace("–", "-");

export const FILE_LIMITS = {
  maxBytes: 25 * 1024,
  maxPerItem: 20,
  accept: ".pdf,application/pdf",
  mimeTypes: ["application/pdf"]
};

function apiError(fallback, error) {
  const message = error?.message || fallback;
  if (/invalid login credentials/i.test(message)) {
    return new Error("Invalid Staff ID or password.");
  }
  return new Error(message || fallback);
}

function toEmployee(row, userId, reviewers) {
  return {
    userId,
    role: row.role || "staff",
    name: row.name,
    id: row.staff_id,
    designation: row.designation,
    department: row.department,
    email: row.email,
    mobile: row.mobile || null,
    dateOfJoining: row.date_of_joining || null,
    photoUrl: row.photo_url || null,
    appraiserName: reviewers?.appraiser_name || null,
    reviewerName: reviewers?.reviewer_name || null,
    academicYear: CONFIG.academicYear
  };
}

// Local session read (no network round-trip). RLS still enforces ownership server-side.
async function currentUserId() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw apiError("Not signed in.", error);
  const id = data.session?.user?.id;
  if (!id) throw new Error("Not signed in.");
  return id;
}

let guidelines = null; // { path, name } of the workbook HR imported for the active year

/** Reads the active academic year and guidelines workbook that HR set. Needs a signed-in user. */
async function loadSettings() {
  const { data, error } = await supabase
    .from("app_settings")
    .select("active_year, guidelines_path, guidelines_name")
    .maybeSingle();
  if (error || !data) return; // keep the last known year rather than blocking sign-in
  if (data.active_year && data.active_year !== CONFIG.academicYear) {
    setAcademicYear(data.active_year);
    limitsPromise = null;
  }
  guidelines = data.guidelines_path ? { path: data.guidelines_path, name: data.guidelines_name } : null;
}

async function fetchEmployee(userId) {
  const [, profileRes, reviewersRes] = await Promise.all([
    loadSettings(),
    supabase
      .from("staff_profiles")
      .select("staff_id, name, designation, department, email, mobile, date_of_joining, role, photo_url")
      .eq("id", userId)
      .single(),
    supabase.rpc("appraiser_and_reviewer", { p_user_id: userId })
  ]);
  if (profileRes.error) throw apiError("Staff record not found.", profileRes.error);
  const reviewers = Array.isArray(reviewersRes.data) ? reviewersRes.data[0] : reviewersRes.data;
  return toEmployee(profileRes.data, userId, reviewers);
}

const text = (value) => (value == null ? "" : String(value));

function toEntry(row) {
  return {
    goalSetting: text(row.goal_setting),
    midCourseText: row.mid_course_text ?? "",
    goalAchievement: text(row.achievement_score),
    achievementText: row.achievement_text ?? "",
    hodScore: text(row.hod_score),
    principalScore: text(row.principal_score)
  };
}

const toNumber = (value) => {
  const trimmed = String(value ?? "").trim();
  return trimmed === "" ? null : Number(trimmed);
};

// Entry field -> DB column
const COLUMN_FOR = {
  goalSetting: ["goal_setting", toNumber],
  midCourseText: ["mid_course_text", (v) => (String(v ?? "").trim() === "" ? null : String(v))],
  goalAchievement: ["achievement_score", toNumber],
  achievementText: ["achievement_text", (v) => (String(v ?? "").trim() === "" ? null : String(v))],
  hodScore: ["hod_score", toNumber],
  principalScore: ["principal_score", toNumber]
};

function safeFileName(name) {
  return String(name || "file")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^_+/, "")
    .slice(-90);
}

export const Api = {
  async login(staffId, password) {
    const { data: email, error: lookupError } = await supabase.rpc("login_email_for_staff_id", {
      p_staff_id: staffId
    });
    if (lookupError) throw apiError("Unable to look up Staff ID.", lookupError);
    if (!email) throw new Error("Invalid Staff ID or password.");

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw apiError("Invalid Staff ID or password.", error);

    const employee = await fetchEmployee(data.user.id);
    return { session: data.session, employee };
  },

  async logout() {
    const { error } = await supabase.auth.signOut();
    if (error) throw apiError("Unable to sign out.", error);
  },

  async getSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw apiError("Unable to read session.", error);
    return data.session || null;
  },

  async getEmployee(userId) {
    return fetchEmployee(userId || (await currentUserId()));
  },

  async getDeadlines() {
    const { data, error } = await supabase
      .from("deadlines")
      .select(
        "goal_setting_opens, goal_setting_closes, mid_course_opens, mid_course_closes, achievement_opens, achievement_closes, hod_review_opens, hod_review_closes, principal_review_opens, principal_review_closes"
      )
      .eq("academic_year", year())
      .maybeSingle();
    if (error) throw apiError("Unable to load deadlines.", error);
    if (!data) return null;
    return {
      goalSettingOpens: data.goal_setting_opens,
      goalSettingCloses: data.goal_setting_closes,
      midCourseOpens: data.mid_course_opens,
      midCourseCloses: data.mid_course_closes,
      achievementOpens: data.achievement_opens,
      achievementCloses: data.achievement_closes,
      hodReviewOpens: data.hod_review_opens,
      hodReviewCloses: data.hod_review_closes,
      principalReviewOpens: data.principal_review_opens,
      principalReviewCloses: data.principal_review_closes
    };
  },

  /** HR only: replace all five windows at once. */
  async saveDeadlines(d) {
    const { data, error } = await supabase
      .from("deadlines")
      .update({
        goal_setting_opens: d.goalSettingOpens,
        goal_setting_closes: d.goalSettingCloses,
        mid_course_opens: d.midCourseOpens,
        mid_course_closes: d.midCourseCloses,
        achievement_opens: d.achievementOpens,
        achievement_closes: d.achievementCloses,
        hod_review_opens: d.hodReviewOpens,
        hod_review_closes: d.hodReviewCloses,
        principal_review_opens: d.principalReviewOpens,
        principal_review_closes: d.principalReviewCloses
      })
      .eq("academic_year", year())
      .select("academic_year");
    if (error) throw apiError("Unable to save deadlines.", error);
    // A write that row-level security refuses comes back as zero rows, not as an error.
    if (!data?.length) throw new Error("Deadlines were not saved. Only HR can change them.");
  },

  /** HR only: everyone's profile, entries and attachment index for the admin dashboard and reports. */
  async adminLoad() {
    const pageAll = async (table, columns, build = (q) => q) => {
      const rows = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await build(supabase.from(table).select(columns)).range(from, from + 999);
        if (error) throw apiError("Unable to load data.", error);
        rows.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      return rows;
    };
    const [profiles, entries, attachments, limits, criteria] = await Promise.all([
      pageAll(
        "staff_profiles",
        "id, staff_id, name, designation, department, email, mobile, date_of_joining, role, reports_to, photo_url",
        (q) => q.order("name")
      ),
      pageAll(
        "appraisal_entries",
        "user_id, item_id, goal_setting, mid_course_text, achievement_score, achievement_text, hod_score, principal_score, updated_at",
        (q) => q.eq("academic_year", year()).order("user_id").order("item_id")
      ),
      pageAll("appraisal_attachments", "id, user_id, item_id, file_name, file_size", (q) =>
        q.eq("academic_year", year()).order("id")
      ),
      Api.getKraLimits(),
      pageAll("custom_criteria", "user_id, item_id, title, max_marks, sort_order", (q) =>
        q.eq("academic_year", year()).order("user_id").order("sort_order")
      ).catch(() => [])
    ]);
    return { profiles, entries, attachments, limits, criteria };
  },

  /** HR only: edit a staff record (name, designation, department, contact, role, reporting line). */
  async updateStaff(id, f) {
    const { error } = await supabase.rpc("hr_update_staff", {
      p_id: id,
      p_name: f.name,
      p_designation: f.designation,
      p_department: f.department,
      p_mobile: f.mobile,
      p_date_of_joining: f.dateOfJoining || null,
      p_role: f.role,
      p_reports_to: f.reportsTo || null
    });
    if (error) throw apiError("Unable to update staff record.", error);
  },

  /** Every appraisal line and its limits (from the guidelines workbook), loaded once per session. */
  getKraLimits() {
    if (!limitsPromise) {
      limitsPromise = (async () => {
        const { data, error } = await supabase
          .from("kra_limits")
          .select("designation, designation_order, item_id, sno, head, head_order, kra, target, area, max_score")
          .eq("academic_year", year())
          .order("designation_order")
          .order("designation")
          .order("head_order")
          .order("sno");
        if (error) throw apiError("Unable to load the appraisal form.", error);
        return data || [];
      })().catch((err) => {
        limitsPromise = null;
        throw err;
      });
    }
    return limitsPromise;
  },

  /**
   * HR only: replace the appraisal forms for `academicYear` with the rows read from an uploaded
   * workbook, keep the workbook for staff to download, and make that year the active one.
   */
  async importKraForms(file, academicYear, rows) {
    const path = `${academicYear.replace("–", "-")}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeFileName(file.name)}`;
    const upload = await supabase.storage.from(GUIDELINES_BUCKET).upload(path, file, {
      contentType: file.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    if (upload.error) throw apiError("Unable to store the workbook.", upload.error);

    const { error } = await supabase.rpc("hr_import_kra", {
      p_year: academicYear,
      p_file_name: file.name,
      p_rows: rows,
      p_file_path: path
    });
    if (error) {
      await supabase.storage.from(GUIDELINES_BUCKET).remove([path]);
      throw apiError("Unable to import the workbook.", error);
    }
    limitsPromise = null;
    await loadSettings();
  },

  /** The year HR has made active (kept in step with the database). */
  async refreshSettings() {
    await loadSettings();
    return CONFIG.academicYear;
  },

  /** Saves the guidelines workbook HR last imported; falls back to the bundled file before any import. */
  async downloadGuidelines() {
    let name = GUIDELINES_FILE.name;
    let blob = null;
    await loadSettings(); // pick up a workbook imported since this person signed in
    if (guidelines) {
      const { data } = await supabase.storage.from(GUIDELINES_BUCKET).download(guidelines.path);
      if (data) {
        blob = data;
        name = guidelines.name || name;
      }
    }
    if (!blob) {
      const response = await fetch(GUIDELINES_FILE.url);
      if (!response.ok) throw new Error("The guidelines file is not available.");
      blob = await response.blob();
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  },

  /** HR only: earlier imports, newest first. */
  async listKraImports() {
    const { data, error } = await supabase
      .from("kra_import_log")
      .select("id, academic_year, file_name, imported_by, imported_at, designations, lines")
      .order("imported_at", { ascending: false })
      .limit(10);
    if (error) throw apiError("Unable to load import history.", error);
    return data || [];
  },

  /** The appraisal form (heads, lines, targets and maximum scores) for a designation. */
  async getForm(designation) {
    return buildForm(designation, await Api.getKraLimits());
  },

  async listCriteria(userId) {
    const { data, error } = await supabase
      .from("custom_criteria")
      .select("item_id, title, max_marks, sort_order")
      .eq("user_id", userId)
      .eq("academic_year", year())
      .order("sort_order")
      .order("item_id");
    if (error) throw apiError("Unable to load criteria.", error);
    return data || [];
  },

  async getCustomForm(userId) {
    return buildCustomForm(await Api.listCriteria(userId));
  },

  async addCriterion(userId, { title, maxMarks, sortOrder }) {
    const itemId = `c-${crypto.randomUUID()}`;
    const { error } = await supabase.from("custom_criteria").insert({
      user_id: userId,
      academic_year: year(),
      item_id: itemId,
      title: String(title || "").trim(),
      max_marks: maxMarks,
      sort_order: sortOrder
    });
    if (error) throw apiError("Unable to add criterion.", error);
    return itemId;
  },

  async updateCriterion(userId, itemId, { title, maxMarks }) {
    const { error } = await supabase
      .from("custom_criteria")
      .update({ title: String(title || "").trim(), max_marks: maxMarks })
      .eq("user_id", userId)
      .eq("academic_year", year())
      .eq("item_id", itemId);
    if (error) throw apiError("Unable to save criterion.", error);
  },

  async deleteCriterion(userId, itemId) {
    const { error: entryError } = await supabase
      .from("appraisal_entries")
      .delete()
      .eq("user_id", userId)
      .eq("academic_year", year())
      .eq("item_id", itemId);
    if (entryError) throw apiError("Unable to remove criterion.", entryError);
    const { error } = await supabase
      .from("custom_criteria")
      .delete()
      .eq("user_id", userId)
      .eq("academic_year", year())
      .eq("item_id", itemId);
    if (error) throw apiError("Unable to remove criterion.", error);
  },

  async getBreakthroughs(userId) {
    const { data, error } = await supabase
      .from("appraisal_breakthroughs")
      .select("category_code, notes, score")
      .eq("user_id", userId)
      .eq("academic_year", year());
    if (error) throw apiError("Unable to load breakthrough details.", error);
    const map = {};
    for (const row of data || []) {
      map[row.category_code] = {
        notes: row.notes ?? "",
        score: row.score == null ? "" : String(row.score)
      };
    }
    return map;
  },

  async saveBreakthrough(userId, categoryCode, { notes, score }) {
    const trimmed = String(score ?? "").trim();
    const num = trimmed === "" ? null : Number(trimmed);
    const { error } = await supabase.from("appraisal_breakthroughs").upsert(
      {
        user_id: userId,
        academic_year: year(),
        category_code: categoryCode,
        notes: String(notes ?? "").trim() === "" ? null : String(notes),
        score: Number.isFinite(num) && num >= 0 ? num : null,
        updated_at: new Date().toISOString()
      },
      { onConflict: "user_id,academic_year,category_code" }
    );
    if (error) throw apiError("Unable to save breakthrough.", error);
  },

  /** All item entries for one staff member, keyed by item id. */
  async getEntries(userId, form) {
    const { data, error } = await supabase
      .from("appraisal_entries")
      .select("item_id, goal_setting, mid_course_text, achievement_score, achievement_text, hod_score, principal_score")
      .eq("user_id", userId)
      .eq("academic_year", year());
    if (error) throw apiError("Unable to load appraisal.", error);
    const entries = emptyEntries(form);
    for (const row of data || []) {
      if (entries[row.item_id]) entries[row.item_id] = toEntry(row);
    }
    if (form?.custom) {
      for (const item of form.items) {
        entries[item.id].goalSetting = String(item.max);
      }
    }
    return entries;
  },

  /**
   * Save changed items. `fields` lists which entry fields the caller may write; every row in one
   * call carries the same columns so an upsert never blanks a column it did not mean to touch.
   */
  async saveEntries(userId, entries, itemIds, fields) {
    if (!itemIds.length || !fields.length) return;
    const rows = itemIds.map((itemId) => {
      const row = { user_id: userId, academic_year: year(), item_id: itemId };
      for (const field of fields) {
        const [column, convert] = COLUMN_FOR[field];
        row[column] = convert(entries[itemId][field]);
      }
      return row;
    });
    const { error } = await supabase
      .from("appraisal_entries")
      .upsert(rows, { onConflict: "user_id,academic_year,item_id" });
    if (error) throw apiError("Unable to save changes.", error);
  },

  async listAttachments(userId) {
    const { data, error } = await supabase
      .from("appraisal_attachments")
      .select("id, item_id, file_path, file_name, file_size, mime_type, created_at")
      .eq("user_id", userId)
      .eq("academic_year", year())
      .order("created_at");
    if (error) throw apiError("Unable to load attachments.", error);
    const byItem = {};
    for (const row of data || []) {
      (byItem[row.item_id] ||= []).push({
        id: row.id,
        itemId: row.item_id,
        path: row.file_path,
        name: row.file_name,
        size: row.file_size,
        type: row.mime_type
      });
    }
    return byItem;
  },

  async uploadAttachment(userId, itemId, file) {
    if (file.size > FILE_LIMITS.maxBytes) throw new Error(`${file.name} is larger than 25 KB.`);
    if (file.size === 0) throw new Error(`${file.name} is empty.`);
    if (!FILE_LIMITS.mimeTypes.includes(file.type)) {
      throw new Error(`${file.name}: only PDF files are allowed.`);
    }
    const path = `${userId}/${yearSlug()}/${itemId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) throw apiError("Unable to upload file.", uploadError);

    const { data, error } = await supabase
      .from("appraisal_attachments")
      .insert({
        user_id: userId,
        academic_year: year(),
        item_id: itemId,
        file_path: path,
        file_name: file.name,
        file_size: file.size,
        mime_type: file.type
      })
      .select("id, item_id, file_path, file_name, file_size, mime_type")
      .single();
    if (error) {
      await supabase.storage.from(BUCKET).remove([path]);
      throw apiError("Unable to attach file.", error);
    }
    return {
      id: data.id,
      itemId: data.item_id,
      path: data.file_path,
      name: data.file_name,
      size: data.file_size,
      type: data.mime_type
    };
  },

  async deleteAttachment(attachment) {
    const { error } = await supabase.from("appraisal_attachments").delete().eq("id", attachment.id);
    if (error) throw apiError("Unable to remove file.", error);
    await supabase.storage.from(BUCKET).remove([attachment.path]);
  },

  async getAttachmentUrl(attachment) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(attachment.path, 120, { download: attachment.name });
    if (error) throw apiError("Unable to open file.", error);
    return data.signedUrl;
  },

  /** Fetches a stored PDF and returns a temporary in-browser URL for on-screen preview. */
  async getAttachmentPreviewUrl(attachment) {
    const { data, error } = await supabase.storage.from(BUCKET).download(attachment.path);
    if (error || !data) throw apiError("Unable to open file.", error);
    return URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
  },

  /** People who report to the signed-in HOD (their team) or Principal (all staff and HODs), with progress. */
  async listReviewees() {
    const me = await currentUserId();
    const [profiles, entries, limits, criteria] = await Promise.all([
      supabase
        .from("staff_profiles")
        .select("id, staff_id, name, designation, department, role")
        .in("role", ["staff", "hod", "non_teaching", "non_academic"])
        .neq("id", me)
        .order("name"),
      supabase
        .from("appraisal_entries")
        .select("user_id, item_id, goal_setting, achievement_score, achievement_text, hod_score, principal_score")
        .eq("academic_year", year()),
      Api.getKraLimits(),
      supabase.from("custom_criteria").select("user_id, item_id").eq("academic_year", year())
    ]);
    if (profiles.error) throw apiError("Unable to load faculty.", profiles.error);
    if (entries.error) throw apiError("Unable to load faculty progress.", entries.error);
    const criteriaRows = criteria.error ? [] : criteria.data || [];

    const criteriaCount = new Map();
    for (const row of criteriaRows) {
      criteriaCount.set(row.user_id, (criteriaCount.get(row.user_id) || 0) + 1);
    }
    const stats = new Map();
    for (const row of entries.data || []) {
      const s = stats.get(row.user_id) || { goals: 0, achievements: 0, hod: 0, principal: 0 };
      if (row.goal_setting != null) s.goals += 1;
      if (row.achievement_score != null || (row.achievement_text || "").trim() !== "") s.achievements += 1;
      if (row.hod_score != null) s.hod += 1;
      if (row.principal_score != null) s.principal += 1;
      stats.set(row.user_id, s);
    }
    return (profiles.data || []).map((p) => {
      const custom = isCustomRole(p.role);
      const totalItems = custom
        ? criteriaCount.get(p.id) || 0
        : limits.filter((row) => row.designation === p.designation).length;
      const counts = stats.get(p.id) || { goals: 0, achievements: 0, hod: 0, principal: 0 };
      return {
        userId: p.id,
        id: p.staff_id,
        name: p.name,
        designation: p.designation,
        department: p.department,
        role: p.role,
        custom,
        hodApplies: p.role !== "non_academic",
        totalItems,
        goals: custom ? totalItems : counts.goals,
        achievements: counts.achievements,
        hod: counts.hod,
        principal: counts.principal
      };
    });
  },

  async listStageReviews() {
    const { data, error } = await supabase
      .from("stage_reviews")
      .select("user_id, stage")
      .eq("academic_year", year());
    if (error) throw apiError("Unable to load stage reviews.", error);
    const byStage = {};
    for (const row of data || []) {
      if (!byStage[row.stage]) byStage[row.stage] = new Set();
      byStage[row.stage].add(row.user_id);
    }
    return byStage;
  },

  async markStageReviewed(stage, userIds) {
    if (!userIds.length) return;
    const me = await currentUserId();
    const now = new Date().toISOString();
    const rows = userIds.map((userId) => ({
      user_id: userId,
      academic_year: year(),
      stage,
      reviewed_by: me,
      reviewed_at: now
    }));
    const { error } = await supabase
      .from("stage_reviews")
      .upsert(rows, { onConflict: "user_id,academic_year,stage" });
    if (error) throw apiError("Unable to save review.", error);
  },

  async getPastReports() {
    const { data, error } = await supabase
      .from("past_reports")
      .select("academic_year, file_url")
      .order("academic_year", { ascending: false });
    if (error) throw apiError("Unable to load reports.", error);
    return (data || []).map((row) => ({
      academicYear: row.academic_year,
      fileUrl: row.file_url || null
    }));
  }
};
