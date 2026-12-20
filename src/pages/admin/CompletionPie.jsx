import { useRef, useState } from "react";
import Modal from "../../components/Modal";
import { completionSlices } from "../../lib/reports";

const SIZE = 220;
const R = 100;
const C = SIZE / 2;

const percent = (count, total) => (total ? Math.round((count / total) * 100) : 0);

function arc(start, end) {
  const point = (angle) => [C + R * Math.sin(angle), C - R * Math.cos(angle)];
  const [x1, y1] = point(start);
  const [x2, y2] = point(end);
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${C} ${C} L ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2} Z`;
}

/** Overall completion pie: hover a slice for the department counts, click it for the names. */
export default function CompletionPie({ people }) {
  const [department, setDepartment] = useState("all");
  const allSlices = completionSlices(people);
  const departments = Array.from(
    new Set(allSlices.flatMap((s) => s.departments.map((d) => d.name)))
  ).sort((a, b) => a.localeCompare(b));

  const activeDept = departments.includes(department) ? department : "all";
  const filtered = activeDept === "all" ? people : people.filter((p) => (p.department || "Unassigned") === activeDept);
  const slices = activeDept === "all" ? allSlices : completionSlices(filtered);
  const total = slices[0]?.total || 0;
  const box = useRef(null);
  const [hover, setHover] = useState(null); // { key, x, y }
  const [open, setOpen] = useState(null);

  const hovered = slices.find((s) => s.key === hover?.key);
  const opened = slices.find((s) => s.key === open);
  const heading = activeDept === "all" ? "Overall completion" : `${activeDept} completion`;

  function track(key) {
    return (event) => {
      const rect = box.current.getBoundingClientRect();
      setHover({ key, x: event.clientX - rect.left, y: event.clientY - rect.top });
    };
  }

  function focus(key) {
    return () => setHover({ key, x: SIZE * 0.75, y: SIZE / 2 });
  }

  let angle = 0;
  const shapes = slices
    .filter((s) => s.count > 0)
    .map((s) => {
      const sweep = (s.count / total) * Math.PI * 2;
      const shape = { slice: s, start: angle, end: angle + sweep };
      angle += sweep;
      return shape;
    });

  return (
    <section className="panel" aria-label={heading}>
      <div className="pie-header">
        <h2 className="section-title">{heading}</h2>
        {departments.length > 0 ? (
          <label className="pie-filter">
            <span className="sr-only">Filter by department</span>
            <select
              value={activeDept}
              onChange={(e) => {
                setDepartment(e.target.value);
                setHover(null);
                setOpen(null);
              }}
            >
              <option value="all">All departments (Overall)</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {total === 0 ? (
        <p className="null-copy">No appraisals yet.</p>
      ) : (
        <div className="pie-layout">
          <div className="pie-box" ref={box} onMouseLeave={() => setHover(null)}>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} role="img" aria-label={heading}>
              {shapes.map(({ slice, start, end }) => {
                const props = {
                  className: `pie-slice pie-${slice.key}${hover?.key === slice.key ? " is-hover" : ""}`,
                  tabIndex: 0,
                  role: "button",
                  "aria-label": `${slice.label}: ${slice.count} of ${total}`,
                  onMouseMove: track(slice.key),
                  onFocus: focus(slice.key),
                  onBlur: () => setHover(null),
                  onClick: () => setOpen(slice.key),
                  onKeyDown: (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setOpen(slice.key);
                    }
                  }
                };
                return end - start >= Math.PI * 2 - 1e-6 ? (
                  <circle key={slice.key} cx={C} cy={C} r={R} {...props} />
                ) : (
                  <path key={slice.key} d={arc(start, end)} {...props} />
                );
              })}
            </svg>

            {hovered ? (
              <div
                className="pie-tip"
                style={{ left: hover.x, top: hover.y }}
                role="tooltip"
              >
                <p className="pie-tip-title">
                  <span className={`chart-swatch pie-${hovered.key}`} aria-hidden="true" />
                  {hovered.label}
                </p>
                <p className="pie-tip-count">
                  {hovered.count} of {total} faculty · {percent(hovered.count, total)}%
                </p>
                <ul>
                  {hovered.departments.map((d) => (
                    <li key={d.name}>
                      <span>{d.name}</span>
                      <strong>{d.people.length}</strong>
                    </li>
                  ))}
                </ul>
                <p className="pie-tip-hint">Click to see the names</p>
              </div>
            ) : null}
          </div>

          <ul className="pie-legend">
            {slices.map((s) => (
              <li key={s.key}>
                <button type="button" onClick={() => setOpen(s.key)} disabled={s.count === 0}>
                  <span className={`chart-swatch pie-${s.key}`} aria-hidden="true" />
                  <span className="pie-legend-label">{s.label}</span>
                  <strong>{s.count}</strong>
                  <span className="admin-sub">{percent(s.count, total)}%</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Modal
        open={Boolean(opened)}
        title={opened ? `${opened.label} · ${opened.count} of ${total}` : ""}
        onClose={() => setOpen(null)}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setOpen(null)}>
            Close
          </button>
        }
      >
        {opened ? (
          <div className="pie-names">
            {opened.departments.map((d) => (
              <section key={d.name}>
                <h3>
                  {d.name} <span>{d.people.length}</span>
                </h3>
                <ul>
                  {d.people.map((p) => (
                    <li key={p.userId}>
                      <strong>{p.name}</strong>
                      <span className="admin-sub">
                        {p.staffId} · {p.designation}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
