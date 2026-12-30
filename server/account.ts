import { and, eq, gt, ne, sql, isNull } from "drizzle-orm";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { type Access, type DB, roadmap } from "./access.js";
import {
  lessonNotes,
  lessons,
  profiles,
  sessions,
  users,
  lessonResources,
  resources,
  watch,
  resourceProgress,
  audit,
} from "./db/schema.js";
import { summary, touch } from "./metrics.js";
import { site } from "./config.js";
import { saveFields } from "./sync.js";

export function accountRoutes(app: FastifyInstance, db: DB, access: Access) {
  const uid = (r: FastifyRequest) => r.headers["x-prepp-user"] as string;
  const digest = (r: FastifyRequest) =>
    createHash("sha256").update(r.cookies.prepp_sid!).digest("base64url");
  app.addHook("preHandler", async (r, res) => {
    const u = await access.account(r);
    if (!u) return res.code(401).send();
    if (
      u.id !== uid(r) ||
      (r.method !== "GET" && r.headers.origin !== site().origin)
    )
      return res.code(403).send();
  });
  app.get("/api/me/notes", async (r) =>
    db
      .select({
        key: lessonNotes.lesson_key,
        title: lessons.title,
        body: lessonNotes.body,
        version: lessonNotes.version,
        updated: lessonNotes.updated_at,
      })
      .from(lessonNotes)
      .innerJoin(lessons, eq(lessons.key, lessonNotes.lesson_key))
      .where(eq(lessonNotes.user_id, uid(r)))
      .orderBy(sql`${lessonNotes.updated_at} desc`),
  );
  app.post("/api/me/notes", { bodyLimit: 65536 }, async (r, res) => {
    const parsed = z
      .object({
        key: z.string().regex(/^session-[0-9]+$/),
        body: z.string().trim().max(10000),
        version: z.uuid().nullable(),
      })
      .strict()
      .safeParse(r.body);
    if (!parsed.success) return res.code(400).send();
    const { key, body, version } = parsed.data;
    const owner = uid(r);
    const where = and(
      eq(lessonNotes.user_id, owner),
      eq(lessonNotes.lesson_key, key),
      version ? eq(lessonNotes.version, version) : undefined,
    );
    if (!body) {
      if (!version) return res.code(400).send();
      const deleted = await db.delete(lessonNotes).where(where).returning();
      return deleted.length ? { deleted: true } : res.code(409).send();
    }
    const entry = (await roadmap(db)).find((l) => l.key === key);
    if (!entry || (!entry.free && !(await access.full(r))))
      return res.code(403).send();
    const [saved] = version
      ? await db
          .update(lessonNotes)
          .set({
            body,
            version: sql`gen_random_uuid()`,
            updated_at: new Date(),
          })
          .where(where)
          .returning()
      : await db
          .insert(lessonNotes)
          .values({ lesson_key: key, user_id: owner, body })
          .onConflictDoNothing()
          .returning();
    if (!saved) return res.code(409).send();
    return { version: saved.version, body: saved.body };
  });
  app.get("/api/me", async (r) => {
    const id = uid(r);
    const [p] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.user_id, id));
    const current = await db
      .select({
        created: sessions.created_at,
        expires: sessions.expires_at,
        current: sql<boolean>`${sessions.digest}=${digest(r)}`,
      })
      .from(sessions)
      .where(
        and(eq(sessions.user_id, id), gt(sessions.expires_at, new Date())),
      );
    const user = (await access.account(r))!;
    return {
      user: { id: user.id, name: user.name, role: user.role },
      profile: p,
      sessions: current,
      fullAccess: await access.full(r),
    };
  });
  app.post("/api/me/name", async (r, res) => {
    const p = z
      .object({ name: z.string().trim().min(1).max(80) })
      .safeParse(r.body);
    if (!p.success) return res.code(400).send();
    await db
      .update(users)
      .set({ display_name: p.data.name })
      .where(eq(users.id, uid(r)));
    return { ok: true };
  });
  app.post("/api/me/logout-others", async (r) => {
    await db
      .delete(sessions)
      .where(and(eq(sessions.user_id, uid(r)), ne(sessions.digest, digest(r))));
    return { ok: true };
  });
  // Disable access immediately. Retention and permanent erasure require owner review.
  app.post("/api/me/deletion-request", async (r, res) => {
    const id = uid(r);
    if (
      (await access.account(r))?.role !== "student" ||
      !z.object({ confirm: z.literal("REQUEST DELETION") }).safeParse(r.body)
        .success
    )
      return res.code(400).send();
    await db.transaction(async (tx) => {
      await tx
        .insert(profiles)
        .values({ user_id: id, disabled_at: new Date() })
        .onConflictDoUpdate({
          target: profiles.user_id,
          set: { disabled_at: new Date() },
        });
      await tx.delete(sessions).where(eq(sessions.user_id, id));
      await tx
        .insert(audit)
        .values({ actor_id: id, action: "deletion-request", target: id });
    });
    return res.code(202).send({ requested: true });
  });
  app.get("/api/me/progress", async (r) => summary(db, uid(r)));
  app.post("/api/me/activity", async (r, res) => {
    const p = z
      .object({
        lesson: z.string().max(90),
        resource: z.string().max(90).optional(),
        seconds: z.number().int().min(0).max(86400).optional(),
        completed: z.boolean().optional(),
      })
      .strict()
      .safeParse(r.body);
    if (!p.success) return res.code(400).send();
    const { lesson, resource, seconds, completed } = p.data,
      id = uid(r);
    const query = z
      .object({
        roadmap: z
          .string()
          .regex(/^[a-zA-Z0-9_-]{1,80}$/)
          .default("placement"),
      })
      .safeParse(r.query);
    if (!query.success) return res.code(400).send();
    const entry = (await roadmap(db, query.data.roadmap)).find(
      (l) => l.key === lesson,
    );
    if (!entry || (!entry.free && !(await access.full(r))))
      return res.code(403).send();
    if (resource) {
      const [linked] = await db
        .select({ key: resources.key })
        .from(lessonResources)
        .innerJoin(resources, eq(lessonResources.resource_key, resources.key))
        .where(
          and(
            eq(lessonResources.lesson_key, lesson),
            eq(resources.key, resource),
            isNull(resources.archived_at),
          ),
        );
      if (!linked) return res.code(404).send();
    }
    await db.transaction(async (tx) => {
      const resume = { resume_lesson: lesson, resume_at: new Date() };
      await tx
        .insert(profiles)
        .values({ user_id: id, ...resume })
        .onConflictDoUpdate({ target: profiles.user_id, set: resume });
      if (resource) {
        if (seconds !== undefined)
          await tx
            .insert(watch)
            .values({ user_id: id, resource_key: resource, seconds })
            .onConflictDoUpdate({
              target: [watch.user_id, watch.resource_key],
              set: { seconds, updated_at: new Date() },
            });
        if (completed !== undefined)
          await saveFields(tx, id, [
            { field: "steps_" + resource, payload: JSON.stringify(completed) },
          ]);
      }
      await touch(tx, id);
    });
    return { saved: true };
  });
}
