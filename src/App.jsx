import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import PageLoader from "./components/PageLoader";
import Shell from "./components/Shell";
import { AuthProvider, useAuth } from "./context/AuthContext";

const Login = lazy(() => import("./pages/Login"));
const Home = lazy(() => import("./pages/Home"));
const Appraisal = lazy(() => import("./pages/Appraisal"));
const Reports = lazy(() => import("./pages/Reports"));
const ReviewList = lazy(() => import("./pages/ReviewList"));
const ReviewDetail = lazy(() => import("./pages/ReviewDetail"));
const Admin = lazy(() => import("./pages/Admin"));

function RouteFallback() {
  const { pathname } = useLocation();
  const label = pathname.startsWith("/appraisal")
    ? "Loading appraisal"
    : pathname.startsWith("/review")
      ? "Loading reviews"
    : pathname.startsWith("/admin")
      ? "Loading HR dashboard"
      : pathname === "/reports"
        ? "Loading reports"
        : "Loading";
  return <PageLoader label={label} />;
}

/** Only render children for the listed roles; everyone else goes back to the dashboard. */
function RoleGate({ allow, children }) {
  const { employee } = useAuth();
  if (!employee || !allow.includes(employee.role)) return <Navigate to="/home" replace />;
  return children;
}

const STAFF = ["staff"];
const OWN_APPRAISAL = ["staff", "non_teaching", "non_academic"];
const REVIEWERS = ["hod", "principal"];
const HR = ["hr"];

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<Shell />}>
            <Route path="/home" element={<Home />} />
            <Route
              path="/appraisal/:cat?"
              element={
                <RoleGate allow={OWN_APPRAISAL}>
                  <Appraisal />
                </RoleGate>
              }
            />
            <Route
              path="/reports"
              element={
                <RoleGate allow={STAFF}>
                  <Reports />
                </RoleGate>
              }
            />
            <Route
              path="/review"
              element={
                <RoleGate allow={REVIEWERS}>
                  <ReviewList />
                </RoleGate>
              }
            />
            <Route
              path="/review/:userId/:cat?"
              element={
                <RoleGate allow={REVIEWERS}>
                  <ReviewDetail />
                </RoleGate>
              }
            />
            <Route
              path="/admin/view/:userId/:cat?"
              element={
                <RoleGate allow={HR}>
                  <ReviewDetail admin />
                </RoleGate>
              }
            />
            <Route
              path="/admin/:tab?"
              element={
                <RoleGate allow={HR}>
                  <Admin />
                </RoleGate>
              }
            />
          </Route>
          <Route path="/" element={<Navigate to="/home" replace />} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
