import { and, eq, gt, sql } from "drizzle-orm";
import type { DB, Access } from "./access.js";
import { activity, lessonProgress, resourceProgress } from "./db/schema.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { site } from "./config.js";
import { touch } from "./metrics.js";

const row = z.object({
  field: z
    .string()
    .max(90)
    .regex(
      /^(name|(?:done|marks|draft|errors|scores|rubrics|status|steps|story|sim|started|testDone|revealed|responses|tests|logs)_[\w-]+)$/,
    )
    .refine((x) => !/(?:__proto__|constructor|prototype)/.test(x)),
  stamp: z
    .string()
    .regex(/^\d{13}-[0-9a-f-]{1,64}$/)
    .refine((x) => Number(x.slice(0, 13)) <= Date.now() + 300000),
  payload: z
    .string()
    .max(120000)
    .refine((x) => {
      try {
        JSON.parse(x);
        return true;
      } catch {
        return false;
      }
    }),
});
type Field = { field: string; stamp?: string; payload: string };
// Serialize writes per student. Revision order tracks accepted writes, not device clocks.
export async function saveFields(tx: DB, id: string, rows: Field[]) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${id},2))`,
  );
  const {
    rows: [stats],
  } = await tx.execute(
    sql`select coalesce(max(revision),0) as rev,count(*) as total,coalesce(sum(pg_column_size(payload)),0) as bytes from activity_state where user_id=${id}`,
  );
  if (Number(stats.total) > 10000 || Number(stats.bytes) > 24000000)
    throw Error("Storage quota exceeded");
  let revision = BigInt(String(stats.rev)),
    unchanged = 0;
  for (const r of rows) {
    const value = JSON.parse(r.payload);
    const stamp = r.stamp ?? Date.now() + "-" + randomUUID();
    const updated = await tx
      .insert(activity)
      .values({
        user_id: id,
        field: r.field,
        payload: value,
        stamp,
        revision: ++revision,
      })
      .onConflictDoUpdate({
        target: [activity.user_id, activity.field],
        set: { stamp, payload: value, revision },
        setWhere: r.stamp
          ? sql`excluded.stamp collate "C" > activity_state.stamp collate "C"`
          : undefined,
      })
      .returning({ field: activity.field });
    if (!updated.length) {
      unchanged++;
      continue;
    }
    if (r.field.startsWith("steps_")) {
      const key = r.field.slice(6);
      if (/^session-\d+$/.test(key)) {
        if (value)
          await tx.execute(
            sql`insert into lesson_progress select ${id}::uuid,key,now() from lessons where key=${key} on conflict do nothing`,
          );
        else
          await tx
            .delete(lessonProgress)
            .where(
              and(
                eq(lessonProgress.user_id, id),
                eq(lessonProgress.lesson_key, key),
              ),
            );
      } else {
        if (value)
          await tx.execute(
            sql`insert into resource_progress select ${id}::uuid,key,now() from resources where key=${key} on conflict do nothing`,
          );
        else
          await tx
            .delete(resourceProgress)
            .where(
              and(
                eq(resourceProgress.user_id, id),
                eq(resourceProgress.resource_key, key),
              ),
            );
      }
    }
    if (/^(marks|done)_[qh]\d+$/.test(r.field)) {
      const key = r.field.split("_")[1];
      const column = r.field.startsWith("marks_")
        ? sql`saved_at`
        : sql`solved_at`;
      await tx.execute(
        sql`insert into question_progress(user_id,question_key,${column}) select ${id}::uuid,key,case when ${!!value} then now() else null end from questions where key=${key} on conflict(user_id,question_key) do update set ${column}=excluded.${column}`,
      );
    }
  }
  return { saved: true, unchanged };
}
export function syncRoutes(app: FastifyInstance, db: DB, access: Access) {
  app.addHook("preHandler", async (req, res) => {
    const u = await access.account(req);
    if (!u || !(await access.full(req))) return res.code(403).send();
    if (u.id !== req.headers["x-prepp-profile"]) return res.code(409).send();
  });
  app.get("/api/study-sync", async (req, res) => {
    const p = z
      .object({ since: z.coerce.number().int().min(-1).safe() })
      .safeParse(req.query);
    if (!p.success) return res.code(400).send();
    const rows = await db
      .select()
      .from(activity)
      .where(
        and(
          eq(activity.user_id, (await access.account(req))!.id),
          gt(activity.revision, BigInt(p.data.since)),
        ),
      )
      .orderBy(activity.revision);
    // Pre-sync accounts can already have relational progress. Bootstrap only missing fields.
    if (p.data.since === -1) {
      const uid = (await access.account(req))!.id;
      const previous =
        await db.execute(sql`select 'steps_'||lesson_key as field from lesson_progress where user_id=${uid}
      union all select 'steps_'||resource_key from resource_progress where user_id=${uid}
      union all select 'marks_'||question_key from question_progress where user_id=${uid} and saved_at is not null
      union all select 'done_'||question_key from question_progress where user_id=${uid} and solved_at is not null`);
      const existing = new Set(rows.map((r) => r.field));
      for (const { field } of previous.rows)
        if (typeof field === "string" && !existing.has(field))
          rows.unshift({
            field,
            user_id: uid,
            stamp: "0000000000000-0",
            payload: true,
            revision: 0n,
          });
    }
    return rows.map(({ field, stamp, payload, revision }) => ({
      field,
      stamp,
      payload: JSON.stringify(payload),
      revision: Number(revision),
    }));
  });
  app.post("/api/study-sync", { bodyLimit: 7500000 }, async (req, res) => {
    if (req.headers.origin !== site().origin) return res.code(403).send();
    const p = z.array(row).min(1).max(60).safeParse(req.body);
    if (!p.success) return res.code(400).send();
    const id = (await access.account(req))!.id;
    return db.transaction(async (tx) => {
      const result = await saveFields(tx, id, p.data);
      await touch(tx, id);
      return result;
    });
  });
}
