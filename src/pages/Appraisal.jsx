import AppraisalWorkspace from "../components/AppraisalWorkspace";
import { useAuth } from "../context/AuthContext";

export default function Appraisal() {
  const { employee } = useAuth();
  return <AppraisalWorkspace subject={employee} basePath="/appraisal" />;
}
