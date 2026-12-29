import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import AppraisalWorkspace from "../components/AppraisalWorkspace";
import PageLoader from "../components/PageLoader";
import { Api } from "../lib/api";
import { isCustomRole } from "../lib/config";
import CustomAppraisal from "./CustomAppraisal";

export default function ReviewDetail({ admin = false }) {
  const { userId } = useParams();
  const [subject, setSubject] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setSubject(null);
    setError("");
    Api.getEmployee(userId)
      .then((profile) => active && setSubject(profile))
      .catch(() => active && setError("This faculty member could not be found, or you do not have access."));
    return () => {
      active = false;
    };
  }, [userId]);

  if (error) return <p className="form-error">{error}</p>;
  if (!subject) return <PageLoader label="Loading faculty appraisal" />;
  const backLink = admin ? { to: "/admin/staff", label: "All staff" } : { to: "/review", label: "All faculty" };
  if (isCustomRole(subject.role)) {
    return <CustomAppraisal key={subject.userId} subject={subject} backLink={backLink} />;
  }
  return (
    <AppraisalWorkspace
      key={subject.userId}
      subject={subject}
      basePath={admin ? `/admin/view/${userId}` : `/review/${userId}`}
      backLink={backLink}
    />
  );
}
