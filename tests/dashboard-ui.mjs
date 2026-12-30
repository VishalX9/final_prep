import { JSDOM } from "jsdom";
import { buildSync } from "esbuild";
import assert from "node:assert/strict";
import catalog from "../server/catalog.json" with { type: "json" };
const { window: w } = new JSDOM('<div id="root"></div>', {
  url: "http://localhost/#dashboard",
  runScripts: "outside-only",
  pretendToBeVisual: true,
});
const d = w.document;
import { readFileSync } from "node:fs";
const raw = readFileSync("server/private/v24/track.js", "utf8").split("\n")[0];
const track = JSON.parse(raw.slice(raw.indexOf("=") + 1).replace(/;$/, ""));
const lessons = track.map((l, i) => ({
  ...l,
  topic: "SQL",
  free: i < 2 || i === 4,
}));
const clips = track
  .flatMap((l) => l.videos)
  .map((v) => ({
    ...v,
    title: v.focus,
    kind: "video",
    start: v.start_seconds,
    end: v.stop_seconds,
  }));
const endpoints = {
  "/api/auth/session": {
    user: { id: "student", name: "Test Student", role: "student" },
  },
  "/api/catalog": { lessons, topics: catalog.topics, resume: "session-1" },
  "/api/progress": ["session-31", "q0", "saveq1"],
  "/api/lessons/session-1": { ...track[1], links: clips },
  "/api/me/notes": [],
  "/api/me/activity": { saved: true },
};
w.scrollTo = () => {};
w.fetch = async (url, options = {}) => {
  if (url === "/api/me/notes" && options.body) {
    const saved = {
      ...JSON.parse(options.body),
      version: "new",
      title: "SQL",
      updated: new Date().toISOString(),
    };
    endpoints[url] = [saved];
    return { ok: true, json: async () => saved };
  }
  return { ok: true, json: async () => endpoints[url] };
};
const bundle = buildSync({
  entryPoints: ["src/main.tsx"],
  bundle: true,
  write: false,
  loader: { ".css": "empty" },
});
const until = async (test) => {
  for (let i = 0; i < 100; i++) {
    if (test()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw Error(d.body.textContent.slice(0, 300));
};
const el = (s) => d.querySelector(s);
try {
  w.eval(bundle.outputFiles[0].text);
  await until(() => el(".s-next"));
  assert.equal(el(".s-next").hash, "#lesson-1");
  assert.equal(el(".s-stats b").textContent, "1 / 49");
  assert.equal(el(".s-stats .completion-ring").textContent, "2%");
  assert.equal(
    el('.s-stats a[href="#practice"] .completion-ring').textContent,
    "1%",
  );
  assert.equal(
    el('.s-list a[href="#practice-0"] .completion-ring').textContent,
    "3%",
  );
  assert.equal(
    el('.s-list a[href="#practice-1"] .completion-ring').textContent,
    "0%",
  );
  assert.ok(el(".s-access").textContent.includes("premium locked"));
  el(".s-next").click();
  await until(() => el("iframe"));
  assert.equal(el(".syllabus [aria-current]").hash, "#lesson-1");
  assert.equal(el(".lesson-actions a").hash, "#lesson-31");
  assert.equal(
    el(".lesson-actions a:last-child").hash,
    "#lesson-" + lessons[4].session,
  );
  assert.ok(el(".syllabus .restricted"));
  await until(() => el(".notebook textarea"));
  const box = el(".notebook textarea");
  Object.getOwnPropertyDescriptor(
    w.HTMLTextAreaElement.prototype,
    "value",
  ).set.call(box, "Review SQL joins");
  box.dispatchEvent(new w.Event("input", { bubbles: true }));
  await until(() => !el(".note-actions button").disabled);
  el(".note-actions button").click();
  await until(() => el(".notebook").textContent.includes("Saved to My notes"));
  const list = d.querySelectorAll(".playlist button");
  assert.equal(list.length, clips.length);
  for (const [i, v] of clips.entries()) {
    list[i].click();
    await until(() => list[i].getAttribute("aria-pressed") === "true");
    const iframe = new URL(el("iframe").src);
    assert.equal(
      iframe.pathname,
      "/embed/" + new URL(v.url).searchParams.get("v"),
    );
    assert.equal(iframe.searchParams.get("start"), String(v.start));
    assert.equal(
      iframe.searchParams.get("end"),
      v.end == null ? null : String(v.end),
    );
    assert.equal(
      new URL(el(".screen a").href).searchParams.get("t"),
      v.start + "s",
    );
  }
  w.location.hash = "dashboard";
  await until(() => el(".notes-link"));
  assert.equal(el(".notebook"), null);
  el(".notes-link").click();
  await until(() => el(".notebook p")?.textContent === "Review SQL joins");
  assert.equal(el(".notebook a").hash, "#lesson-1");
  assert.equal(w.location.hash, "#notes");
  el(".notes-page .return").click();
  await until(() => el(".notes-link"));
  console.log(
    "PASS progress, resume, premium labels and",
    clips.length,
    "clip destinations",
  );
} finally {
  w.close();
}
