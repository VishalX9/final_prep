import { and, eq, sql, isNull, desc } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { site } from "./config.js";
import type { Access, DB } from "./access.js";
import { summary } from "./metrics.js";
import * as s from "./db/schema.js";

const uuid = z.string().uuid();
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const title = z.string().trim().min(1).max(180);
const position = z.number().int().min(0).max(100000);
const text = z.string().trim().min(1).max(12000);
const query = z.object({
  offset: z.coerce.number().int().nonnegative().max(1000000).default(0),
});
const archive = z.object({
  action: z.literal("archive"),
  kind: z.enum(["questions", "lessons", "resources", "roadmaps"]),
  key,
  archived: z.boolean(),
});
const command = z.discriminatedUnion("action", [
  archive,
  z
    .object({
      action: z.literal("student"),
      user: uuid,
      disabled: z.boolean().optional(),
      accessUntil: z.string().datetime().nullable().optional(),
    })
    .refine((v) => v.disabled !== undefined || v.accessUntil !== undefined),
  z.object({ action: z.literal("roadmap"), slug: key, title }),
  z.object({
    action: z.literal("draft"),
    roadmap: uuid,
    version: position.min(1),
  }),
  z.object({
    action: z.literal("module"),
    version: uuid,
    title,
    position: position.min(1),
  }),
  z.object({ action: z.literal("place"), module: uuid, lesson: key, position }),
  z.object({ action: z.literal("publish"), version: uuid }),
  z.object({
    action: z.literal("lesson"),
    session: position.min(1),
    title,
    topic: title,
    primer: text,
    practice: text,
    self_check: text,
  }),
  z.object({
    action: z.literal("resource"),
    key,
    lesson: key,
    title,
    kind: z.enum(["practice", "video"]),
    url: z.url({ protocol: /^https$/ }),
    position,
  }),
  z.object({ action: z.literal("topic"), key, title }),
  z
    .object({
      action: z.literal("question"),
      key: key.regex(/^[qh](0|[1-9]\d{0,7})$/),
      topic: key,
      title,
      position,
      slot: z.union([z.literal(1), z.literal(2), z.null()]),
      difficulty: title,
      prompt: text,
      options: z.array(title).min(2).max(10),
      answer: z.number().int().nonnegative(),
      solution: text,
    })
    .refine((v) => v.answer < v.options.length),
]);
function invalid() {
  throw Object.assign(Error("Conflict"), { statusCode: 409 });
}
async function mutate(db: DB, actor: string, c: z.infer<typeof command>) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(40961)`);
    let target: string;
    switch (c.action) {
      case "student": {
        const [u] = await tx
          .select()
          .from(s.users)
          .where(eq(s.users.id, c.user));
        if (!u || u.role !== "student") return invalid();
        const values = {
          ...(c.disabled !== undefined
            ? { disabled_at: c.disabled ? new Date() : null }
            : {}),
          ...(c.accessUntil !== undefined
            ? { access_until: c.accessUntil ? new Date(c.accessUntil) : null }
            : {}),
        };
        await tx
          .insert(s.profiles)
          .values({ user_id: c.user, ...values })
          .onConflictDoUpdate({ target: s.profiles.user_id, set: values });
        if (c.disabled)
          await tx.delete(s.sessions).where(eq(s.sessions.user_id, c.user));
        target = c.user;
        break;
      }
      case "archive": {
        const table = s[c.kind];
        const column = "slug" in table ? table.slug : table.key;
        const changed = await tx
          .update(table)
          .set({ archived_at: c.archived ? new Date() : null })
          .where(eq(column, c.key))
          .returning({ key: column });
        if (!changed.length) return invalid();
        target = c.kind + "/" + c.key;
        break;
      }
      case "roadmap": {
        const [r] = await tx
          .insert(s.roadmaps)
          .values({ title: c.title, slug: c.slug })
          .onConflictDoUpdate({
            target: s.roadmaps.slug,
            set: { title: c.title },
          })
          .returning();
        target = r.id;
        break;
      }
      case "draft": {
        const [v] = await tx
          .insert(s.versions)
          .values({ version: c.version, roadmap_id: c.roadmap })
          .returning();
        target = v.id;
        break;
      }
      case "module": {
        const [draft] = await tx
          .select()
          .from(s.versions)
          .where(
            and(eq(s.versions.id, c.version), isNull(s.versions.published_at)),
          );
        if (!draft) return invalid();
        const [m] = await tx
          .insert(s.modules)
          .values({
            version_id: c.version,
            title: c.title,
            position: c.position,
          })
          .onConflictDoUpdate({
            target: [s.modules.version_id, s.modules.position],
            set: { title: c.title },
          })
          .returning();
        target = m.id;
        break;
      }
      case "place": {
        const [draft] = await tx
          .select()
          .from(s.modules)
          .innerJoin(s.versions, eq(s.modules.version_id, s.versions.id))
          .where(
            and(eq(s.modules.id, c.module), isNull(s.versions.published_at)),
          );
        if (!draft) return invalid();
        await tx
          .insert(s.moduleLessons)
          .values({
            module_id: c.module,
            lesson_key: c.lesson,
            position: c.position,
          })
          .onConflictDoUpdate({
            target: [s.moduleLessons.module_id, s.moduleLessons.position],
            set: { lesson_key: c.lesson },
          });
        target = c.module + "/" + c.lesson;
        break;
      }
      case "publish": {
        const [draft] = await tx
          .select()
          .from(s.versions)
          .where(
            and(eq(s.versions.id, c.version), isNull(s.versions.published_at)),
          );
        if (!draft) return invalid();
        const check =
          await tx.execute(sql`select count(distinct m.id) modules,count(distinct l.key) lessons,count(*) entries,min(m.position) first,max(m.position) last
 from modules m left join module_lessons ml on ml.module_id=m.id left join lessons l on l.key=ml.lesson_key and l.archived_at is null where m.version_id=${c.version}`);
        const row = check.rows[0];
        if (
          !Number(row.lessons) ||
          row.lessons !== row.entries ||
          row.first !== 1 ||
          Number(row.modules) !== row.last
        )
          return invalid();
        const [published] = await tx
          .select()
          .from(s.versions)
          .where(
            and(
              eq(s.versions.roadmap_id, draft.roadmap_id),
              sql`published_at is not null`,
            ),
          )
          .orderBy(desc(s.versions.version))
          .limit(1);
        if (published && published.version >= draft.version) return invalid();
        await tx
          .update(s.versions)
          .set({ published_at: new Date() })
          .where(eq(s.versions.id, c.version));
        target = c.version;
        break;
      }
      case "lesson": {
        target = "session-" + c.session;
        const body = {
          primer: c.primer,
          practice: c.practice,
          self_check: c.self_check,
        };
        await tx
          .insert(s.lessons)
          .values({
            key: target,
            legacy_session: c.session,
            title: c.title,
            topic: c.topic,
            body,
          })
          .onConflictDoUpdate({
            target: s.lessons.key,
            set: {
              title: c.title,
              topic: c.topic,
              body: sql`coalesce(lessons.body,'{}'::jsonb)||excluded.body`,
            },
          });
        break;
      }
      case "resource": {
        target = c.key;
        const fields = {
          title: c.title,
          kind: c.kind,
          content: { url: c.url, key: c.key },
        };
        await tx
          .insert(s.resources)
          .values({ key: c.key, ...fields })
          .onConflictDoUpdate({
            target: s.resources.key,
            set: {
              ...fields,
              content: sql`resources.content||excluded.content`,
            },
          });
        await tx
          .insert(s.lessonResources)
          .values({
            lesson_key: c.lesson,
            resource_key: c.key,
            position: c.position,
          })
          .onConflictDoUpdate({
            target: [
              s.lessonResources.lesson_key,
              s.lessonResources.resource_key,
            ],
            set: { position: c.position },
          });
        break;
      }
      case "topic": {
        target = c.key;
        await tx
          .insert(s.topics)
          .values({ key: c.key, title: c.title })
          .onConflictDoUpdate({
            target: s.topics.key,
            set: { title: c.title },
          });
        break;
      }
      case "question": {
        target = c.key;
        const values = {
          title: c.title,
          topic_key: c.topic,
          position: c.position,
          difficulty: c.difficulty,
          sample_slot: c.slot,
          content: {
            prompt: c.prompt,
            options: c.options,
            correct_option_index: c.answer,
            solution: c.solution,
          },
        };
        await tx
          .insert(s.questions)
          .values({ key: c.key, ...values })
          .onConflictDoUpdate({
            target: s.questions.key,
            set: {
              ...values,
              content: sql`(questions.content - 'ask' - 'context' - 'hint' - 'question')||excluded.content`,
            },
          });
        break;
      }
    }
    await tx
      .insert(s.audit)
      .values({ actor_id: actor, action: c.action, target });
    return { target };
  });
}
export function admin(app: FastifyInstance, db: DB, access: Access) {
  app.addHook("preHandler", async (req, res) => {
    const u = await access.account(req);
    if (!u) return res.code(401).send();
    if (
      u.role !== "admin" ||
      req.headers["x-prepp-user"] !== u.id ||
      (req.method === "POST" && req.headers.origin !== site().origin)
    )
      return res.code(403).send();
  });
  app.get(
    "/api/admin/analytics",
    async () =>
      (
        await db.execute(sql`
    select t.title,count(a.request_id)::int attempts,count(*) filter(where a.correct)::int correct,
    count(distinct a.user_id)::int learners,round(avg(a.correct::int)*100)::int accuracy
    from topics t left join questions q on q.topic_key=t.key left join question_attempts a on a.question_key=q.key
    group by t.key,t.title order by attempts desc,t.title`)
      ).rows,
  );
  app.get(
    "/api/admin/overview",
    async () =>
      (
        await db.execute(
          sql`select (select count(*) from users) as users,(select count(distinct user_id) from study_days where last_seen>now()-interval '7 days') as active_week,(select count(*) from lesson_progress) as completions,(select count(*) from question_attempts) as attempts`,
        )
      ).rows[0],
  );
  app.get<{ Params: { id: string } }>(
    "/api/admin/students/:id/progress",
    async (req, res) =>
      uuid.safeParse(req.params.id).success
        ? summary(db, req.params.id)
        : res.code(400).send(),
  );
  app.get<{ Params: { table: string } }>(
    "/api/admin/list/:table",
    async (req, res) => {
      const q = query.safeParse(req.query);
      if (!q.success) return res.code(400).send();
      const offset = q.data.offset;
      if (req.params.table === "students")
        return db
          .select({
            id: s.users.id,
            name: s.users.display_name,
            email: s.profiles.email,
            lastLogin: s.profiles.last_login,
            role: s.users.role,
            disabled: s.profiles.disabled_at,
            accessUntil: s.profiles.access_until,
          })
          .from(s.users)
          .leftJoin(s.profiles, eq(s.profiles.user_id, s.users.id))
          .orderBy(s.users.id)
          .limit(50)
          .offset(offset);
      const tables = {
        lessons: s.lessons,
        resources: s.resources,
        roadmaps: s.roadmaps,
        modules: s.modules,
        versions: s.versions,
        placements: s.moduleLessons,
        links: s.lessonResources,
        questions: s.questions,
        topics: s.topics,
        audit: s.audit,
      };
      if (!Object.hasOwn(tables, req.params.table)) return res.code(404).send();
      const table = tables[req.params.table as keyof typeof tables];
      return db
        .select()
        .from(table)
        .orderBy(
          table === s.audit
            ? desc(s.audit.created_at)
            : "key" in table
              ? table.key
              : "id" in table
                ? table.id
                : sql`1,2`,
        )
        .limit(50)
        .offset(offset);
    },
  );
  app.post("/api/admin/commands", { bodyLimit: 65536 }, async (req, res) => {
    const input = command.safeParse(req.body);
    if (!input.success)
      return res
        .code(400)
        .send({ fields: input.error.issues.map((i) => i.path) });
    try {
      return await mutate(db, (await access.account(req))!.id, input.data);
    } catch (e) {
      if (
        ["23503", "23505", "23514"].includes(
          (e as { cause?: { code: string } }).cause?.code ?? "",
        )
      )
        return res.code(409).send();
      throw e;
    }
  });
}
