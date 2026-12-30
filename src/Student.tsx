import { LessonNotes } from "./LessonNotes";
import { PanelLeft, ChevronDown } from "lucide-react";
import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  NotebookPen,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  LockKeyhole,
  PlayCircle,
} from "lucide-react";
import type { Catalog } from "./main";
import "./student.css";
type Lesson = Catalog["lessons"][number];
type Resource = {
  key: string;
  title: string;
  kind: string;
  url: string;
  start: number | null;
  end: number | null;
  source: string | null;
};
export type Content = {
  key: string;
  primer: string;
  practice: string;
  self_check: string;
  links: Resource[];
};
const key = (l: Lesson) => "session-" + l.session;
const href = (l: Lesson) => "#lesson-" + l.session;
function CompletionRing({ count, total }: { count: number; total: number }) {
  const percent = total ? (count / total) * 100 : 0;
  return (
    <div className="completion-ring">
      <svg viewBox="0 0 48 48" aria-hidden="true" fill="none" strokeWidth="4">
        <circle cx="24" cy="24" r="21" stroke="var(--line)" />
        <circle
          cx="24"
          cy="24"
          r="21"
          stroke="var(--meter)"
          pathLength="100"
          strokeDasharray={`${percent} 100`}
          transform="rotate(-90 24 24)"
        />
      </svg>
      {Math.round(percent)}%
    </div>
  );
}

export function NotesPage({ userId, data }: { userId: string; data: Catalog }) {
  const available = data.lessons.filter((l) => data.fullAccess || l.free);
  return (
    <div className="student notes-page">
      <a className="return" href="#dashboard">
        <ArrowLeft size={17} /> Back to dashboard
      </a>
      <LessonNotes userId={userId} available={available.map(key)} />
    </div>
  );
}

