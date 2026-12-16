// Phase windows come from the `deadlines` table. Dates are inclusive and evaluated in IST,
// matching the database rules that actually enforce them.

export function todayIST() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export function formatDate(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  });
}

function phase(label, opens, closes, today) {
  if (!opens || !closes) {
    return { label, state: "unset", opens, closes, hint: "Dates not set" };
  }
  let state = "open";
  if (today < opens) state = "upcoming";
  else if (today > closes) state = "closed";
  const hint =
    state === "open"
      ? `Open until ${formatDate(closes)}`
      : state === "upcoming"
        ? `Opens ${formatDate(opens)}`
        : `Closed on ${formatDate(closes)}`;
  return { label, state, opens, closes, hint };
}

export function getPhases(deadlines, today = todayIST()) {
  const d = deadlines || {};
  return {
    goalSetting: phase("Goal Setting", d.goalSettingOpens, d.goalSettingCloses, today),
    achievement: phase("Goal Achievement", d.achievementOpens, d.achievementCloses, today),
    review: phase("HOD & Principal Review", d.reviewOpens, d.reviewCloses, today)
  };
}

/**
 * Which of the four columns the viewer can edit right now, and a short note for locked ones.
 * `isSelf` is true when staff are looking at their own appraisal.
 */
export function getAccess(viewerRole, isSelf, phases) {
  const staffEdit = viewerRole === "staff" && isSelf;
  const gate = (allowed, phaseInfo, otherwise) =>
    allowed
      ? phaseInfo.state === "open"
        ? { editable: true, note: phaseInfo.hint }
        : { editable: false, note: phaseInfo.hint }
      : { editable: false, note: otherwise };

  return {
    goalSetting: gate(staffEdit, phases.goalSetting, "Set by the faculty member"),
    achievement: gate(staffEdit, phases.achievement, "Entered by the faculty member"),
    hodScore: gate(viewerRole === "hod", phases.review, "Entered by the HOD"),
    principalScore: gate(viewerRole === "principal", phases.review, "Entered by the Principal")
  };
}

export function editableFields(access) {
  const fields = [];
  if (access.goalSetting.editable) fields.push("goalSetting");
  if (access.achievement.editable) fields.push("goalAchievement", "achievementText");
  if (access.hodScore.editable) fields.push("hodScore");
  if (access.principalScore.editable) fields.push("principalScore");
  return fields;
}
