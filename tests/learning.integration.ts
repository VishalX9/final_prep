import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { connect } from "../server/db/connect.js";
import { sessions, users } from "../server/db/schema.js";
import catalog from "../server/catalog.json" with { type: "json" };
const { db, pool } = await connect(true);
const rollback = new Error("rollback");
try {
  await db.transaction(async (tx) => {
    let grant: { id: string; until: number } | undefined;
    const app = createApp(tx, () => grant);
    try {
      const [a, b] = await tx.insert(users).values([{}, {}]).returning();
      const cookies = [randomUUID(), randomUUID(), randomUUID()];
      await tx.insert(sessions).values(
        cookies.map((v, i) => ({
          user_id: i === 2 ? b.id : a.id,
          digest: createHash("sha256").update(v).digest("base64url"),
          expires_at: new Date(Date.now() + 600000),
        })),
      );
      const request = (
        url: string,
        device = 0,
        payload?: object,
        uid = device === 2 ? b.id : a.id,
      ) =>
        app.inject({
          method: payload ? "POST" : "GET",
          url: "/api/" + url,
          cookies: { prepp_sid: cookies[device] },
          headers: { origin: "http://127.0.0.1:5173", "x-prepp-user": uid },
          payload,
        });
      const note = {
        key: "session-31",
        body: "Private SQL reminder",
        version: null,
      };
      assert.equal(
        (await request("me/notes", 0, { ...note, key: "session-2" }))
          .statusCode,
        403,
      );
      const first = (await request("me/notes", 0, note)).json();
      assert.ok(first.version);
      assert.equal((await request("me/notes", 1)).json()[0].body, note.body);
      assert.deepEqual((await request("me/notes", 2)).json(), []);
      assert.equal(
        (await request("me/notes", 2, { ...note, version: first.version }))
          .statusCode,
        409,
      );
      const edit = { ...note, version: first.version, body: "Updated" };
      const updated = (await request("me/notes", 1, edit)).json();
      assert.ok(updated.version);
      assert.equal((await request("me/notes", 0, edit)).statusCode, 409);
      assert.equal(
        (
          await request("me/notes", 0, {
            ...note,
            body: "",
            version: updated.version,
          })
        ).statusCode,
        200,
      );
      assert.deepEqual((await request("me/notes")).json(), []);
      const list = await request("catalog");
      assert.doesNotMatch(list.body, /"(prompt|content|solution|answer)":/);
      assert.deepEqual(
        list.json().lessons.map(({ session, title, phase }: any) => ({
          session,
          title,
          phase,
        })),
        catalog.lessons,
      );
      assert.deepEqual(
        list
          .json()
          .topics.map((t: any) => t.items.map((q: any) => [q.id, q.free])),
        catalog.topics.map((t) => t.items.map((q) => [q.id, !!q.sample])),
      );
      assert.ok((await request("lessons/session-31")).json().primer);
      assert.equal((await request("lessons/session-2")).statusCode, 403);
      assert.equal((await request("questions/q2")).statusCode, 403);
      assert.equal(
        (await request("questions/q2/answer", 0, { choice: 1 })).statusCode,
        403,
      );
      assert.equal(
        (await request("progress", 0, undefined, b.id)).statusCode,
        401,
      );
      assert.equal(
        (await request("progress", 0, { key: "q2", value: true })).statusCode,
        400,
      );
      assert.equal(
        (await request("questions/q0/answer", 0, { choice: -1 })).statusCode,
        400,
      );
      const choice = catalog.topics[0].items[0].sample!.answer;
      assert.equal(
        (
          await request("questions/q0/answer", 0, { choice: (choice + 1) % 4 })
        ).json().correct,
        false,
      );
      assert.deepEqual((await request("progress", 1)).json(), []);
      assert.ok(
        (await request("questions/q0/answer", 0, { choice })).json().correct,
      );
      for (const key of ["saveq0", "session-31"])
        assert.equal(
          (await request("progress", 0, { key, value: true })).statusCode,
          200,
        );
      assert.deepEqual((await request("progress", 1)).json().sort(), [
        "q0",
        "saveq0",
        "session-31",
      ]);
      assert.deepEqual((await request("progress", 2)).json(), []);
      for (const key of ["saveq0", "session-31"])
        await request("progress", 1, { key, value: false });
      assert.deepEqual((await request("progress")).json(), ["q0"]);
      grant = { id: a.id, until: Date.now() + 600000 };
      assert.equal((await request("catalog")).json().fullAccess, true);
      assert.equal((await request("questions/q2")).statusCode, 200);
      assert.equal(
        (await request("questions/q2/answer", 0, { choice: 0 })).statusCode,
        200,
      );
      assert.equal((await request("lessons/session-2")).statusCode, 200);
      assert.equal(
        (await request("progress", 0, { key: "session-2", value: true }))
          .statusCode,
        200,
      );
      assert.equal(
        (await request("questions/q2", 2, undefined, a.id)).statusCode,
        403,
      );
      assert.equal(
        (await request("progress", 2, { key: "session-2", value: true }))
          .statusCode,
        403,
      );
      grant.until = Date.now() - 1;
      assert.equal((await request("questions/q2")).statusCode, 403);
      grant = undefined;
      assert.equal((await request("lessons/session-2")).statusCode, 403);
      assert.equal((await request("me/logout-others", 0, {})).statusCode, 200);
      assert.equal((await request("progress", 1)).statusCode, 401);
      assert.equal((await request("questions/q0", 1)).statusCode, 401);
      assert.equal((await request("questions/q0", 0)).statusCode, 200);
      assert.equal((await request("progress", 2)).statusCode, 200);
      throw rollback;
    } finally {
      await app.close();
    }
  });
} catch (e) {
  if (e !== rollback) throw e;
  console.log(
    "PASS: catalog, locks, grading, bookmarks, lesson completion, two sessions and account isolation. Rolled back.",
  );
} finally {
  await pool.end();
}