export function Dashboard({
  data,
  name,
  marks,
  resume,
}: {
  data: Catalog;
  name: string;
  marks: string[];
  resume?: string;
}) {
  const qs = data.topics.flatMap((t) => t.items);
  const lessons = data.lessons;
  const complete = (l: Lesson) => marks.includes(key(l));
  const available = lessons.filter((l) => data.fullAccess || l.free);
  const next =
    available.find((l) => key(l) === resume && !complete(l)) ??
    available.find((l) => !complete(l)) ??
    available[0];
  const course = lessons.filter((l) => l.topic === next?.topic);
  const done = lessons.filter(complete).length;
  const solved = qs.filter((q) => marks.includes(q.id)).length;
  const saved = qs.filter((q) => marks.includes("save" + q.id)).length;
  const groups = [...new Set(lessons.map((l) => l.topic))];
  return (
    <div className="student">
      <div className="s-head">
        <h1>Welcome back, {name.trim().split(/\s+/)[0] || "there"}</h1>
        <strong>{data.fullAccess ? "Full access" : "Free plan"}</strong>
      </div>
      <div className="dashboard-summary">
        {next && (
          <a className="s-next" href={href(next)}>
            <div>
              <small>
                {next.topic} · Lesson {course.indexOf(next) + 1} of{" "}
                {course.length}
              </small>
              <h2>
                {complete(next)
                  ? "Review a lesson"
                  : done || resume
                    ? "Continue learning"
                    : "Start learning"}
              </h2>
              <div className="next-title">{next.title}</div>
            </div>
            <span>
              {complete(next)
                ? "Review lesson"
                : resume === key(next)
                  ? "Resume lesson"
                  : "Start lesson"}
              <ArrowRight size={19} />
            </span>
            <div className="course-progress">
              {course.filter(complete).length} of {course.length} lessons
              completed in {next.topic}
              <div aria-hidden="true">
                {course.map((l) => (
                  <i
                    key={key(l)}
                    className={complete(l) ? "finished" : undefined}
                  />
                ))}
              </div>
            </div>
          </a>
        )}
        <section className="panel s-stats">
          <h2>Your progress</h2>
          {(
            [
              ["Lessons completed", done, lessons.length, "#roadmap"],
              ["Problems solved", solved, qs.length, "#practice"],
            ] as const
          ).map(([label, count, total, url]) => (
            <a key={url} href={url}>
              <CompletionRing count={count} total={total} />
              <div>
                <b>
                  {count}
                  <span> / {total}</span>
                </b>
                <span>{label}</span>
              </div>
              <ChevronRight size={16} />
            </a>
          ))}
          <a href="#saved">
            <Bookmark size={18} /> Saved questions
            <b>{saved}</b>
          </a>
          <a className="notes-link" href="#notes">
            <NotebookPen size={18} /> My notes <ChevronRight size={17} />
          </a>
        </section>
      </div>
      <div className="s-grid">
        {[true, false].map((road) => {
          const rows = road
            ? groups.map((topic) => {
                const ls = lessons.filter((l) => l.topic === topic);
                const first =
                  ls.find((l) => !complete(l) && (l.free || data.fullAccess)) ??
                  ls[0];
                return {
                  topic,
                  url:
                    first.free || data.fullAccess
                      ? href(first)
                      : "#phase" + (first.phase - 1),
                  items: ls,
                  finished: ls.filter(complete).length,
                };
              })
            : data.topics.map(({ topic, items }, i) => ({
                topic,
                url: "#practice-" + i,
                items,
                finished: items.filter((q) => marks.includes(q.id)).length,
              }));
          const all = road ? lessons : qs,
            free = all.filter((x) => x.free).length;
          return (
            <section className="panel s-list" key={String(road)}>
              <h2>{road ? "Learning roadmap" : "OA practice"}</h2>
              <div className="s-access">
                {free} free · {all.length - free} premium{" "}
                {data.fullAccess ? "unlocked" : "locked"}
              </div>
              {rows.map((r) => {
                const f = r.items.filter((x) => x.free).length;
                return (
                  <a key={r.topic} href={r.url}>
                    <div>
                      <b>{r.topic}</b>
                      <span>
                        {f} free · {r.items.length - f} premium
                      </span>
                    </div>
                    <span>
                      {r.finished}/{r.items.length}{" "}
                      {road ? "complete" : "solved"}
                    </span>
                    <CompletionRing count={r.finished} total={r.items.length} />
                    <ChevronRight size={16} />
                  </a>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
function clock(n: number) {
  return [Math.floor(n / 3600) || null, Math.floor(n / 60) % 60, n % 60]
    .filter((x) => x !== null)
    .map((v, i) => String(v).padStart(i ? 2 : 1, "0"))
    .join(":");
}
export function clip(r: Resource) {
  let u: URL;
  try {
    u = new URL(r.url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, "");
  const id =
    host === "youtu.be"
      ? u.pathname.slice(1)
      : host === "youtube.com"
        ? u.pathname === "/watch"
          ? u.searchParams.get("v")
          : u.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)/)?.[1]
        : null;
  if (!id || !/^[-\w]{11}$/.test(id)) return null;
  const t = u.searchParams.get("t") || u.searchParams.get("start") || "";
  const parts = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(\d+)?s?$/);
  const start =
    parts && t
      ? Number(parts[1] || 0) * 3600 +
        Number(parts[2] || 0) * 60 +
        Number(parts[3] || 0)
      : Number(r.start || 0);
  const end = Number(r.end);
  return {
    ...r,
    time: clock(start) + (end > start ? " – " + clock(end) : " onward"),
    embed:
      "https://www.youtube-nocookie.com/embed/" +
      id +
      "?playsinline=1&start=" +
      start +
      (end > start ? "&end=" + end : ""),
    watch: "https://www.youtube.com/watch?v=" + id + "&t=" + start + "s",
  };
}
export function LessonView({
  data,
  userId,
  lesson,
  content,
  marks,
  disabled,
  finish,
  resource,
}: {
  data: Catalog;
  userId: string;
  lesson: Lesson;
  content: Content;
  marks: string[];
  disabled: boolean;
  finish: () => void;
  resource: (id: string) => Promise<void>;
}) {
  const videos = content.links.flatMap((r) => {
    const v = r.kind === "video" && clip(r);
    return v ? [v] : [];
  });
  const links = content.links.filter(
    (l) => !videos.some((v) => v.key === l.key),
  );
  const [current, choose] = useState(0);
  const [pending, wait] = useState(false);
  const video = videos[current];
  const check = (id: string) => (
    <label>
      <input
        type="checkbox"
        checked={marks.includes(id)}
        disabled={disabled || pending}
        onChange={async () => {
          wait(true);
          try {
            await resource(id);
          } finally {
            wait(false);
          }
        }}
      />{" "}
      Done
    </label>
  );
  const [hidden, hide] = useState(false);
  const allowed = (l: Lesson) => l.free || data.fullAccess;
  const list = data.lessons;
  const pos = list.indexOf(lesson);
  const before = list.slice(0, pos).reverse().find(allowed);
  const after = list.slice(pos + 1).find(allowed);
  const completed = list.filter((l) => marks.includes(key(l))).length;
  const topics = [...new Set(list.map((l) => l.topic))];
  return (
    <article className="student lesson">
      <div className="course-bar">
        <button
          className="fold"
          aria-expanded={!hidden}
          onClick={() => hide(!hidden)}
        >
          <PanelLeft size={17} /> Lessons
        </button>
        <a className="return" href={"#phase" + (lesson.phase - 1)}>
          <ArrowLeft size={16} /> Back to roadmap
        </a>
      </div>
      <div className={"course-layout" + (hidden ? " closed" : "")}>
        <section className="panel syllabus" aria-label="Course lessons">
          <div>
            <small>Progress</small>
            <b>
              {completed} / {list.length}
            </b>
          </div>
          <progress
            className="map-meter"
            max={list.length}
            value={completed}
            aria-label="Course progress"
          />
          {topics.map((topic) => (
            <details key={topic} open={topic === lesson.topic}>
              <summary>
                {topic}
                <ChevronDown size={16} />
              </summary>
              {list
                .filter((l) => l.topic === topic)
                .map((l) =>
                  allowed(l) ? (
                    <a
                      key={key(l)}
                      href={href(l)}
                      aria-current={l === lesson ? "page" : undefined}
                    >
                      {marks.includes(key(l)) ? (
                        <CheckCircle2 size={15} />
                      ) : (
                        <span>{list.indexOf(l) + 1}</span>
                      )}
                      {l.title}
                    </a>
                  ) : (
                    <div key={key(l)} className="restricted">
                      <LockKeyhole size={14} />
                      {l.title}
                    </div>
                  ),
                )}
            </details>
          ))}
        </section>
        <div className="lesson-body">
          <div className="s-head">
            <h1>{lesson.title}</h1>
            <strong>
              {lesson.topic} · {lesson.free ? "Free" : "Premium"}
            </strong>
          </div>
          <div className="lesson-stack">
            {video && (
              <section className="panel screen">
                <iframe
                  key={video.key}
                  src={video.embed}
                  title={video.title}
                  allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
                <div>
                  <div>
                    <b>{video.title}</b>
                    <span>
                      {video.source} · {video.time}
                    </span>
                  </div>
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    href={video.watch}
                  >
                    Watch on YouTube <ExternalLink size={15} />
                  </a>
                </div>
              </section>
            )}
            <div className="panel lesson-actions">
              {" "}
              <button className="primary" disabled={disabled} onClick={finish}>
                <CheckCircle2 size={18} />
                {marks.includes(content.key)
                  ? "Mark incomplete"
                  : "Mark complete"}
              </button>
              <div>
                {before && (
                  <a title={before.title} href={href(before)}>
                    <ArrowLeft size={16} /> Previous
                  </a>
                )}
                {after ? (
                  <a title={after.title} href={href(after)}>
                    {list[pos + 1] === after
                      ? "Next lesson"
                      : "Next free lesson"}
                    <ArrowRight size={16} />
                  </a>
                ) : (
                  <a href="#dashboard">
                    Dashboard <ArrowRight size={16} />
                  </a>
                )}
              </div>
            </div>
            {video && (
              <section className="panel playlist">
                <h2>Lesson videos</h2>
                {videos.map((v, i) => (
                  <div key={v.key} className={i === current ? "playing" : ""}>
                    <button
                      aria-pressed={i === current}
                      onClick={() => choose(i)}
                    >
                      {marks.includes(v.key) ? (
                        <CheckCircle2 size={19} />
                      ) : (
                        <PlayCircle size={19} />
                      )}
                      <b>{v.title}</b>
                    </button>
                    <div>
                      <span>{v.time}</span>
                      {check(v.key)}
                    </div>
                  </div>
                ))}
              </section>
            )}

            <LessonNotes userId={userId} lessonKey={content.key} />
            <section className="panel notes">
              <h2>Overview</h2>
              <p>{content.primer}</p>
              <h2>Practice</h2>
              <p>{content.practice}</p>
              {links.map((l) => (
                <div className="exercise" key={l.key}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer">
                    {l.title} ↗
                  </a>
                  {check(l.key)}
                </div>
              ))}
              <details>
                <summary>Check your answer</summary>
                <p>{content.self_check}</p>
              </details>
            </section>
          </div>
        </div>
      </div>
    </article>
  );
}
