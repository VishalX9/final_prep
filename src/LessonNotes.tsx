import React, { useState, useEffect } from "react";
import { NotebookPen, ArrowRight } from "lucide-react";

type Note = {
  key: string;
  title: string;
  body: string;
  version: string;
  updated: string;
};
type Draft = { body: string; version: string | null };
const drafts = new Map<string, Draft>();
export function LessonNotes({
  userId,
  lessonKey,
  available,
}: {
  userId: string;
  lessonKey?: string;
  available?: string[];
}) {
  const [notes, setNotes] = useState<Note[]>();
  const [draft, edit] = useState<Draft>({ body: "", version: null });
  const [message, tell] = useState("");
  const [pending, wait] = useState(false);
  const [revision, reload] = useState(0);
  const id = userId + ":" + lessonKey;
  const headers = {
    "X-Prepp-User": userId,
    "Content-Type": "application/json",
  };
  useEffect(() => {
    let live = true;
    fetch("/api/me/notes", { headers })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const rows: Note[] = await r.json();
        if (!live) return;
        const note = rows.find((n) => n.key === lessonKey);
        setNotes(rows);
        edit(
          drafts.get(id) ?? {
            body: note?.body ?? "",
            version: note?.version ?? null,
          },
        );
        tell(drafts.has(id) ? "Unsaved draft" : "");
      })
      .catch(() => {
        if (live) tell("Could not load notes.");
      });
    return () => {
      live = false;
    };
  }, [revision, id]);
  const dirty = drafts.has(id);
  useEffect(() => {
    if (!dirty) return;
    function protect(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);
  async function save(remove = false) {
    if (remove && !confirm("Delete your saved note for this lesson?")) return;
    wait(true);
    try {
      const r = await fetch("/api/me/notes", {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...draft,
          key: lessonKey,
          body: remove ? "" : draft.body,
        }),
      });
      if (r.status === 409) {
        tell(
          "Changed on another device. Copy your draft before reloading the saved note.",
        );
        return;
      }
      if (!r.ok) throw Error();
      const result = await r.json();
      edit({ body: result.body ?? "", version: result.version ?? null });
      drafts.delete(id);
      tell(remove ? "Deleted" : "Saved to My notes");
    } catch {
      tell("Could not save. Please retry.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="panel notebook">
      {lessonKey ? (
        <h2>
          <NotebookPen size={19} /> My notes
        </h2>
      ) : (
        <h1>My notes</h1>
      )}
      {!notes ? (
        <div>
          {message || "Loading notes…"}{" "}
          {message && (
            <button onClick={() => reload((n) => n + 1)}>Retry</button>
          )}
        </div>
      ) : lessonKey ? (
        <>
          <textarea
            aria-label="Private lesson note"
            placeholder="Write down a key idea, example or question to revisit…"
            rows={5}
            maxLength={10000}
            disabled={pending}
            value={draft.body}
            onChange={(e) => {
              const next = { ...draft, body: e.target.value };
              drafts.set(id, next);
              edit(next);
              tell("Unsaved draft");
            }}
          />
          <div className="note-actions">
            <button
              className="primary"
              disabled={pending || !dirty || !draft.body.trim()}
              onClick={() => save()}
            >
              Save note
            </button>
            {draft.version && (
              <button disabled={pending} onClick={() => save(true)}>
                Delete
              </button>
            )}
            {dirty && (
              <button
                disabled={pending}
                onClick={() => {
                  if (
                    confirm("Discard your draft and reload the saved note?")
                  ) {
                    drafts.delete(id);
                    setNotes(undefined);
                    reload((n) => n + 1);
                  }
                }}
              >
                Discard draft
              </button>
            )}
            <span role="status">
              {pending ? "Saving…" : message || "Private to you"}
            </span>
          </div>
        </>
      ) : notes.length ? (
        notes.map((n) => (
          <details key={n.key}>
            <summary>
              {n.title}
              <time>{new Date(n.updated).toLocaleDateString()}</time>
            </summary>
            <p>{n.body}</p>
            {available?.includes(n.key) && (
              <a href={"#lesson-" + n.key.slice(8)}>
                Open lesson <ArrowRight size={15} />
              </a>
            )}
          </details>
        ))
      ) : (
        <span>Save notes in any lesson to review them here.</span>
      )}
    </section>
  );
}
