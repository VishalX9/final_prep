import React from "react";
import { Check, Flag } from "lucide-react";
import type { Catalog } from "./main";
import "./roadmap.css";

// The connectors share the same three-column grid as the topic cards.
function Branch({ above, below }: { above: number; below: number }) {
  const centers = (n: number) =>
    Array.from({ length: n }, (_, i) => 150 + (i - (n - 1) / 2) * 100);
  const ends = [...centers(above), ...centers(below)];
  const left = Math.min(...ends),
    right = Math.max(...ends);
  return (
    <svg
      className="branch"
      viewBox="0 0 300 44"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {left === right ? (
        <path d="M150 0V44" />
      ) : (
        <>
          <path d={`M${left + 6} 22 H${right - 6}`} />
          {[above, below].map((n, k) => (
            <g
              key={k}
              transform={k ? "translate(0 44) scale(1 -1)" : undefined}
            >
              {centers(n).map((x) => (
                <path
                  key={x}
                  d={
                    x === left
                      ? `M${x} 0V14 Q${x} 22 ${x + 6} 22`
                      : x === right
                        ? `M${x} 0V14 Q${x} 22 ${x - 6} 22`
                        : `M${x} 0V22`
                  }
                />
              ))}
            </g>
          ))}
        </>
      )}
    </svg>
  );
}

export function Roadmap({
  lessons,
  marks,
  signedIn,
}: {
  lessons: Catalog["lessons"];
  marks: string[];
  signedIn: boolean;
}) {
  const finished = (l: (typeof lessons)[number]) =>
    marks.includes("session-" + l.session);
  const next = lessons.find((l) => !finished(l));
  const groups = new Map<string, typeof lessons>();
  for (const lesson of lessons) {
    const name = lesson.topic || lesson.module || "Phase " + lesson.phase;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(lesson);
  }
  const topics = Array.from(groups, ([name, group]) => ({
    name,
    group,
    done: group.filter(finished).length,
  }));
  const rows: (typeof topics)[] = [];
  // Fan out from one start, with at most three topics per row, then converge.
  while (topics.length) {
    const width = Math.min(
      rows.length + 1,
      3,
      topics.length >= 6 ? 3 : topics.length >= 3 ? 2 : 1,
    );
    rows.push(topics.splice(0, width));
  }
  return (
    <section className="study-tree" aria-label="Placement roadmap">
      {rows.map((row, i) => (
        <React.Fragment key={i}>
          {i > 0 && <Branch above={rows[i - 1].length} below={row.length} />}
          <div className="tree-level">
            {row.map(({ name, group, done }) => {
              const current = next && group.includes(next);
              const target = group.find((l) => !finished(l)) ?? group[0];
              const label = name === "Career" ? "Interviews" : name;
              return (
                <a
                  key={name}
                  className={
                    "tree-node" +
                    (current
                      ? " is-next"
                      : done === group.length
                        ? " is-done"
                        : "")
                  }
                  href={
                    signedIn
                      ? "#lesson-" + target.session
                      : "#phase" + (target.phase - 1)
                  }
                  aria-label={
                    label +
                    ", " +
                    done +
                    " of " +
                    group.length +
                    " lessons completed"
                  }
                >
                  <b>
                    {done === group.length ? (
                      <Check size={15} />
                    ) : i === rows.length - 1 && row.length === 1 ? (
                      <Flag size={14} />
                    ) : null}
                    {label}
                  </b>
                  <span>
                    {done} / {group.length}
                  </span>
                  <div className="tree-track">
                    <i style={{ width: (100 * done) / group.length + "%" }} />
                  </div>
                </a>
              );
            })}
          </div>
        </React.Fragment>
      ))}
    </section>
  );
}
