import { COLUMNS } from "../../lib/config";
import { areaAverages, departmentAverages, headAverages, stageProgress } from "../../lib/reports";

const number = (value) => value.toLocaleString("en-IN", { maximumFractionDigits: 2 });

/** Round the top of the axis up to a tidy number and pick evenly spaced ticks. */
function axis(max) {
  if (max <= 0) return { top: 4, ticks: [0, 1, 2, 3, 4] };
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough);
  const top = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return { top, ticks };
}

function Legend() {
  return (
    <ul className="chart-legend" aria-label="Legend">
      {COLUMNS.map((column, i) => (
        <li key={column.key}>
          <span className={`chart-swatch series-${i}`} aria-hidden="true" />
          {column.label}
        </li>
      ))}
    </ul>
  );
}

/** Vertical bars, one cluster per group and one bar per stage. */
function GroupedBars({ groups, unit }) {
  const max = Math.max(0, ...groups.flatMap((g) => g.values));
  const { top, ticks } = axis(max);
  const empty = max === 0;
  return (
    <div className="chart-scroll">
      <div className="bars" style={{ "--groups": groups.length }}>
        <div className="bars-axis" aria-hidden="true">
          {ticks
            .slice()
            .reverse()
            .map((tick) => (
              <span key={tick}>{number(tick)}</span>
            ))}
        </div>
        <div className="bars-plot">
          <div className="bars-grid" aria-hidden="true">
            {ticks.map((tick) => (
              <span key={tick} style={{ bottom: `${(tick / top) * 100}%` }} />
            ))}
          </div>
          {groups.map((group) => (
            <div key={group.label} className="bars-group">
              <div className="bars-set">
                {group.values.map((value, i) => (
                  <span
                    key={COLUMNS[i].key}
                    className={`bar series-${i}`}
                    style={{ height: `${(value / top) * 100}%` }}
                    title={`${group.label} - ${COLUMNS[i].label}: ${number(value)} ${unit}`}
                  />
                ))}
              </div>
              <p className="bars-label">{group.label}</p>
            </div>
          ))}
        </div>
      </div>
      {empty ? <p className="chart-empty">No scores entered yet.</p> : null}
    </div>
  );
}

/** One horizontal bar per stage, split into complete, in progress and not started. */
function ProgressBars({ rows }) {
  return (
    <>
      <ul className="chart-legend" aria-label="Legend">
        <li>
          <span className="chart-swatch status-complete" aria-hidden="true" />
          Complete
        </li>
        <li>
          <span className="chart-swatch status-partial" aria-hidden="true" />
          In progress
        </li>
        <li>
          <span className="chart-swatch status-none" aria-hidden="true" />
          Not started
        </li>
      </ul>
      <ul className="stack-list">
        {rows.map((row) => {
          const total = row.complete + row.partial + row.none;
          const part = (n) => (total ? (n / total) * 100 : 0);
          return (
            <li key={row.label} className="stack-row">
              <p className="stack-label">
                {row.label}
                <span>
                  {row.complete} of {total} complete
                </span>
              </p>
              <div
                className="stack-bar"
                role="img"
                aria-label={`${row.label}: ${row.complete} complete, ${row.partial} in progress, ${row.none} not started`}
              >
                {total === 0 ? <span className="status-none" style={{ width: "100%" }} /> : null}
                {row.complete ? (
                  <span className="status-complete" style={{ width: `${part(row.complete)}%` }}>
                    {row.complete}
                  </span>
                ) : null}
                {row.partial ? (
                  <span className="status-partial" style={{ width: `${part(row.partial)}%` }}>
                    {row.partial}
                  </span>
                ) : null}
                {row.none ? (
                  <span className="status-none" style={{ width: `${part(row.none)}%` }}>
                    {row.none}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function Charts({ people }) {
  const appraised = people.filter((p) => p.appraised);
  if (appraised.length === 0) return null;
  const departments = departmentAverages(people);

  return (
    <div className="chart-grid">
      <section className="panel chart-card" aria-label="Stage progress">
        <h3 className="chart-title">Progress by stage</h3>
        <p className="chart-note">People who have completed, started or not begun each stage.</p>
        <ProgressBars rows={stageProgress(people)} />
      </section>

      <section className="panel chart-card chart-wide" aria-label="Average score by head">
        <h3 className="chart-title">Average score by head</h3>
        <p className="chart-note">Average points per head, over the people who have entered scores for that stage.</p>
        <Legend />
        <GroupedBars groups={headAverages(people)} unit="points" />
      </section>

      <section className="panel chart-card chart-wide" aria-label="Average score by area">
        <h3 className="chart-title">Average score by area</h3>
        <p className="chart-note">Teaching, Research and Admin points, over the people who have entered scores for that stage.</p>
        <Legend />
        <GroupedBars groups={areaAverages(people)} unit="points" />
      </section>

      {departments.length > 1 ? (
        <section className="panel chart-card chart-wide" aria-label="Average total by department">
          <h3 className="chart-title">Average total by department</h3>
          <p className="chart-note">Average of each person's overall total at every stage.</p>
          <Legend />
          <GroupedBars groups={departments} unit="points" />
        </section>
      ) : null}
    </div>
  );
}
