import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { CONFIG } from "../lib/config";
import { flushPendingSaves } from "../lib/pendingSaves";
import GuidelinesLink from "./GuidelinesLink";
import PageLoader from "./PageLoader";

const prefetchRoute = {
  "/home": () => import("../pages/Home.jsx"),
  "/appraisal": () => import("../pages/Appraisal.jsx"),
  "/review": () => import("../pages/ReviewList.jsx"),
  "/reports": () => import("../pages/Reports.jsx")
};

function MenuLink({ to, children, end, onNavigate }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `drawer-link${isActive ? " is-active" : ""}`}
      onMouseEnter={() => {
        const load = prefetchRoute[to];
        if (load) void load();
      }}
      onClick={onNavigate}
    >
      {children}
    </NavLink>
  );
}

function initialsFromName(name) {
  const parts = String(name || "")
    .replace(/^Dr\.\s*/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "SV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Shell() {
  const { employee, logout, booting, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const initials = useMemo(() => initialsFromName(employee?.name), [employee?.name]);

  useEffect(() => {
    if (!booting && !isAuthenticated) navigate("/login", { replace: true });
  }, [booting, isAuthenticated, navigate]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  if (booting || !employee) {
    return <PageLoader label="Preparing your workspace" />;
  }

  async function handleLogout() {
    setDrawerOpen(false);
    // Save anything pending, but never let a slow or failed save stop the user from logging out.
    await Promise.race([
      flushPendingSaves().catch(() => false),
      new Promise((resolve) => window.setTimeout(resolve, 4000))
    ]);
    await logout();
    startTransition(() => navigate("/login", { replace: true }));
  }

  const closeDrawer = () => setDrawerOpen(false);
  const isHr = employee.role === "hr";
  const hasOwnAppraisal = employee.role === "staff" || employee.role === "hod";
  const canReview = employee.role === "hod" || employee.role === "principal";
  const shortRole =
    employee.role === "hod"
      ? `HOD · ${employee.department}`
      : employee.role === "principal"
        ? "Principal"
        : isHr
          ? "Human Resources"
        : `${employee.designation} · ${employee.department}`;
  // Keep one page instance per section so per-category screens share unsaved edits.
  const sectionKey = location.pathname.split("/")[1] || "home";

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container header-inner header-inner-compact">
          <div className="header-lead">
            <button
              type="button"
              className="burger-btn"
              aria-label={drawerOpen ? "Close menu" : "Open menu"}
              aria-expanded={drawerOpen}
              aria-controls="app-drawer"
              onClick={() => setDrawerOpen((open) => !open)}
            >
              <span className={`burger-icon${drawerOpen ? " is-open" : ""}`} aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </button>
            <Link className="brand" to="/home">
              <img src="/assets/svce-icon.png" alt="SVCE logo" width="42" height="42" />
              <span className="brand-text">
                <span className="brand-name">
                  <span className="brand-full">Sri Venkateswara College of Engineering</span>
                  <span className="brand-short">SVCE PRIDE</span>
                </span>
                <span className="brand-sub">Academic Year {CONFIG.academicYear}</span>
              </span>
            </Link>
          </div>
          <div className="header-user">
            <span className="user-avatar" aria-hidden={!employee.photoUrl}>
              {employee.photoUrl ? (
                <img src={employee.photoUrl} alt={employee.name} />
              ) : (
                initials
              )}
            </span>
            <span className="user-info">
              <span className="user-name">{employee.name}</span>
              <span className="user-meta">{shortRole}</span>
            </span>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {drawerOpen ? (
          <>
            <motion.button
              type="button"
              className="drawer-backdrop"
              aria-label="Close menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={closeDrawer}
            />
            <motion.aside
              id="app-drawer"
              className="app-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Main menu"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="drawer-head">
                <p className="drawer-kicker">SVCE PRIDE</p>
                <p className="drawer-user">{employee.name}</p>
                <p className="drawer-meta">{employee.designation}</p>
              </div>

              <nav className="drawer-nav" aria-label="Main">
                <p className="drawer-section">Navigate</p>
                {isHr ? (
                  <>
                    <MenuLink to="/admin" end onNavigate={closeDrawer}>
                      HR Dashboard
                    </MenuLink>
                    <MenuLink to="/admin/staff" onNavigate={closeDrawer}>
                      Staff
                    </MenuLink>
                    <MenuLink to="/admin/deadlines" onNavigate={closeDrawer}>
                      Deadlines
                    </MenuLink>
                    <MenuLink to="/admin/reports" onNavigate={closeDrawer}>
                      Reports
                    </MenuLink>
                  </>
                ) : (
                  <MenuLink to="/home" end onNavigate={closeDrawer}>
                    Dashboard
                  </MenuLink>
                )}
                {hasOwnAppraisal ? (
                  <MenuLink to="/appraisal" onNavigate={closeDrawer}>
                    Self Appraisal
                  </MenuLink>
                ) : null}
                {canReview ? (
                  <MenuLink to="/review" onNavigate={closeDrawer}>
                    Faculty Reviews
                  </MenuLink>
                ) : null}
                {hasOwnAppraisal ? (
                  <MenuLink to="/reports" onNavigate={closeDrawer}>
                    Past Reports
                  </MenuLink>
                ) : null}
                <GuidelinesLink className="drawer-link" onClick={closeDrawer}>
                  Guidelines
                </GuidelinesLink>
              </nav>

              <div className="drawer-foot">
                <button type="button" className="btn btn-outline drawer-logout" onClick={handleLogout}>
                  Logout
                </button>
              </div>
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        <motion.main
          key={sectionKey}
          className="container main"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          {pending ? <div className="route-pending" aria-hidden="true" /> : null}
          <Outlet />
        </motion.main>
      </AnimatePresence>
    </div>
  );
}
