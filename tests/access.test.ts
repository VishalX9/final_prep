import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/app.js";
import catalog from "../server/catalog.json" with { type: "json" };
import type { DB } from "../server/access.js";
import { site } from "../server/config.js";

test("the app cannot start with a missing database", () => {
  assert.throws(() => createApp(undefined as unknown as DB), /database/);
});
test("guests cannot retrieve, grade or open any question or lesson", async () => {
  const ids = new Set();
  // A guest denial must happen before a query can read course content.
  const db = new Proxy({} as DB, {
    get() {
      throw Error("unexpected database query");
    },
  });
  for (const group of catalog.topics) {
    const app = createApp(db);
    try {
      assert.equal(group.items.filter((q) => q.sample).length, 2);
      for (const q of group.items) {
        ids.add(q.id);
        const url = "/api/questions/" + q.id;
        const read = await app.inject(url);
        assert.equal(read.statusCode, 401);
        assert.equal(
          (
            await app.inject({
              method: "POST",
              url: url + "/answer",
              headers: { origin: site().origin },
              payload: { choice: 0 },
            })
          ).statusCode,
          401,
        );
      }
    } finally {
      await app.close();
    }
  }
  assert.equal(ids.size, 175);
  const app = createApp(db);
  try {
    for (const l of catalog.lessons)
      assert.equal(
        (await app.inject("/api/lessons/session-" + l.session)).statusCode,
        401,
      );
  } finally {
    await app.close();
  }
});
