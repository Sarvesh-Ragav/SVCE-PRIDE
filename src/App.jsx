import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import PageLoader from "./components/PageLoader";
import Shell from "./components/Shell";
import { AuthProvider } from "./context/AuthContext";

const Login = lazy(() => import("./pages/Login"));
const Home = lazy(() => import("./pages/Home"));
const Appraisal = lazy(() => import("./pages/Appraisal"));
const Reports = lazy(() => import("./pages/Reports"));

function RouteFallback() {
  const location = useLocation();
  const label =
    location.pathname === "/appraisal"
      ? "Loading appraisal"
      : location.pathname === "/reports"
        ? "Loading reports"
        : "Loading";
  return <PageLoader label={label} />;
}

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<Shell />}>
            <Route path="/home" element={<Home />} />
            <Route path="/appraisal" element={<Appraisal />} />
            <Route path="/reports" element={<Reports />} />
          </Route>
          <Route path="/" element={<Navigate to="/home" replace />} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
