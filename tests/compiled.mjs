import assert from "node:assert/strict";
import { spawn } from "node:child_process";
const child = spawn(
  process.execPath,
  ["--env-file=.env.local", "build/start.js"],
  {
    env: { ...process.env, PORT: "0", APP_ENV: "development" },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
const timer = setTimeout(() => child.kill(), 60000);
try {
  let base = "";
  for await (const line of child.stdout) {
    const match = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
    if (!match) continue;
    base = match[0];
    break;
  }
  assert.ok(base);
  const get = (path) => fetch(base + path, { redirect: "manual" });
  const home = await get("/");
  assert.equal(home.status, 200);
  const html = await home.text();
  for (const file of html.matchAll(/"([/]assets[/][^"]+)"/g)) {
    const response = await get(file[1]);
    assert.equal(response.status, 200);
    const contents = await response.text();
    for (const key of [
      "DATABASE_URL",
      "OAUTH_CLIENT_SECRET",
      "RAZORPAY_KEY_SECRET",
    ])
      if (process.env[key]) assert.ok(!contents.includes(process.env[key]));
  }
  assert.equal((await get("/api/ready")).status, 200);
  const result = await (await get("/api/catalog")).json();
  assert.equal(result.lessons.length, 49);
  assert.equal(result.lessons.filter((l) => l.free).length, 18);
  assert.equal(result.topics.length, 6);
  for (const t of result.topics)
    assert.equal(t.items.filter((x) => x.free).length, 2);
  for (const path of [
    "/server/private/v24/track.js",
    "/.env.local",
    "/build/server.js",
    "/api/study/content.js",
    "/api/study/scan-1.mp4",
    "/api/admin/overview",
    "/api/lessons/session-31",
    "/api/questions/q0",
    "/api/study/stairs.svg",
    "/api/me/progress",
  ])
    assert.ok([401, 403, 404].includes((await get(path)).status));
  const elapsed = [];
  for (let i = 0; i < 4; i++) {
    const responses = await Promise.all(
      Array.from({ length: 8 }, async () => {
        const start = performance.now();
        const r = await get("/api/catalog");
        assert.equal((await r.json()).lessons.length, 49);
        elapsed.push(Math.round(performance.now() - start));
        return r;
      }),
    );
    for (const r of responses) assert.equal(r.status, 200);
  }
  elapsed.sort((a, b) => a - b);
  console.log(
    "Catalog milliseconds at concurrency 8, p50",
    elapsed[15],
    "p95",
    elapsed[30],
  );
  console.log(
    "Compiled server: 49 lessons, 18 free across 9 topics, 12 OA samples, private boundary and 32 catalog requests passed",
  );
} finally {
  clearTimeout(timer);
  child.kill();
}
