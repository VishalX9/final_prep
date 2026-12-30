import React, { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  Users,
  Layers,
  BookOpen,
  Library,
  FileQuestion,
  ChartColumn,
  History,
  ArrowUpRight,
  LogOut,
  RefreshCw,
  ChevronRight,
  Plus,
  Search,
  X,
  Route,
  Tags,
  CheckCheck,
  Target,
  Activity,
} from "lucide-react";
import "./admin.css";

const pages = {
  overview: ["Overview", LayoutDashboard],
  students: ["Students", Users],
  roadmaps: ["Roadmaps", Route],
  lessons: ["Lessons", BookOpen],
  resources: ["Resources", Library],
  topics: ["OA topics", Tags],
  questions: ["OA questions", FileQuestion],
  analytics: ["Analytics", ChartColumn],
  audit: ["Activity log", History],
} as const;
type Page = keyof typeof pages;
type Item = Record<string, any>;
type Request = (path: string, body?: Item) => Promise<any>;
const date = (d: string) =>
  d
    ? new Date(d).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
const text = (v: string) => v?.replaceAll("-", " ") || "—";
function pageFromHash(): Page {
  const k = location.hash.slice(1);
  return Object.hasOwn(pages, k) ? (k as Page) : "overview";
}
const actions: Record<string, string> = {
  roadmaps: "roadmap",
  lessons: "lesson",
  resources: "resource",
  topics: "topic",
  questions: "question",
};
const titles: Record<string, string> = {
  roadmap: "roadmap",
  lesson: "lesson",
  question: "question",
  resource: "resource",
  topic: "topic",
  draft: "version",
  module: "module",
  place: "lesson placement",
};
type Editor = { action: string; item?: Item; context?: Item };
function EditorForm({
  editor,
  save,
  close,
  busy,
  lookups,
}: {
  editor: Editor;
  save: (v: Item) => void;
  close: () => void;
  busy: boolean;
  lookups: Record<string, Item[]>;
}) {
  const { action, item, context } = editor;
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const x = item ?? {},
    body = x.body ?? x.content ?? {};
  const [options, setOptions] = useState<string[]>(
    body.options ?? ["", "", "", ""],
  );
  const [answer, setAnswer] = useState<number>(body.correct_option_index ?? 0);
  const [topic, pick] = useState<string>(
    x.topic_key ?? lookups.topics?.[0]?.key ?? "",
  );
  const link = lookups.links?.find((l) => l.resource_key === x.key);
  const field = (
    name: string,
    label: string,
    value: unknown = "",
    kind = "text",
    locked = false,
  ) => (
    <label>
      {label}
      {kind === "area" ? (
        <textarea
          name={name}
          defaultValue={String(value ?? "")}
          rows={4}
          required
          maxLength={12000}
        />
      ) : (
        <input
          name={name}
          defaultValue={String(value ?? "")}
          type={kind}
          required
          readOnly={locked}
          min={
            name === "session" || name === "version" || action === "module"
              ? 1
              : 0
          }
          maxLength={name === "title" ? 180 : undefined}
        />
      )}
    </label>
  );
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data: Item = Object.fromEntries(new FormData(e.currentTarget));
    for (const k of ["position", "version", "session"])
      if (k in data) data[k] = Number(data[k]);
    if (action === "question")
      Object.assign(data, {
        options,
        answer,
        slot: data.slot ? Number(data.slot) : null,
      });
    if (action === "student")
      data.accessUntil = new Date(data.accessUntil).toISOString();
    save({ action, ...data, ...context });
  };
  return (
    <dialog
      className="ad-dialog"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <div className="ad-line">
          <h2>
            {action === "student"
              ? "Grant access"
              : (item ? "Edit " : "Add ") + titles[action]}
          </h2>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </div>
        {action === "student" && (
          <label>
            Access ends at your local time
            <input
              name="accessUntil"
              type="datetime-local"
              required
              min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                .toISOString()
                .slice(0, 16)}
            />
          </label>
        )}
        {action === "roadmap" &&
          field("slug", "URL slug", x.slug, "text", !!item)}
        {action === "draft" &&
          field(
            "version",
            "Version number",
            Math.max(
              0,
              ...lookups.versions
                .filter((v) => v.roadmap_id === context?.roadmap)
                .map((v) => v.version),
            ) + 1,
            "number",
          )}
        {action === "lesson" &&
          field(
            "session",
            "Lesson ID",
            x.legacy_session ??
              1 + Math.max(0, ...lookups.lessons.map((l) => l.legacy_session)),
            "number",
            !!item,
          )}
        {["topic", "resource", "question"].includes(action) &&
          field(
            "key",
            action === "question"
              ? "Question ID (q or h followed by digits)"
              : "Unique key",
            x.key ??
              (action === "question"
                ? "q" +
                  (1 +
                    Math.max(
                      0,
                      ...lookups.questions.map((q) => Number(q.key.slice(1))),
                    ))
                : ""),
            "text",
            !!item,
          )}
        {!["student", "place", "draft"].includes(action) &&
          field("title", "Title", x.title)}
        {action === "module" &&
          field(
            "position",
            "Module number",
            x.position ?? context?.next,
            "number",
            !!item,
          )}
        {action === "lesson" && (
          <>
            {field("topic", "Topic", x.topic ?? x.group)}
            {field("primer", "Introduction", body.primer, "area")}
            {field("practice", "Practice", body.practice, "area")}
            {field("self_check", "Self-check", body.self_check, "area")}
          </>
        )}
        {["resource", "place"].includes(action) && (
          <>
            <label>
              Lesson
              <select
                name="lesson"
                required
                defaultValue={link?.lesson_key ?? x.lesson_key}
              >
                <option value="">Choose a lesson</option>
                {lookups.lessons
                  .filter((l) => !link || l.key === link.lesson_key)
                  .map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.title}
                    </option>
                  ))}
              </select>
            </label>
            {field(
              "position",
              "Position (starts at 0)",
              link?.position ?? x.position,
              "number",
            )}
          </>
        )}
        {action === "resource" && (
          <>
            <label>
              Type
              <select name="kind" defaultValue={x.kind}>
                <option value="video">Video</option>
                <option value="practice">Practice</option>
              </select>
            </label>
            {field("url", "HTTPS link", body.url, "url")}
          </>
        )}
        {action === "question" && (
          <>
            <label>
              Topic
              <select
                name="topic"
                required
                value={topic}
                onChange={(e) => pick(e.target.value)}
              >
                {lookups.topics.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="ad-grid">
              {field(
                "position",
                "Position (starts at 0)",
                x.position,
                "number",
              )}
              {field("difficulty", "Difficulty", x.difficulty ?? "Easy")}
            </div>
            <label>
              Access
              <select name="slot" defaultValue={x.sample_slot ?? ""}>
                <option value="">Premium</option>
                {[1, 2].map((n) => (
                  <option
                    key={n}
                    disabled={lookups.questions.some(
                      (q) =>
                        q.key !== x.key &&
                        q.topic_key === topic &&
                        q.sample_slot === n,
                    )}
                    value={n}
                  >
                    Free sample {n}
                  </option>
                ))}
              </select>
            </label>
            {field("prompt", "Question", body.prompt, "area")}
            <fieldset>
              <legend>Choices · select the correct answer</legend>
              {options.map((value, i) => (
                <div className="ad-choice" key={i}>
                  <input
                    type="radio"
                    aria-label={"Correct answer " + (i + 1)}
                    checked={answer === i}
                    onChange={() => setAnswer(i)}
                  />
                  <input
                    required
                    maxLength={180}
                    aria-label={"Option " + (i + 1)}
                    value={value}
                    onChange={(e) =>
                      setOptions(
                        options.map((o, j) => (i === j ? e.target.value : o)),
                      )
                    }
                  />
                </div>
              ))}
              <div className="ad-line">
                <button
                  type="button"
                  disabled={options.length >= 10}
                  onClick={() => setOptions([...options, ""])}
                >
                  Add option
                </button>
                <button
                  type="button"
                  disabled={options.length <= 2}
                  onClick={() => {
                    setAnswer(Math.min(answer, options.length - 2));
                    setOptions(options.slice(0, -1));
                  }}
                >
                  Remove last
                </button>
              </div>
            </fieldset>
            {field("solution", "Solution", body.solution, "area")}
          </>
        )}
        <div className="ad-line">
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="ad-primary" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
function Stats({ rows }: { rows: Item[] }) {
  return (
    <div className="ad-box">
      <h2>Accuracy by topic</h2>
      {!rows.length && <p>No attempts recorded yet.</p>}
      {rows.map((r, i) => (
        <div key={i} className="ad-stat">
          <b>{r.title}</b>
          <span>{r.attempts} attempts</span>
          <progress value={Number(r.accuracy ?? 0)} max={100} />
          <strong>{r.accuracy == null ? "—" : r.accuracy + "%"}</strong>
        </div>
      ))}
    </div>
  );
}
function Log({ rows }: { rows: Item[] }) {
  return (
    <div className="ad-box">
      <h2>Recent activity</h2>
      {!rows.length && <p>Administrative changes will appear here.</p>}
      {rows.map((r) => (
        <div className="ad-event" key={r.id}>
          <History size={17} />
          <b>{text(r.action)}</b>
          <span>{r.target}</span>
          <time>{date(r.created_at)}</time>
        </div>
      ))}
    </div>
  );
}
export default function Admin({
  user,
  logout,
  error,
}: {
  user: { id: string; name: string };
  logout: () => void;
  error: string;
}) {
  const [page, go] = useState(pageFromHash);
  const [query, search] = useState("");
  const [data, set] = useState<Record<string, Item[]>>({});
  const [loading, load] = useState(true),
    [busy, wait] = useState(false);
  const [notice, tell] = useState(""),
    [problem, fail] = useState("");
  const [edit, form] = useState<Editor>();
  const [current, select] = useState<Item>();
  const [summary, details] = useState<Item>();
  const [version, choose] = useState("");
  const [revision, reload] = useState(0);
  const [offset, move] = useState(0);
  const request: Request = async (path, body) => {
    const r = await fetch("/api/admin/" + path, {
      headers: {
        "X-Prepp-User": user.id,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
    if ([401, 403].includes(r.status)) {
      location.replace("/");
      throw Error("Sign in again.");
    }
    if (r.status === 409)
      throw Error(
        "Check for a duplicate ID, position or sample slot. Publishing requires a newer draft with a lesson in every module.",
      );
    if (r.status === 400) {
      const fields = (await r.json()).fields?.flat().join(", ");
      throw Error("Check " + (fields || "the entered values") + ".");
    }
    if (!r.ok) throw Error("Request failed. Please retry.");
    return r.json();
  };
  useEffect(() => {
    document.title = "Prepp · Admin";
    const change = () => {
      if (pageFromHash() !== page) load(true);
      go(pageFromHash());
      select(undefined);
      choose("");
      move(0);
      search("");
      tell("");
      form(undefined);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, [page]);
  useEffect(() => {
    let live = true;
    load(true);
    fail("");
    async function records(name: string) {
      if (name === "overview") return [await request(name)];
      if (name === "analytics") return request(name);
      if (name === "catalog")
        return (await (await fetch("/api/catalog")).json()).lessons;
      const all: Item[] = [];
      for (;;) {
        const list = await request("list/" + name + "?offset=" + all.length);
        all.push(...list);
        if (list.length < 50 || (name === "audit" && page === "overview"))
          return all;
      }
    }
    const tables: Record<Page, string[]> = {
      overview: ["overview", "analytics", "audit"],
      students: ["students"],
      roadmaps: ["roadmaps", "versions", "modules", "placements", "lessons"],
      lessons: ["lessons", "catalog"],
      resources: ["resources", "links", "lessons"],
      questions: ["questions", "topics"],
      topics: ["topics"],
      analytics: ["analytics"],
      audit: ["audit"],
    };
    Promise.all(tables[page].map(async (k) => [k, await records(k)] as const))
      .then((entries) => {
        if (live) {
          set(Object.fromEntries(entries));
          load(false);
        }
      })
      .catch((e) => {
        if (live) {
          fail(e.message);
          set({});
          load(false);
        }
      });
    return () => {
      live = false;
    };
  }, [page, revision]);
  useEffect(() => {
    let live = true;
    details(undefined);
    if (page === "students" && current)
      request("students/" + current.id + "/progress")
        .then((v) => {
          if (live) details(v);
        })
        .catch((e) => {
          if (live) fail(e.message);
        });
    return () => {
      live = false;
    };
  }, [current, page, revision]);
  async function save(value: Item) {
    if (busy) return;
    if (
      !edit &&
      !confirm(
        "Confirm " +
          (value.action === "student"
            ? value.disabled === undefined
              ? "removing the manual grant"
              : value.disabled
                ? "suspending this student and ending their sessions"
                : "restoring this student"
            : value.action === "publish"
              ? "publishing this version for students"
              : value.archived
                ? "archiving this item"
                : "restoring this item") +
          "?",
      )
    )
      return;
    const clean = { ...value };
    delete clean.next;
    if (
      edit &&
      !edit.item &&
      ["question", "topic", "lesson", "resource", "roadmap"].includes(
        value.action,
      )
    ) {
      const id = clean.slug ?? clean.key ?? "session-" + clean.session;
      if (data[page]?.some((r) => (r.slug ?? r.key) === id)) {
        alert("That ID already exists. Edit the existing record instead.");
        return;
      }
    }
    wait(true);
    fail("");
    tell("");
    try {
      const result = await request("commands", clean);
      if (value.action === "draft") choose(result.target);
      form(undefined);
      tell("Changes saved.");
      reload((n) => n + 1);
    } catch (e) {
      if (edit) alert((e as Error).message);
      else fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const rows = (data[page] ?? []).filter((r) =>
    [
      r.name,
      r.email,
      r.title,
      r.key,
      r.slug,
      r.action,
      r.target,
      r.content?.prompt,
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const overview = data.overview?.[0] ?? {};
  const chosen = data[page]?.find((r) => r.id === current?.id);
  const versions = (data.versions ?? [])
    .filter((r) => r.roadmap_id === chosen?.id)
    .sort((a, b) => b.version - a.version);
  const draft = versions.find((r) => r.id === version) ?? versions[0];
  const change = (action: string, item?: Item, context?: Item) =>
    form({ action, item, context });
  return (
    <div className="ad">
      <div className="ad-rail">
        <a className="brand" href="/admin">
          <Layers />
          prepp
        </a>
        <small>Administration</small>
        {Object.entries(pages).map(([key, [label, Icon]]) => (
          <a key={key} href={"#" + key} aria-current={page === key}>
            <Icon size={18} />
            {label}
          </a>
        ))}
        <a href="/#dashboard" className="ad-back">
          Student view <ArrowUpRight size={16} />
        </a>
      </div>
      <div className="ad-body">
        <div className="ad-top">
          <span>Admin workspace</span>
          <div className="ad-line">
            <i>{user.name?.[0]?.toUpperCase() || "A"}</i>
            {user.name}
            <button aria-label="Sign out" onClick={logout}>
              <LogOut size={17} />
            </button>
          </div>
        </div>
        <div className="ad-content">
          <div className="ad-line">
            <h1>{pages[page][0]}</h1>
            <div className="ad-line">
              <button aria-label="Refresh" onClick={() => reload((n) => n + 1)}>
                <RefreshCw size={17} />
              </button>
              {actions[page] && !loading && data[page] && (
                <button
                  className="ad-primary"
                  onClick={() => change(actions[page])}
                >
                  <Plus size={16} />
                  Add {titles[actions[page]]}
                </button>
              )}
            </div>
          </div>
          {(error || problem || notice) && (
            <div
              role="status"
              className={error || problem ? "ad-error" : "ad-notice"}
            >
              {error || problem || notice}
            </div>
          )}
          {loading ? (
            <p>Loading {pages[page][0].toLowerCase()}…</p>
          ) : !data[page] ? null : page === "overview" ? (
            <>
              <div className="ad-cards">
                {(
                  [
                    ["Accounts", overview.users, Users],
                    ["Active this week", overview.active_week, Activity],
                    ["Lessons completed", overview.completions, CheckCheck],
                    ["OA attempts", overview.attempts, Target],
                  ] as const
                ).map(([label, value, Icon]) => (
                  <div key={label}>
                    <Icon size={20} />
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
              <Stats rows={data.analytics} />
              <Log rows={data.audit.slice(0, 5)} />
            </>
          ) : page === "analytics" ? (
            <Stats rows={data.analytics} />
          ) : (
            <>
              <label className="ad-search">
                <Search size={17} />
                <input
                  type="search"
                  aria-label="Search"
                  placeholder={"Search " + pages[page][0].toLowerCase()}
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    move(0);
                  }}
                />
              </label>
              {chosen && page === "students" && (
                <section className="ad-box">
                  <div className="ad-line">
                    <h2>{chosen.name}</h2>
                    <button
                      aria-label="Close"
                      onClick={() => select(undefined)}
                    >
                      <X />
                    </button>
                  </div>
                  <p>
                    {chosen.email} · {chosen.role} · Last login{" "}
                    {date(chosen.lastLogin)}
                  </p>
                  {chosen.role === "student" && (
                    <div className="ad-actions">
                      <button
                        onClick={() =>
                          change("student", undefined, { user: chosen.id })
                        }
                      >
                        Grant access
                      </button>
                      {chosen.accessUntil && (
                        <button
                          onClick={() =>
                            save({
                              action: "student",
                              user: chosen.id,
                              accessUntil: null,
                            })
                          }
                        >
                          Remove grant
                        </button>
                      )}
                      <button
                        onClick={() =>
                          save({
                            action: "student",
                            user: chosen.id,
                            disabled: !chosen.disabled,
                          })
                        }
                      >
                        {chosen.disabled
                          ? "Restore account"
                          : "Suspend account"}
                      </button>
                    </div>
                  )}
                  {summary && (
                    <>
                      <p>
                        {summary.completed} lessons completed · {summary.solved}{" "}
                        solved · {summary.streak} day streak
                      </p>
                      <Stats rows={summary.topics ?? []} />
                    </>
                  )}
                </section>
              )}
              {chosen && page === "roadmaps" && (
                <section className="ad-box">
                  <div className="ad-line">
                    <h2>{chosen.title}</h2>
                    <button onClick={() => select(undefined)}>
                      <X />
                    </button>
                  </div>
                  <div className="ad-actions">
                    <button
                      onClick={() =>
                        change("draft", undefined, { roadmap: chosen.id })
                      }
                    >
                      New version
                    </button>
                    {draft && (
                      <select
                        aria-label="Roadmap version"
                        value={draft.id}
                        onChange={(e) => choose(e.target.value)}
                      >
                        {versions.map((v) => (
                          <option key={v.id} value={v.id}>
                            Version {v.version} ·{" "}
                            {v.published_at ? "Published" : "Draft"}
                          </option>
                        ))}
                      </select>
                    )}
                    {draft && !draft.published_at && (
                      <>
                        <button
                          onClick={() =>
                            change("module", undefined, {
                              version: draft.id,
                              next:
                                1 +
                                data.modules.filter(
                                  (m) => m.version_id === draft.id,
                                ).length,
                            })
                          }
                        >
                          Add module
                        </button>
                        <button
                          onClick={() =>
                            save({ action: "publish", version: draft.id })
                          }
                        >
                          Publish
                        </button>
                      </>
                    )}
                  </div>
                  {draft &&
                    data.modules
                      .filter((m) => m.version_id === draft.id)
                      .sort((a, b) => a.position - b.position)
                      .map((m) => (
                        <details key={m.id}>
                          <summary>
                            {m.position}. {m.title}
                          </summary>
                          {data.placements
                            .filter((l) => l.module_id === m.id)
                            .sort((a, b) => a.position - b.position)
                            .map((l) => (
                              <div key={l.lesson_key}>
                                {
                                  data.lessons.find(
                                    (x) => x.key === l.lesson_key,
                                  )?.title
                                }
                              </div>
                            ))}
                          {!draft.published_at && (
                            <div className="ad-actions">
                              <button
                                onClick={() =>
                                  change("module", m, { version: draft.id })
                                }
                              >
                                Rename
                              </button>
                              <button
                                onClick={() =>
                                  change("place", undefined, { module: m.id })
                                }
                              >
                                Place lesson
                              </button>
                            </div>
                          )}
                        </details>
                      ))}
                </section>
              )}
              {page === "audit" ? (
                <Log rows={rows.slice(offset, offset + 20)} />
              ) : (
                <div className="ad-table">
                  <table>
                    <thead>
                      <tr>
                        <th>{page === "students" ? "Account" : "Title"}</th>
                        <th>Details</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(offset, offset + 20).map((r) => {
                        const id = r.slug ?? r.key ?? r.id;
                        const lesson = data.catalog?.find(
                          (l) => l.key === r.key,
                        );
                        return (
                          <tr key={id}>
                            <td>
                              <b>{r.name ?? r.title ?? r.email}</b>
                              <div>{r.email ?? r.key ?? r.slug ?? r.id}</div>
                            </td>
                            <td>
                              {r.archived_at
                                ? "Archived"
                                : page === "students"
                                  ? r.disabled
                                    ? "Suspended"
                                    : r.role === "admin"
                                      ? "Administrator"
                                      : new Date(r.accessUntil) > new Date()
                                        ? "Granted until " + date(r.accessUntil)
                                        : "Student"
                                  : page === "questions"
                                    ? data.topics.find(
                                        (t) => t.key === r.topic_key,
                                      )?.title +
                                      " · " +
                                      (r.sample_slot ? "Free" : "Premium")
                                    : page === "resources"
                                      ? r.kind
                                      : page === "lessons"
                                        ? (lesson?.topic ??
                                            r.topic ??
                                            "Unpublished") +
                                          (lesson?.free ? " · Free" : "")
                                        : page === "roadmaps"
                                          ? data.versions.filter(
                                              (v) => v.roadmap_id === r.id,
                                            ).length + " versions"
                                          : "OA topic"}
                            </td>
                            <td>
                              <div className="ad-actions">
                                {actions[page] && (
                                  <button
                                    onClick={() =>
                                      change(actions[page], {
                                        ...r,
                                        group: lesson?.topic,
                                      })
                                    }
                                  >
                                    Edit
                                  </button>
                                )}
                                {[
                                  "questions",
                                  "resources",
                                  "roadmaps",
                                  "lessons",
                                ].includes(page) && (
                                  <button
                                    disabled={busy}
                                    onClick={() =>
                                      save({
                                        action: "archive",
                                        kind: page,
                                        key: id,
                                        archived: !r.archived_at,
                                      })
                                    }
                                  >
                                    {r.archived_at ? "Restore" : "Archive"}
                                  </button>
                                )}
                                {["students", "roadmaps"].includes(page) && (
                                  <button
                                    onClick={() => {
                                      select(r);
                                      choose("");
                                      window.scrollTo(0, 0);
                                    }}
                                  >
                                    View <ChevronRight size={15} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="ad-line ad-foot">
                <span>{rows.length} records</span>
                <div className="ad-line">
                  <button disabled={!offset} onClick={() => move(offset - 20)}>
                    Previous
                  </button>
                  <button
                    disabled={offset + 20 >= rows.length}
                    onClick={() => move(offset + 20)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {edit && (
        <EditorForm
          editor={edit}
          save={save}
          close={() => form(undefined)}
          busy={busy}
          lookups={data}
        />
      )}
    </div>
  );
}
