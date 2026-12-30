import { JSDOM } from "jsdom";
import { buildSync } from "esbuild";
import assert from "node:assert/strict";
import catalog from "../server/catalog.json" with { type: "json" };
const { window: w } = new JSDOM('<div id="root"></div>', {
  url: "http://localhost/#practice",
  runScripts: "outside-only",
  pretendToBeVisual: true,
});
const d = w.document;
w.scrollTo = () => {};
w.fetch = async (path) => ({
  ok: true,
  json: async () =>
    path === "/api/auth/session"
      ? { user: { id: "student", name: "Student" } }
      : {
          lessons: catalog.lessons,
          topics: catalog.topics.map((t) => ({
            ...t,
            items: t.items.map(({ sample, ...item }) => ({
              ...item,
              free: !!sample,
            })),
          })),
        },
});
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
  const base = w.fetch;
  const [one, two] = catalog.topics[0].items;
  const attempts = [];
  w.fetch = async (path, init) => {
    if (path === "/api/progress") return { ok: true, json: async () => [] };
    if (!path.startsWith("/api/questions/")) return base(path);
    const { sample } = [one, two].find((q) => path.split("/")[3] === q.id);
    if (!init?.body)
      return {
        ok: true,
        json: async () => ({ prompt: sample.prompt, options: sample.options }),
      };
    const body = JSON.parse(init.body);
    attempts.push(body);
    if (attempts.length === 1) throw Error("Offline");
    return {
      ok: true,
      json: async () => ({
        correct: body.choice === sample.answer,
        solution: sample.solution,
      }),
    };
  };
  w.eval(bundle.outputFiles[0].text);
  await until(() => el(".problems .row button.text-left"));
  el(".problems .row button.text-left").click();
  await until(() => el(".answer"));
  const options = d.querySelectorAll(".answer");
  const wrong = options[(one.sample.answer + 1) % options.length];
  wrong.click();
  await until(() => el(".quiz-error button"));
  el(".quiz-error button").click();
  await until(() => el(".feedback.incorrect"));
  assert.equal(attempts[0].requestId, attempts[1].requestId);
  assert.ok(wrong.classList.contains("incorrect"));
  assert.ok(!el(".explain"));
  el(".quiz-actions button:last-child").click();
  await until(() => el(".explain"));
  el(".quiz-actions .primary").click();
  await until(() => !el(".feedback"));
  assert.ok(wrong.disabled);
  options[one.sample.answer].click();
  await until(() => el(".feedback.correct"));
  assert.ok(el(".answer.correct"));
  assert.match(el(".verdict").textContent, /2 attempts/);
  el(".quiz-actions .primary").click();
  await until(() => el(".quiz h2")?.textContent === two.title && el(".answer"));
  assert.ok(!el(".feedback"));
  d.querySelectorAll(".answer")[two.sample.answer].click();
  await until(() => el(".feedback.correct"));
  assert.equal(el(".quiz-actions .primary").textContent, "Back to problems");
  console.log(
    "PASS quiz feedback, network retry, explanation, retry, next and access limits",
  );
} finally {
  w.close();
}
