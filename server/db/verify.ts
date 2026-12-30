import type { PoolClient } from "pg";
import assert from "node:assert/strict";
import { getTableName, is, Table } from "drizzle-orm";
import * as schema from "./schema.js";

export async function verify(client: PoolClient) {
  const tables = Object.values(schema)
    .filter((t) => is(t, Table))
    .map((t) => getTableName(t));
  const found = await client.query(
    "select tablename from pg_tables where schemaname='public' and tablename=any($1::text[])",
    [tables],
  );
  assert.equal(found.rowCount, tables.length);
  await client.query("BEGIN");
  try {
    const topic = crypto.randomUUID();
    await client.query("insert into topics(key,title) values ($1,$1)", [topic]);
    const insert = (slot: number | null) =>
      client.query(
        "insert into questions(key,topic_key,title,position,sample_slot,content) values(gen_random_uuid()::text,$1,$1,$2,$3,'{}')",
        [topic, ++position, slot],
      );
    let position = 0;
    for (const slot of [1, 2, null, null]) await insert(slot);
    for (const [slot, code] of [
      [3, "23514"],
      [1, "23505"],
    ] as const) {
      await client.query("savepoint invalid_slot");
      await assert.rejects(insert(slot), { code });
      await client.query("rollback to invalid_slot");
    }
    const {
      rows: [student],
    } = await client.query(
      "insert into users default values returning id,role",
    );
    assert.equal(student.role, "student");
    await client.query(
      "insert into activity_state(user_id,field,stamp) values ($1,$2,$3)",
      [student.id, "test", "test"],
    );
    await assert.rejects(
      client.query(
        "insert into sessions(digest,user_id,expires_at) values(gen_random_uuid()::text,gen_random_uuid(),now())",
      ),
      { code: "23503" },
    );
  } finally {
    await client.query("ROLLBACK");
  }
  console.log(
    tables.length,
    "tables verified, constraints passed, test writes rolled back",
  );
}
