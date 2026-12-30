import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { roadmap, type DB } from "./access.js";

const source = (name: string) =>
  readFileSync("server/private/v24/" + name + ".js", "utf8");
const content = source("content");
const split = content.indexOf("=") + 1;
const fixed = JSON.parse(content.slice(split));
// Never return the embedded OA bank, even when the database is unavailable.
fixed[2] = null;
const app = source("app").replace(
  "db[k].map((_,i)=>k+i)",
  "['q','h'].includes(k)?Object.keys(db[k]).map(i=>k+i):db[k].map((_,i)=>k+i)",
);
const main = source("main").replaceAll("db[k].length", "ids(k).length");
const oa = source("oa");
const oaStart = oa.indexOf("const oaState");
if (oaStart < 0 || !app.includes("Object.keys(db[k])"))
  throw Error("Unsupported study renderer");
type Question = { key: string; item: Record<string, unknown> };
async function bank(db: DB, prefix: string) {
  const rows =
    await db.execute<Question>(sql`select q.key,q.content||jsonb_build_object('title',q.title,'topic',t.title,'difficulty',q.difficulty,'code',coalesce(q.content->>'code',q.key)) as item
 from questions q join topics t on t.key=q.topic_key where q.archived_at is null and left(q.key,1)=${prefix} order by q.topic_key,q.position`);
  // Keep original IDs across archives. Never renumber saved answers.
  const items: Record<string, unknown> = {};
  for (const { key, item } of rows.rows) items[key.slice(1)] = item;
  return Object.keys(items).every((k, i) => String(i) === k)
    ? Object.values(items)
    : items;
}
type TrackRow = { key: string; item: Record<string, unknown> };
async function track(db: DB) {
  const order = await roadmap(db);
  const rows =
    await db.execute<TrackRow>(sql`select l.key,l.body||jsonb_build_object(
 'session',l.legacy_session,'title',l.title,
 'videos',coalesce(jsonb_agg(r.content||jsonb_build_object('focus',r.title) order by lr.position) filter(where r.kind='video'),'[]'),
 'external_practice',coalesce(jsonb_agg(r.content||jsonb_build_object('label',r.title,'focus',r.title) order by lr.position) filter(where r.kind='practice'),'[]')
 ) as item from lessons l left join lesson_resources lr on l.key=lr.lesson_key
 left join resources r on lr.resource_key=r.key and r.archived_at is null
 where l.archived_at is null group by l.key`);
  const map = new Map(rows.rows.map((r) => [r.key, r.item]));
  return order.flatMap(({ key, phase, topic }, i) => {
    const item = map.get(key);
    return item
      ? [
          {
            existing_activities: [],
            subphase_name: topic,
            standard_day: i + 1,
            sprint_day: i + 1,
            ...item,
            phase,
          },
        ]
      : [];
  });
}
export async function studyScript(db: DB, name: string) {
  if (name === "main.js") return main;
  if (name === "app.js") return app;
  if (name === "content.js") {
    const data = fixed.slice();
    data[2] = await bank(db, "q");
    return content.slice(0, split) + JSON.stringify(data);
  }
  if (name === "track.js") {
    return db.transaction(
      async (tx) =>
        "const track=" +
        JSON.stringify(await track(tx)) +
        ";\nconst arithmetic=" +
        JSON.stringify(await bank(tx, "h")) +
        ";",
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }
  if (name === "oa.js") {
    const rows = await db.execute(
      sql`select q.key from questions q where q.archived_at is null order by q.topic_key,q.position`,
    );
    return (
      "const oaIds=" +
      JSON.stringify(rows.rows.map((r) => r.key)) +
      ".filter(x=>get(x)),oaTopic=x=>get(x)?.topic,oaTopics=[...new Set(oaIds.map(oaTopic))];\n" +
      oa.slice(oaStart).replace("6 topics", "'+oaTopics.length+' topics")
    );
  }
}
