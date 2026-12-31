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
    user: {
      id: "student",
      name: "Test Student",
      role: "student",
      testAmount: 500,
    },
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
  assert.doesNotMatch(
    d.body.textContent,
    /premium locked|Full access|Free plan|Razorpay/,
  );
  el(".s-next").click();
  await until(() => el(".playlist a"));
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
  assert.equal(el("iframe, video"), null);
  const list = d.querySelectorAll(".playlist a");
  assert.equal(list.length, clips.length);
  for (const [i, v] of clips.entries()) {
    const id = new URL(v.url).searchParams.get("v");
    assert.equal(list[i].href, "https://www.youtube.com/watch?v=" + id + "&t=" + v.start + "s");
    assert.equal(list[i].target, "_blank");
    assert.ok(list[i].relList.contains("noopener"));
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
  // The provider widget is simulated here. Gateway API tests run separately.
  w.AbortSignal = AbortSignal;
  let widget;
  w.Razorpay = class {
    constructor(options) {
      this.options = options;
    }
    open() {
      widget = this.options;
    }
  };
  endpoints["/api/order"] = {
    key: "rzp_test_fixture",
    order_id: "order_demo",
    amount: 500,
    currency: "INR",
  };
  endpoints["/api/verify"] = { paid: false };
  endpoints["/api/check"] = { paid: true };
  endpoints["/api/test-pass/reset"] = { paid: false };
  el(".s-next").click();
  await until(() => el(".syllabus .restricted"));
  const lockedTitle = el(".syllabus .restricted").textContent;
  el(".syllabus .restricted").click();
  await until(() => el(".pro-page"));
  assert.equal(el(".pro-pick strong").textContent, lockedTitle);
  assert.equal(el(".pro-back").hash, "#lesson-1");
  const primary = () => el(".pro-plan button.primary");
  await until(() => primary()?.textContent.includes("₹5"));
  assert.match(d.body.textContent, /Netbanking → Yes Bank/);
  primary().click();
  await until(() => widget);
  assert.equal(widget.amount, 500);
  widget.modal.ondismiss();
  await until(() => !primary().disabled);
  widget = null;
  primary().click();
  await until(() => widget);
  widget.handler({});
  await until(() => d.body.textContent.includes("Awaiting confirmation"));
  el(".pro-actions button").click();
  await until(() =>
    el(".pro-actions button:last-child")?.textContent.includes(
      "Reset test pass",
    ),
  );
  el(".pro-actions button:last-child").click();
  await until(() => primary()?.textContent.includes("₹5"));
  console.log("PASS test checkout, dismissal, pending, check and reset");
  console.log(
    "PASS progress, resume, premium flow and",
    clips.length,
    "clip destinations",
  );
} finally {
  w.close();
}
