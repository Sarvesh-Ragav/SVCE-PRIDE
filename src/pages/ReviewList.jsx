import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageLoader from "../components/PageLoader";
import { useAuth } from "../context/AuthContext";
import { Api } from "../lib/api";
import { getPhases } from "../lib/phases";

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
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([Api.listReviewees(), Api.getDeadlines()])
      .then(([list, deadlines]) => {
        if (!active) return;
        setFaculty(list);
        setPhases(getPhases(deadlines));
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

  return (
    <>
      <h1 className="page-title">Faculty Reviews</h1>
      <p className="workspace-meta">
        {scope} · {faculty.length} faculty member{faculty.length === 1 ? "" : "s"} · Review window:{" "}
        {(employee.role === "hod" ? phases.hodReview : phases.principalReview).hint}
      </p>

      {faculty.length === 0 ? (
        <section className="panel">
          <p className="null-copy">No faculty members are assigned to you yet.</p>
        </section>
      ) : (
        <ul className="review-list">
          {faculty.map((person, index) => (
            <motion.li
              key={person.userId}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(index, 8) * 0.03, duration: 0.25 }}
            >
              <Link className="review-card panel" to={`/review/${person.userId}/A`}>
                <div className="review-card-who">
                  <h2>{person.name}</h2>
                  <p>
                    {person.id} · {person.designation}
                  </p>
                  <p>{person.department}</p>
                </div>
                <div className="review-card-meters">
                  <Meter label="Goals set" value={person.goals} total={person.totalItems} />
                  <Meter label="Achievements" value={person.achievements} total={person.totalItems} />
                  <Meter label={scoreLabel} value={person[scoreKey]} total={person.totalItems} />
                </div>
                <span className="review-card-open">Open</span>
              </Link>
            </motion.li>
          ))}
        </ul>
      )}
    </>
  );
}
