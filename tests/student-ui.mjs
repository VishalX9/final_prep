import { JSDOM } from "jsdom";
import { buildSync } from "esbuild";
import assert from "node:assert/strict";
import catalog from "../server/catalog.json" with { type: "json" };
const { window: w } = new JSDOM('<div id="root"></div>', {
  url: "http://localhost/",
  runScripts: "outside-only",
  pretendToBeVisual: true,
});
const d = w.document;
w.scrollTo = () => {};
w.fetch = async (path) => ({
  ok: true,
  json: async () =>
    path === "/api/auth/session"
      ? { user: null }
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
  w.eval(bundle.outputFiles[0].text);
  await until(() => el(".hero"));
  assert.equal(d.querySelectorAll(".tree-node").length, 4);
  assert.ok(!el('a[href="/admin"]'));
  const login = el('nav a[aria-label="Sign in with Google"]');
  assert.equal(login.getAttribute("href"), "/api/auth/google");
  assert.ok(login.querySelector("svg"));
  assert.equal(login.textContent.trim(), "Sign in");
  el(".theme").click();
  await until(() => d.documentElement.classList.contains("night"));
  el('.hero a[href="#practice"]').click();
  await until(() => el(".problems"));
  assert.equal(d.querySelectorAll("aside button").length, 6);
  el(".fold").click();
  await until(() => el(".folded"));
  const select = el(".mobileTopic");
  select.value = "1";
  select.dispatchEvent(new w.Event("change", { bubbles: true }));
  await until(
    () => el(".sectionTitle h2").textContent === catalog.topics[1].topic,
  );
  el('[aria-label="Locked solution"]').click();
  await until(() => el(".pro-page"));
  assert.ok(el('.pro-plan a[href="/api/auth/google"]'));
  assert.equal(el(".pro-back").hash, "#practice-1");
  el(".pro-back").click();
  await until(() => el(".tools"));
  el(".tools button:nth-child(2)").click();
  await until(() => d.querySelectorAll(".problems .row").length === 2);
  assert.ok(!el('[aria-label="Locked solution"]'));
  el('nav a[href="#roadmap"]').click();
  await until(() => el('[aria-label="Roadmap completion"]'));
  console.log("PASS student navigation, theme, topics, free filter and locks");
} finally {
  w.close();
}
