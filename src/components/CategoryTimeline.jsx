import { useEffect, useRef } from "react";
import { NavLink } from "react-router-dom";
import { CATEGORIES } from "../lib/config";
import CheckIcon from "./CheckIcon";
import { categoryStatus } from "../lib/progress";

export default function CategoryTimeline({ basePath, entries, field, active }) {
  const listRef = useRef(null);

  useEffect(() => {
    const el = listRef.current?.querySelector("[aria-current='step']");
    el?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [active]);

  return (
    <nav className="cat-timeline" aria-label="Appraisal categories">
      <ol ref={listRef}>
        {CATEGORIES.map((category) => {
          const status = categoryStatus(category, entries, field);
          return (
            <li key={category.code} className={`cat-step is-${status.state}`}>
              <NavLink
                to={`${basePath}/${category.code}`}
                aria-current={active === category.code ? "step" : undefined}
                className={active === category.code ? "is-active" : undefined}
                title={`${category.name} (${status.filled}/${status.total})`}
              >
                <span className="cat-dot">{status.state === "done" ? <CheckIcon /> : category.code}</span>
                <span className="cat-name">{category.name}</span>
              </NavLink>
            </li>
          );
        })}
        <li className="cat-step cat-step-summary">
          <NavLink
            to={`${basePath}/summary`}
            aria-current={active === "summary" ? "step" : undefined}
            className={active === "summary" ? "is-active" : undefined}
          >
            <span className="cat-dot">Σ</span>
            <span className="cat-name">Summary</span>
          </NavLink>
        </li>
      </ol>
    </nav>
  );
}
