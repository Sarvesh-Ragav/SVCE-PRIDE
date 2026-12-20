import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import PageLoader from "../components/PageLoader";
import { Api } from "../lib/api";
import { CONFIG } from "../lib/config";

export default function Login() {
  const { login, isAuthenticated, booting } = useAuth();
  const navigate = useNavigate();
  const [staffId, setStaffId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [year, setYear] = useState(CONFIG.academicYear);

  useEffect(() => {
    if (!booting && isAuthenticated) navigate("/home", { replace: true });
  }, [booting, isAuthenticated, navigate]);

  useEffect(() => {
    let active = true;
    Api.refreshSettings().then((value) => active && setYear(value), () => {});
    return () => {
      active = false;
    };
  }, []);

  if (booting) return <PageLoader label="Checking session" />;
  if (isAuthenticated) return <PageLoader label="Opening portal" />;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!staffId.trim() || !password) {
      setError("Enter your Staff ID and password.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await login(staffId.trim(), password);
      navigate("/home", { replace: true });
    } catch (err) {
      setError(err.message || "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setStaffId("");
    setPassword("");
    setShowPassword(false);
    setError("");
  }

  return (
    <div className="login-body">
      <motion.main
        className="login-card"
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.img
          className="login-logo"
          src="/assets/svce-logo.png"
          alt="SVCE logo"
          width="88"
          height="88"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1, duration: 0.35 }}
        />
        <p className="login-college">Sri Venkateswara College of Engineering</p>
        <p className="login-place">Sriperumbudur, Tamil Nadu</p>
        <div className="rule" aria-hidden="true" />
        <h1 className="login-title">SVCE PRIDE</h1>
        <p className="pride-full">
          <span>P</span>erformance <span>R</span>ecognition for <span>I</span>nstitutional{" "}
          <span>D</span>evelopment and <span>E</span>xcellence
        </p>
        <p className="login-year">Academic Year {year}</p>

        <form className="login-form" onSubmit={handleSubmit} onReset={handleReset} noValidate>
          <div className="field">
            <label htmlFor="staff-id">Username / Staff ID</label>
            <input
              id="staff-id"
              name="staffId"
              type="text"
              autoComplete="username"
              value={staffId}
              onChange={(event) => setStaffId(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="password-wrap">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                className="password-toggle"
                aria-controls="password"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="login-actions">
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Signing in…" : "Login"}
            </button>
            <button type="reset" className="btn btn-outline" disabled={submitting}>
              Reset
            </button>
          </div>
        </form>
      </motion.main>
    </div>
  );
}
