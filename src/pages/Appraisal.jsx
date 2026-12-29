import AppraisalWorkspace from "../components/AppraisalWorkspace";
import { useAuth } from "../context/AuthContext";
import { isCustomRole } from "../lib/config";
import CustomAppraisal from "./CustomAppraisal";

export default function Appraisal() {
  const { employee } = useAuth();
  if (isCustomRole(employee.role)) return <CustomAppraisal subject={employee} />;
  return <AppraisalWorkspace subject={employee} basePath="/appraisal" />;
}
