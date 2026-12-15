import { CONFIG } from "./config";
import { supabase } from "./supabase";

function apiError(fallback, error) {
  const message = error?.message || fallback;
  if (/invalid login credentials/i.test(message)) {
    return new Error("Invalid Staff ID or password.");
  }
  return new Error(message || fallback);
}

function toEmployee(row) {
  return {
    name: row.name,
    id: row.staff_id,
    designation: row.designation,
    department: row.department,
    email: row.email,
    academicYear: CONFIG.academicYear
  };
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

    const { data: profile, error: profileError } = await supabase
      .from("staff_profiles")
      .select("staff_id")
      .eq("id", data.user.id)
      .single();
    if (profileError) throw apiError("Staff record not found.", profileError);
    return { staffId: profile.staff_id };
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

  async getEmployee() {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError) throw apiError("Not signed in.", authError);
    if (!authData.user) throw new Error("Not signed in.");

    const { data, error } = await supabase
      .from("staff_profiles")
      .select("staff_id, name, designation, department, email")
      .eq("id", authData.user.id)
      .single();
    if (error) throw apiError("Staff record not found.", error);
    return toEmployee(data);
  },

  async getDeadlines() {
    const { data, error } = await supabase
      .from("deadlines")
      .select("goal_setting, goal_achievement")
      .eq("academic_year", CONFIG.academicYear)
      .maybeSingle();
    if (error) throw apiError("Unable to load deadlines.", error);
    if (!data) return { goalSetting: "—", goalAchievement: "—" };
    return {
      goalSetting: data.goal_setting,
      goalAchievement: data.goal_achievement
    };
  },

  async getAppraisal(academicYear = CONFIG.academicYear) {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return null;

    const { data, error } = await supabase
      .from("appraisals")
      .select("payload, status, submitted_at")
      .eq("user_id", authData.user.id)
      .eq("academic_year", academicYear)
      .maybeSingle();
    if (error) throw apiError("Unable to load appraisal.", error);
    return data || null;
  },

  async submitAppraisal(submission) {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError) throw apiError("Not signed in.", authError);
    if (!authData.user) throw new Error("Not signed in.");

    const { data, error } = await supabase
      .from("appraisals")
      .upsert(
        {
          user_id: authData.user.id,
          academic_year: submission.academicYear,
          status: "submitted",
          payload: submission,
          submitted_at: submission.submittedAt
        },
        { onConflict: "user_id,academic_year" }
      )
      .select("id, submitted_at")
      .single();
    if (error) throw apiError("Unable to save appraisal.", error);
    return { saved: true, id: data.id, submittedAt: data.submitted_at, submission };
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
