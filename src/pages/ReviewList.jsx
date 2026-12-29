import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageLoader from "../components/PageLoader";
import { useAuth } from "../context/AuthContext";
import { Api } from "../lib/api";
import { getPhases } from "../lib/phases";

const STAGES = [
  { key: "goal_setting", phase: "goalSetting", label: "Goal Setting" },
  { key: "mid_course", phase: "midCourse", label: "Mid-Course Review" },
  { key: "achievement", phase: "achievement", label: "Goal Achievement" },
  { key: "hod_review", phase: "hodReview", label: "Final HOD Review" },
  { key: "principal_review", phase: "principalReview", label: "Final Principal Review" }
];

function Meter({ label, value, total }) {
  const percent = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="meter">
      <div className="meter-row">
        <span>{label}</span>
        <strong>
          {value}/{total}
        </strong>
      </div>
      <div className="meter-bar" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export default function ReviewList() {
  const { employee } = useAuth();
  const [faculty, setFaculty] = useState(null);
  const [phases, setPhases] = useState(null);
  const [reviewed, setReviewed] = useState({});
  const [stage, setStage] = useState("goal_setting");
  const [selected, setSelected] = useState(() => new Set());
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([Api.listReviewees(), Api.getDeadlines(), Api.listStageReviews()])
      .then(([list, deadlines, stageMap]) => {
        if (!active) return;
        setFaculty(list);
        setPhases(getPhases(deadlines));
        setReviewed(stageMap);
      })
      .catch((err) => active && setError(err.message || "Unable to load faculty."));
    return () => {
      active = false;
    };
  }, []);

  if (error) return <p className="form-error">{error}</p>;
  if (!faculty) return <PageLoader label="Loading faculty" />;

  const scoreKey = employee.role === "hod" ? "hod" : "principal";
  const scoreLabel = employee.role === "hod" ? "HOD scored" : "Principal scored";
  const scope = employee.role === "hod" ? "Your team" : "All staff and HODs";
  const visibleStages = STAGES.filter((s) =>
    employee.role === "hod" ? s.key !== "principal_review" : s.key !== "hod_review"
  );
  const stageInfo = visibleStages.find((s) => s.key === stage) || visibleStages[0];
  const canBulkReview = stage === "goal_setting" || stage === "mid_course" || stage === "achievement";
  const stageReviewed = reviewed[stage] || new Set();
  const allSelected = faculty.length > 0 && faculty.every((p) => selected.has(p.userId));

  function switchStage(next) {
    setStage(next);
    setSelected(new Set());
    setNotice("");
  }

  function toggleOne(userId) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  function toggleAll() {
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(faculty.map((p) => p.userId)));
    }
  }

  async function reviewSelected() {
    if (!selected.size) return;
    setSaving(true);
    setNotice("");
    try {
      const ids = [...selected];
      await Api.markStageReviewed(stage, ids);
      setReviewed((prev) => {
        const nextSet = new Set(prev[stage] || []);
        for (const id of ids) nextSet.add(id);
        return { ...prev, [stage]: nextSet };
      });
      setSelected(new Set());
      setNotice(`Reviewed ${ids.length} faculty member${ids.length === 1 ? "" : "s"} for ${stageInfo.label}.`);
    } catch (err) {
      setNotice(err.message || "Unable to save review.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <h1 className="page-title">Faculty Reviews</h1>
      <p className="workspace-meta">
        {scope} · {faculty.length} faculty member{faculty.length === 1 ? "" : "s"} · {stageInfo.label}:{" "}
        {phases[stageInfo.phase].hint}
      </p>

      <div className="review-stage-tabs" role="tablist" aria-label="Process stage">
        {visibleStages.map((s) => (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={stage === s.key}
            className={`review-stage-tab${stage === s.key ? " is-active" : ""}`}
            onClick={() => switchStage(s.key)}
          >
            {s.label}
          </button>
        ))}
      </div>

      {faculty.length === 0 ? (
        <section className="panel">
          <p className="null-copy">No faculty members are assigned to you yet.</p>
        </section>
      ) : (
        <>
          {canBulkReview ? (
            <div className="review-bulk-bar panel">
              <label className="review-select-all">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} />
                <span>Select all ({faculty.length})</span>
              </label>
              <div className="review-bulk-actions">
                {notice ? <span className="review-bulk-notice">{notice}</span> : null}
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={saving || selected.size === 0}
                  onClick={reviewSelected}
                >
                  {saving
                    ? "Reviewing…"
                    : `Review ${selected.size === faculty.length ? "all" : "selected"} (${selected.size})`}
                </button>
              </div>
            </div>
          ) : null}

          <ul className="review-list">
            {faculty.map((person, index) => {
              const isReviewed = canBulkReview && stageReviewed.has(person.userId);
              const isChecked = canBulkReview && selected.has(person.userId);
              return (
                <motion.li
                  key={person.userId}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index, 8) * 0.03, duration: 0.25 }}
                >
                  <div className={`review-card panel${isChecked ? " is-selected" : ""}`}>
                    {canBulkReview ? (
                      <label className="review-check" aria-label={`Select ${person.name}`}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleOne(person.userId)}
                        />
                      </label>
                    ) : null}
                    <Link className="review-card-link" to={person.custom ? `/review/${person.userId}` : `/review/${person.userId}/A`}>
                      <div className="review-card-who">
                        <h2>
                          {person.name}
                          {isReviewed ? <span className="status-pill status-pill-success">Reviewed</span> : null}
                        </h2>
                        <p>
                          {person.id} · {person.designation}
                        </p>
                        <p>{person.department}</p>
                      </div>
                      <div className="review-card-meters">
                        <Meter
                          label={person.custom ? "Max marks" : "Goals set"}
                          value={person.goals}
                          total={person.totalItems}
                        />
                        <Meter
                          label={person.custom ? "Self score" : "Achievements"}
                          value={person.achievements}
                          total={person.totalItems}
                        />
                        {person.custom && !person.hodApplies && scoreKey === "hod" ? null : (
                          <Meter
                            label={scoreLabel}
                            value={person.custom && !person.hodApplies ? person.principal : person[scoreKey]}
                            total={person.totalItems}
                          />
                        )}
                      </div>
                      <span className="review-card-open">Open</span>
                    </Link>
                  </div>
                </motion.li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
