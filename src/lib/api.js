import { CONFIG, ITEM_IDS } from "./config";
import { supabase } from "./supabase";

const BUCKET = "appraisal-files";
const YEAR = CONFIG.academicYear;
const YEAR_SLUG = YEAR.replace("–", "-");

export const FILE_LIMITS = {
  maxBytes: 10 * 1024 * 1024,
  maxPerItem: 5,
  accept:
    ".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,application/pdf,image/png,image/jpeg",
  mimeTypes: [
    "application/pdf",
    "image/png",
    "image/jpeg",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  ]
};

function apiError(fallback, error) {
  const message = error?.message || fallback;
  if (/invalid login credentials/i.test(message)) {
    return new Error("Invalid Staff ID or password.");
  }
  return new Error(message || fallback);
}

function toEmployee(row, userId) {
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

async function fetchEmployee(userId) {
  const { data, error } = await supabase
    .from("staff_profiles")
    .select("staff_id, name, designation, department, email, mobile, date_of_joining, role")
    .eq("id", userId)
    .single();
  if (error) throw apiError("Staff record not found.", error);
  return toEmployee(data, userId);
}

const text = (value) => (value == null ? "" : String(value));

function toEntry(row) {
  return {
    goalSetting: text(row.goal_setting),
    goalAchievement: text(row.achievement_score),
    achievementText: row.achievement_text ?? "",
    hodScore: text(row.hod_score),
    principalScore: text(row.principal_score)
  };
}

export function emptyEntry() {
  return { goalSetting: "", goalAchievement: "", achievementText: "", hodScore: "", principalScore: "" };
}

export function emptyEntries() {
  const entries = {};
  for (const id of ITEM_IDS) entries[id] = emptyEntry();
  return entries;
}

const toNumber = (value) => {
  const trimmed = String(value ?? "").trim();
  return trimmed === "" ? null : Number(trimmed);
};

// Entry field -> DB column
const COLUMN_FOR = {
  goalSetting: ["goal_setting", toNumber],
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
        "goal_setting_opens, goal_setting_closes, achievement_opens, achievement_closes, review_opens, review_closes"
      )
      .eq("academic_year", YEAR)
      .maybeSingle();
    if (error) throw apiError("Unable to load deadlines.", error);
    if (!data) return null;
    return {
      goalSettingOpens: data.goal_setting_opens,
      goalSettingCloses: data.goal_setting_closes,
      achievementOpens: data.achievement_opens,
      achievementCloses: data.achievement_closes,
      reviewOpens: data.review_opens,
      reviewCloses: data.review_closes
    };
  },

  /** All item entries for one staff member, keyed by item id. */
  async getEntries(userId) {
    const { data, error } = await supabase
      .from("appraisal_entries")
      .select("item_id, goal_setting, achievement_score, achievement_text, hod_score, principal_score")
      .eq("user_id", userId)
      .eq("academic_year", YEAR);
    if (error) throw apiError("Unable to load appraisal.", error);
    const entries = emptyEntries();
    for (const row of data || []) {
      if (entries[row.item_id]) entries[row.item_id] = toEntry(row);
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
      const row = { user_id: userId, academic_year: YEAR, item_id: itemId };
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
      .eq("academic_year", YEAR)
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
    if (file.size > FILE_LIMITS.maxBytes) throw new Error(`${file.name} is larger than 10 MB.`);
    if (file.size === 0) throw new Error(`${file.name} is empty.`);
    if (!FILE_LIMITS.mimeTypes.includes(file.type)) {
      throw new Error(`${file.name}: only PDF, image, Word and Excel files are allowed.`);
    }
    const path = `${userId}/${YEAR_SLUG}/${itemId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) throw apiError("Unable to upload file.", uploadError);

    const { data, error } = await supabase
      .from("appraisal_attachments")
      .insert({
        user_id: userId,
        academic_year: YEAR,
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

  /** People who report to the signed-in HOD (their team) or Principal (all staff and HODs), with progress. */
  async listReviewees() {
    const me = await currentUserId();
    const [profiles, entries] = await Promise.all([
      supabase
        .from("staff_profiles")
        .select("id, staff_id, name, designation, department")
        .in("role", ["staff", "hod"])
        .neq("id", me)
        .order("name"),
      supabase
        .from("appraisal_entries")
        .select("user_id, goal_setting, achievement_score, achievement_text, hod_score, principal_score")
        .eq("academic_year", YEAR)
    ]);
    if (profiles.error) throw apiError("Unable to load faculty.", profiles.error);
    if (entries.error) throw apiError("Unable to load faculty progress.", entries.error);

    const stats = new Map();
    for (const row of entries.data || []) {
      const s = stats.get(row.user_id) || { goals: 0, achievements: 0, hod: 0, principal: 0 };
      if (row.goal_setting != null) s.goals += 1;
      if (row.achievement_score != null || (row.achievement_text || "").trim() !== "") s.achievements += 1;
      if (row.hod_score != null) s.hod += 1;
      if (row.principal_score != null) s.principal += 1;
      stats.set(row.user_id, s);
    }
    return (profiles.data || []).map((p) => ({
      userId: p.id,
      id: p.staff_id,
      name: p.name,
      designation: p.designation,
      department: p.department,
      totalItems: ITEM_IDS.length,
      ...(stats.get(p.id) || { goals: 0, achievements: 0, hod: 0, principal: 0 })
    }));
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
