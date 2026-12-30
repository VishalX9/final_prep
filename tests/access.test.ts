import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/app.js";
import catalog from "../server/catalog.json" with { type: "json" };
test("catalog, grading and paid content boundary", async (t) => {
  const app = createApp();
  t.after(() => app.close());
  const r = await app.inject("/api/catalog");
  assert.equal(r.json().lessons.length, 49);
  assert.equal(r.json().topics.length, 6);
  assert.doesNotMatch(r.body, /"(sample|prompt|options|answer|solution)":/);
  const ids = new Set();
  for (const group of catalog.topics) {
    assert.equal(group.items.filter((x) => x.sample).length, 2);
    for (const q of group.items) {
      ids.add(q.id);
      const url = "/api/questions/" + q.id;
      const get = await app.inject(url);
      const post = (choice: number) =>
        app.inject({
          method: "POST",
          url: url + "/answer",
          payload: { choice },
        });
      if (q.sample) {
        assert.equal(get.statusCode, 200);
        assert.equal(get.json().prompt, q.sample.prompt);
        assert.equal((await post(q.sample.answer)).json().correct, true);
        assert.equal(
          (await post((q.sample.answer + 1) % 4)).json().correct,
          false,
        );
        assert.equal((await post(-1)).statusCode, 400);
      } else {
        assert.equal(get.statusCode, 403);
        assert.equal((await post(0)).statusCode, 403);
      }
    }
  }
  assert.equal(ids.size, 175);
});
