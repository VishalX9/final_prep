/// <reference types="vite/client" />
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  Moon,
  Sun,
  Search,
  PanelLeft,
  Timer,
  FileText,
  GraduationCap,
  ChevronRight,
  Bookmark,
  BookOpen,
  BriefcaseBusiness,
  CheckCircle2,
  Circle,
  Code2,
  Database,
  Layers,
  LockKeyhole,
  ChartNoAxesCombined,
  X,
} from "lucide-react";
import "./style.css";
import { Dashboard, LessonView, type Content } from "./Student";
import { persist, flush } from "./progress";
type Question = {
  id: string;
  title: string;
  difficulty?: string;
  free: boolean;
};
export type Catalog = {
  fullAccess?: boolean;
  topics: { topic: string; items: Question[] }[];
  lessons: {
    free: boolean;
    module: string;
    topic: string;
    session: number;
    phase: number;
    title: string;
  }[];
};
const defaults = [
  "SQL foundations",
  "Guesstimates & cases",
  "Python, DSA, ML & AI",
  "Résumé & interviews",
];
const icons = [Database, ChartNoAxesCombined, Code2, BriefcaseBusiness];
async function api(
  path: string,
  choice?: number,
  userId?: string,
  requestId?: string,
) {
  const r = await fetch(
    "/api/" + path,
    choice === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(userId ? { "X-Prepp-User": userId } : {}),
          },
          body: JSON.stringify({
            choice,
            requestId: requestId ?? crypto.randomUUID(),
          }),
        },
  );
  if (!r.ok) throw Error();
  return r.json();
}
function Problem({
  question,
  close,
  solve,
  userId,
  next,
  advance,
}: {
  question: Question;
  close: () => void;
  solve: () => void;
  userId?: string;
  next?: Question;
  advance: (q: Question) => void;
}) {
  const [data, set] = useState<{ prompt: string; options: string[] }>();
  const [result, show] = useState<{ correct: boolean; solution: string }>();
  const [selected, select] = useState<number>();
  const [misses, miss] = useState<number[]>([]);
  const [busy, wait] = useState(false),
    [error, fail] = useState(false),
    [expanded, reveal] = useState(false);
  const [reload, refresh] = useState(0);
  const request = React.useRef<string | undefined>(undefined);
  const title = React.useRef<HTMLHeadingElement>(null);
  const feedback = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result) feedback.current?.scrollIntoView?.({ block: "nearest" });
  }, [result, expanded]);
  const path = "questions/" + question.id;
  useEffect(() => {
    let live = true;
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView?.({ block: "nearest" });
    api(path)
      .then((d) => {
        if (live) set(d);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [path, reload]);
  async function answer(i: number) {
    if (busy || result || misses.includes(i)) return;
    wait(true);
    fail(false);
    select(i);
    request.current ??= crypto.randomUUID();
    try {
      const r = await api(path + "/answer", i, userId, request.current);
      request.current = undefined;
      show(r);
      reveal(r.correct);
      if (r.correct) solve();
      else miss((m) => [...m, i]);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  const right = result?.correct;
  const attempt = misses.length + (right ? 1 : 0);
  return (
    <section className="panel quiz">
      <div className="quiz-top">
        <small>{question.difficulty || "Practice"}</small>
        <span>
          {result ? "Attempt " + attempt : "Attempt " + (attempt + 1)}
        </span>
        <button aria-label="Close problem" onClick={close}>
          <X size={20} />
        </button>
      </div>
      <h2 tabIndex={-1} ref={title}>
        {question.title}
      </h2>
      {!data && !error && <p role="status">Loading question…</p>}
      {data && (
        <>
          <p>{data.prompt}</p>
          <div className="answers" role="group" aria-label="Choose an answer">
            {data.options.map((o, i) => {
              const picked = selected === i;
              const wrong = misses.includes(i);
              const state =
                picked && right
                  ? "correct"
                  : wrong
                    ? "incorrect"
                    : picked
                      ? "checking"
                      : "";
              return (
                <button
                  key={i}
                  className={"answer " + state}
                  disabled={busy || !!result || wrong || error}
                  aria-pressed={picked}
                  onClick={() => answer(i)}
                >
                  <b>{String.fromCharCode(65 + i)}</b>
                  <span>{o}</span>
                  {state === "correct" ? (
                    <CheckCircle2 aria-label="Correct" />
                  ) : wrong ? (
                    <X aria-label="Incorrect" />
                  ) : picked && busy ? (
                    <span>Checking…</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </>
      )}
      {error && (
        <div role="alert" className="quiz-error">
          {data
            ? "Couldn’t confirm your answer."
            : "Couldn’t load the question."}{" "}
          <button
            onClick={() => {
              fail(false);
              if (selected !== undefined) answer(selected);
              else refresh((n) => n + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
      {result ? (
        <div
          key={attempt}
          ref={feedback}
          className={"feedback " + (right ? "correct" : "incorrect")}
        >
          <div role="status" className="verdict">
            {right ? <CheckCircle2 /> : <X />}
            <div>
              <b>
                {right
                  ? attempt === 1
                    ? "Correct on the first try!"
                    : "Correct!"
                  : "Not quite."}
              </b>
              <div>
                {right
                  ? "Solved in " +
                    attempt +
                    (attempt === 1 ? " attempt." : " attempts.")
                  : "Option " +
                    String.fromCharCode(65 + selected!) +
                    " is incorrect. Try another choice or review the solution."}
              </div>
            </div>
          </div>
          <div className="quiz-actions">
            {right ? (
              <button
                className="primary"
                onClick={() => (next ? advance(next) : close())}
              >
                {next ? "Next question" : "Back to problems"}
                <ArrowRight size={16} />
              </button>
            ) : (
              <button
                className="primary"
                onClick={() => {
                  title.current?.focus();
                  show(undefined);
                  select(undefined);
                  reveal(false);
                }}
              >
                Try again
              </button>
            )}
            <button aria-expanded={expanded} onClick={() => reveal(!expanded)}>
              {expanded ? "Hide solution" : "Show solution"}
            </button>
          </div>
          {expanded && (
            <div className="explain">
              <b>Solution</b>
              <p>{result.solution}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="quiz-help" role="status">
          {busy
            ? "Checking your answer…"
            : data && !error
              ? misses.length
                ? "Choose a different answer."
                : "Select an answer to check it instantly."
              : ""}
        </div>
      )}
    </section>
  );
}
type Account = { id: string; name: string; role: string };
const adminPage = ["/api/admin-view", "/admin", "/admin/"].includes(
  location.pathname,
);
if (adminPage) history.replaceState(null, "", "/admin" + location.hash);
const Admin = React.lazy(() => import("./Admin"));
function App() {
  const [dark, theme] = useState(() => {
    try {
      return localStorage.getItem("prepp-theme") === "dark";
    } catch {
      return false;
    }
  });
  const [route, setRoute] = useState(location.hash);
  useEffect(() => {
    const update = () => setRoute(location.hash);
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("night", dark && !adminPage);
    try {
      localStorage.setItem("prepp-theme", dark ? "dark" : "light");
    } catch {}
  }, [dark]);
  const [preview, previewMode] = useState(true);
  const [user, setUser] = useState<Account | null>();
  const [message, notify] = useState(
    location.search.includes("login=failed")
      ? "Google sign-in was cancelled or failed. Please try again."
      : "",
  );
  useEffect(() => {
    api("auth/session")
      .then((r) => {
        previewMode(!!r.preview);
        setUser(r.user);
      })
      .catch(() => {
        setUser(null);
        notify("Account unavailable. Refresh to try signing in again.");
      });
  }, []);
  useEffect(() => {
    if (user === undefined) return;
    const verify = () =>
      api("auth/session")
        .then((r) => {
          if (adminPage && r.user?.role !== "admin") location.replace("/");
          else if (r.user?.id !== user?.id || r.user?.role !== user?.role)
            location.reload();
        })
        .catch(() => {
          if (adminPage) location.replace("/");
        });
    window.addEventListener("focus", verify);
    window.addEventListener("pageshow", verify);
    return () => {
      window.removeEventListener("focus", verify);
      window.removeEventListener("pageshow", verify);
    };
  }, [user]);
  async function logout() {
    try {
      const r = await fetch("/api/auth/logout", { method: "POST" });
      if (!r.ok) throw Error();
      location.replace("/");
    } catch {
      notify("Sign out failed. Try again.");
    }
  }
  if (adminPage)
    return user?.role === "admin" ? (
      <React.Suspense fallback={<main>Opening admin…</main>}>
        <Admin user={user} logout={logout} error={message} />
      </React.Suspense>
    ) : (
      <main>
        {user === undefined ? (
          "Checking access…"
        ) : (
          <a href="/">Return to Prepp</a>
        )}
      </main>
    );
  return (
    <>
      <header>
        <nav>
          <a href="#" className="brand">
            <Layers size={30} strokeWidth={2.6} />
            prepp
          </a>
          {user && (
            <a aria-current={route === "#dashboard"} href="#dashboard">
              Dashboard
            </a>
          )}
          <a
            aria-current={/^#(phase|roadmap|lesson)/.test(route)}
            href="#roadmap"
          >
            Roadmap
          </a>
          <a
            aria-current={route.startsWith("#practice") || route === "#saved"}
            href="#practice"
          >
            Practice
          </a>
          <div className="account ml-auto flex items-center gap-3">
            <button
              className="theme"
              aria-label={dark ? "Light mode" : "Dark mode"}
              onClick={() => theme(!dark)}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            {user ? (
              <>
                {user.role === "admin" && (
                  <a href="/admin" className="text-sky-800 font-semibold">
                    Admin
                  </a>
                )}
                <span className="truncate max-w-40">{user.name}</span>
                <button className="secondary" onClick={logout}>
                  Sign out
                </button>
              </>
            ) : user === null && !preview ? (
              <a className="signin" href="/api/auth/google">
                Continue with Google
              </a>
            ) : null}
          </div>
        </nav>
      </header>
      {message && (
        <div role="alert" className="text-center p-3 bg-amber-50">
          {message}
        </div>
      )}
      {user !== undefined && (
        <Workspace key={user?.id ?? "guest"} user={user} preview={preview} />
      )}
    </>
  );
}
function Workspace({
  user,
  preview,
}: {
  user: Account | null;
  preview: boolean;
}) {
  const storageKey = "prepp-preview";
  const [syncError, warn] = useState(false);
  const [saving, busy] = useState(false);
  const [loaded, ready] = useState(!user);
  const revision = React.useRef(0);
  const [intro, read] = useState<Content>();
  const [lessonError, setLessonError] = useState("");
  const [resume, resumeAt] = useState<string>();
  async function activity(
    lesson: string,
    resource?: string,
    completed?: boolean,
  ) {
    if (!user) return;
    try {
      const r = await fetch("/api/me/activity", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Prepp-User": user.id,
        },
        body: JSON.stringify({ lesson, resource, completed }),
      });
      if (!r.ok) throw Error();
      resumeAt(lesson);
      return true;
    } catch {
      warn(true);
    }
  }
  useEffect(() => {
    if (!intro || !user) return;
    const beat = () => {
      if (document.visibilityState === "visible" && document.hasFocus())
        void activity(intro.key);
    };
    beat();
    const timer = setInterval(beat, 45000);
    return () => clearInterval(timer);
  }, [intro, user]);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    async function refresh() {
      const rev = ++revision.current;
      try {
        const conflict = await flush(user!.id);
        const r = await fetch("/api/progress", {
          headers: { "X-Prepp-User": user!.id },
        });
        if (!r.ok) throw Error();
        const saved = await r.json();
        if (alive && rev === revision.current) {
          mark(saved);
          ready(true);
          warn(!!conflict);
        }
      } catch {
        if (alive) warn(true);
      }
    }
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [user]);
  async function toggle(key: string) {
    const value = !marks.includes(key);
    busy(true);
    revision.current++;
    try {
      if (user) {
        await persist(user.id, {
          key,
          value,
          stamp: Date.now() + "-" + crypto.randomUUID(),
        });
      }
      revision.current++;
      mark((m) =>
        value ? [...new Set([...m, key])] : m.filter((x) => x !== key),
      );
      warn(false);
    } catch {
      warn(true);
    } finally {
      busy(false);
    }
  }

  const [locked, showLocked] = useState(false);

  const [data, set] = useState<Catalog>(),
    [error, fail] = useState(false);
  const [page, go] = useState(location.hash),
    [index, pick] = useState(
      Number(location.hash.match(/^#(?:phase|practice-)([0-9]+)$/)?.[1] ?? 0),
    ),
    [active, open] = useState<Question>();
  const [marks, mark] = useState<string[]>(() => {
    try {
      if (user) return [];
      return JSON.parse(localStorage.getItem(storageKey) || "[]");
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      if (user) return;
      localStorage.setItem(storageKey, JSON.stringify(marks));
    } catch {}
  }, [marks]);
  useEffect(() => {
    api("catalog")
      .then((r) => {
        set(r);
        resumeAt(r.resume);
      })
      .catch(() => fail(true));
    window.onhashchange = () => {
      read(undefined);
      go(location.hash);
      pick(
        Number(location.hash.match(/^#(?:phase|practice-)([0-9]+)$/)?.[1] ?? 0),
      );
      open(undefined);
      window.scrollTo(0, 0);
    };
  }, []);
  const [collapsed, collapse] = useState(false);
  const [query, search] = useState("");
  const [filter, filterBy] = useState("All");
  useEffect(() => {
    search("");
    filterBy(page === "#saved" ? "Saved" : "All");
    showLocked(false);
  }, [index, page]);
  const lessonId = page.match(/^#lesson-(\d+)$/)?.[1];
  const lesson = data?.lessons.find((l) => String(l.session) === lessonId);
  useEffect(() => {
    let live = true;
    setLessonError("");
    if (lesson && user && (lesson.free || data?.fullAccess)) {
      const key = "session-" + lesson.session;
      api("lessons/" + key)
        .then((r) => {
          if (live) read({ ...r, key });
        })
        .catch(() => {
          if (live) setLessonError("Lesson unavailable. Refresh to retry.");
        });
    }
    return () => {
      live = false;
    };
  }, [lesson, user, data?.fullAccess]);
  if (!data)
    return (
      <main>
        {error ? "Could not load Prepp. Refresh to retry." : "Loading Prepp…"}
      </main>
    );
  const done = data.lessons.filter((l) =>
    marks.includes("session-" + l.session),
  ).length;
  const percent = Math.round((done * 100) / Math.max(1, data.lessons.length));
  const practice = /^#practice(?:-\d+)?$/.test(page) || page === "#saved",
    road = page === "#roadmap" || /^#phase[0-9]+$/.test(page);
  const phases = Array.from(
    { length: Math.max(0, ...data.lessons.map((l) => l.phase)) },
    (_, i) =>
      data.lessons.find((l) => l.phase === i + 1)?.module ??
      defaults[i] ??
      "Phase " + (i + 1),
  );
  const topics = data.topics,
    items =
      page === "#saved"
        ? topics.flatMap((t) => t.items)
        : (topics[index]?.items ?? []);
  const labels = practice ? topics.map((t) => t.topic) : phases;
  const count = items.filter((q) => marks.includes(q.id)).length;
  const visible = items.filter(
    (q) =>
      q.title.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "All" ||
        (filter === "Saved" && marks.includes("save" + q.id)) ||
        (filter === "Solved" && marks.includes(q.id)) ||
        (filter === "Free" && q.free)),
  );
  const remaining = visible.filter(
    (q) =>
      (data.fullAccess || q.free) &&
      q.id !== active?.id &&
      !marks.includes(q.id),
  );
  const nextQuestion =
    remaining.find((q) => items.indexOf(q) > items.indexOf(active!)) ??
    remaining[0];
  const selectTopic = (i: number) => {
    read(undefined);
    open(undefined);
    location.hash = road ? "phase" + i : "practice-" + i;
  };
  return (
    <>
      <main>
        {data.fullAccess && (road || practice) && (
          <div className="mt-4 text-sm text-teal-800">
            Full access ·{" "}
            <a className="underline" href="/api/study/index.html">
              Open interactive lessons, SQL practice and mock tests
            </a>
          </div>
        )}
        {syncError && (
          <p role="alert">Couldn’t sync progress. Reload to reconnect.</p>
        )}
        {locked && (
          <div role="status" className="panel p-4 mt-4 flex gap-4 flex-wrap">
            This item requires a paid pass.{" "}
            {user || preview ? (
              "Checkout is not available yet."
            ) : (
              <a className="underline" href="/api/auth/google">
                Continue with Google
              </a>
            )}
            <button className="ml-auto" onClick={() => showLocked(false)}>
              Dismiss
            </button>
          </div>
        )}
        {(page === "#dashboard" || lessonId) && !user ? (
          <a className="primary mt-6" href="/api/auth/google">
            Sign in with Google to continue
          </a>
        ) : page === "#dashboard" && user ? (
          loaded ? (
            <Dashboard
              userId={user.id}
              name={user.name || ""}
              data={data}
              resume={resume}
              marks={marks}
            />
          ) : (
            <p>Loading your progress…</p>
          )
        ) : lessonId ? (
          !lesson || (!lesson.free && !data.fullAccess) ? (
            <p>
              Lesson unavailable for this account.{" "}
              <a className="underline" href="#roadmap">
                Return to roadmap
              </a>
            </p>
          ) : intro?.key === "session-" + lesson.session ? (
            <LessonView
              userId={user!.id}
              data={data}
              key={intro.key}
              lesson={lesson}
              content={intro}
              marks={marks}
              disabled={saving || !loaded}
              finish={() => toggle(intro.key)}
              resource={async (id) => {
                const done = !marks.includes(id);
                if (await activity(intro.key, id, done)) {
                  revision.current++;
                  mark((m) =>
                    done ? [...new Set([...m, id])] : m.filter((k) => k !== id),
                  );
                }
              }}
            />
          ) : (
            <p>{lessonError || "Loading lesson…"}</p>
          )
        ) : !practice && !road ? (
          <>
            <div className="hero">
              <svg
                className="waves"
                viewBox="0 0 1440 150"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M-5 95 Q320 -5 755 84 T1450 13 V160 H-5Z"
                  fill="currentColor"
                />
                <path
                  d="M-5 95 Q320 -5 755 84 T1450 13"
                  stroke="#4dc3b6"
                  fill="none"
                />
                <path
                  d="M-5 132 Q320 3 750 109 T1450 44"
                  stroke="#72badb"
                  fill="none"
                />
              </svg>
              <section>
                <small className="eyebrow">
                  <GraduationCap size={18} /> Campus placement prep
                </small>
                <h1>
                  Your placement
                  <br />
                  prep,{" "}
                  <em>
                    step by step.
                    <svg aria-hidden="true" viewBox="0 0 330 15">
                      <path
                        d="M3 12Q141 -4 326 9"
                        fill="none"
                        stroke="#4dc3b6"
                        strokeWidth="5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </em>
                </h1>
                <p>
                  Follow a guided roadmap from SQL to interviews. Practise
                  aptitude questions by topic and pick up where you left off.
                </p>
                <div className="flex flex-wrap gap-3">
                  <a className="primary" href="#roadmap">
                    Explore roadmap <ArrowRight size={18} />
                  </a>
                  <a className="secondary" href="#practice">
                    Try OA practice
                  </a>
                </div>
                <div className="allowance">
                  <CheckCircle2 size={17} />{" "}
                  {data.fullAccess
                    ? "Your account has full access."
                    : user
                      ? "Two free lessons and two free OA questions per topic."
                      : "Sign in for two free lessons and two free OA questions per topic."}
                </div>
              </section>
              <section className="panel map">
                <div className="flex items-center justify-between mb-5">
                  <h2>Placement roadmap</h2>
                  <span>{percent}% complete</span>
                </div>
                <progress
                  className="map-meter"
                  max={data.lessons.length}
                  value={done}
                  aria-label="Overall completion"
                />
                {phases.map((name, i) => {
                  const Icon = icons[i] ?? BookOpen;
                  return (
                    <a
                      className="phase"
                      key={name}
                      href={"#phase" + i}
                      onClick={() => pick(i)}
                    >
                      <i>
                        <Icon />
                      </i>
                      <div>
                        <b>{name}</b>
                        <div className="text-sm text-slate-500">
                          {data.lessons.filter((l) => l.phase === i + 1).length}{" "}
                          lessons
                        </div>
                      </div>
                      <ChevronRight size={18} className="ml-auto" />
                    </a>
                  );
                })}
              </section>
            </div>
            <section className="benefits">
              <div>
                <b>{data.lessons.length} guided lessons</b>
                <span>
                  Across {new Set(data.lessons.map((l) => l.topic)).size} topics
                </span>
              </div>
              <div>
                <b>
                  {topics.reduce((n, t) => n + t.items.length, 0)} practice
                  questions
                </b>
                <span>Across {topics.length} aptitude topics</span>
              </div>
              <div>
                <b>Full access</b>
                <span>All lessons, solutions and timed tests</span>
              </div>
            </section>
          </>
        ) : (
          <div className={"workspace" + (collapsed ? " folded" : "")}>
            <aside>
              <small>{practice ? "Practice topics" : "Roadmap"}</small>
              {labels.map((name, i) => (
                <button
                  key={name}
                  aria-pressed={page !== "#saved" && index === i}
                  onClick={() => selectTopic(i)}
                >
                  {name}
                  <span>
                    {practice
                      ? topics[i].items.length
                      : data.lessons.filter((l) => l.phase === i + 1).length}
                  </span>
                </button>
              ))}
            </aside>
            <section>
              <select
                className="mobileTopic"
                aria-label="Choose topic"
                value={page === "#saved" ? "" : index}
                onChange={(e) => selectTopic(Number(e.target.value))}
              >
                {page === "#saved" && (
                  <option value="" disabled>
                    All topics
                  </option>
                )}
                {labels.map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
              <div className="sectionTitle">
                <button
                  className="fold"
                  aria-label="Toggle topics"
                  aria-expanded={!collapsed}
                  onClick={() => collapse(!collapsed)}
                >
                  <PanelLeft size={20} />
                </button>
                <h2>{page === "#saved" ? "All topics" : labels[index]}</h2>
                {practice && (
                  <button
                    className="secondary ml-auto"
                    onClick={() =>
                      data.fullAccess
                        ? location.assign("/api/study/index.html#mocks")
                        : showLocked(true)
                    }
                  >
                    <Timer size={16} />
                    Timed tests{!data.fullAccess && <LockKeyhole size={14} />}
                  </button>
                )}
              </div>
              {road ? (
                <>
                  <div className="mb-4 text-slate-600">
                    Roadmap · {done} / {data.lessons.length} lessons complete ·{" "}
                    {percent}%
                  </div>
                  <progress
                    className="w-full accent-teal-600 mb-4"
                    max={data.lessons.length}
                    value={done}
                    aria-label="Roadmap completion"
                  />
                  <div className="panel">
                    {data.lessons
                      .filter((l) => l.phase === index + 1)
                      .map((l) => {
                        const key = "session-" + l.session,
                          free = (l.free || data.fullAccess) && !preview;
                        return (
                          <div key={key}>
                            <button
                              className="row w-full text-left"
                              disabled={preview}
                              onClick={async () => {
                                if (!free) return showLocked(true);
                                if (!user)
                                  return location.assign("/api/auth/google");
                                location.hash = "lesson-" + l.session;
                              }}
                            >
                              {marks.includes(key) ? (
                                <CheckCircle2 color="teal" />
                              ) : free || preview ? (
                                <BookOpen />
                              ) : (
                                <LockKeyhole aria-label="Paid" />
                              )}
                              {l.title}
                              {resume === key &&
                                !marks.includes(key) &&
                                " · Resume"}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </>
              ) : active ? (
                <Problem
                  key={active.id}
                  next={nextQuestion}
                  advance={open}
                  question={active}
                  userId={user?.id}
                  close={() => open(undefined)}
                  solve={() => {
                    revision.current++;
                    mark((m) => [...new Set([...m, active.id])]);
                  }}
                />
              ) : (
                <>
                  <div className="summary">
                    {count} / {items.length} solved ·{" "}
                    {items.filter((q) => marks.includes("save" + q.id)).length}{" "}
                    saved ·{" "}
                    {data.fullAccess
                      ? "Full access"
                      : items.filter((q) => q.free).length + " free"}
                  </div>
                  <progress
                    aria-label="Topic completion"
                    value={count}
                    max={items.length || 1}
                    className="map-meter"
                  />
                  <div className="tools">
                    <label>
                      <Search size={17} />
                      <input
                        type="search"
                        aria-label="Search problems"
                        placeholder="Search problems"
                        value={query}
                        onChange={(e) => search(e.target.value)}
                      />
                    </label>
                    <div>
                      {["All", "Free", "Saved", "Solved"].map((f) => (
                        <button
                          key={f}
                          aria-pressed={filter === f}
                          onClick={() => filterBy(f)}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="panel problems">
                    <div className="columns">
                      <span>Status</span>
                      <span>Save</span>
                      <span>Problem</span>
                      <span>Difficulty</span>
                      <span>Solution</span>
                    </div>
                    {!visible.length && (
                      <div className="p-6">
                        No matching problems.{" "}
                        <button
                          className="underline"
                          onClick={() => {
                            search("");
                            filterBy("All");
                          }}
                        >
                          Reset filters
                        </button>
                      </div>
                    )}
                    {visible.map((q) => {
                      const key = "save" + q.id;
                      return (
                        <div
                          className={
                            "row" + (marks.includes(q.id) ? " solved" : "")
                          }
                          key={q.id}
                        >
                          {marks.includes(q.id) ? (
                            <CheckCircle2 aria-label="Solved" color="teal" />
                          ) : (
                            <Circle aria-label="Unsolved" />
                          )}
                          <button
                            aria-label={"Save " + q.title}
                            aria-pressed={marks.includes(key)}
                            disabled={saving || !loaded}
                            onClick={() =>
                              user
                                ? toggle(key)
                                : location.assign("/api/auth/google")
                            }
                          >
                            <Bookmark
                              fill={marks.includes(key) ? "#4dc3b6" : "none"}
                              size={18}
                            />
                          </button>
                          <button
                            className="text-left"
                            onClick={() =>
                              q.free || data.fullAccess
                                ? user || preview
                                  ? open(q)
                                  : location.assign("/api/auth/google")
                                : showLocked(true)
                            }
                          >
                            {q.title}
                          </button>
                          <span
                            className={
                              "difficulty " + q.difficulty?.toLowerCase()
                            }
                          >
                            {q.difficulty || "—"}
                          </span>
                          {q.free || data.fullAccess ? (
                            <button
                              aria-label={
                                "Attempt to reveal solution for " + q.title
                              }
                              title="Submit an answer to see the solution"
                              onClick={() =>
                                user
                                  ? open(q)
                                  : location.assign("/api/auth/google")
                              }
                            >
                              <FileText size={18} />
                            </button>
                          ) : (
                            <button
                              aria-label="Locked solution"
                              onClick={() => showLocked(true)}
                            >
                              <LockKeyhole size={17} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
