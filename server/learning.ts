import { saveFields } from "./sync.js";
import { roadmap, permissions } from "./access.js";
import { site } from "./config.js";
import { touch } from "./metrics.js";
import { randomUUID } from "node:crypto";
import { attempts } from "./db/schema.js";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import {
  roadmaps,
  versions,
  topics,
  questions,
  lessons,
  resources,
  lessonResources,
} from "./db/schema.js";

const mark = z.object({
  key: z.string().regex(/^(save[qh]\d+|session-\d+)$/),
  value: z.boolean(),
  stamp: z
    .string()
    .regex(/^\d{13}-[a-f0-9-]{1,64}$/)
    .refine((t) => Number(t.slice(0, 13)) <= Date.now() + 300000)
    .optional(),
});
const body = z.object({
  prompt: z.string(),
  options: z.array(z.string()),
  correct_option_index: z.number(),
  solution: z.string(),
});
export function learning(
  app: FastifyInstance,
  db: NodePgDatabase,
  grant?: () => { id: string; until: number } | undefined,
) {
  app.setErrorHandler((error: Error & { statusCode?: number }, _req, res) => {
    const status = error.statusCode ?? 500;
    return res
      .code(status >= 400 && status < 500 ? status : 503)
      .send({ error: "Request unavailable" });
  });
  app.addHook("onRequest", async (req, res) => {
    res.header("Cache-Control", "private, no-store");
    if (req.method === "POST" && req.headers.origin !== site().origin)
      return res.code(403).send();
  });
  const access = permissions(db, grant);
  const user = async (req: FastifyRequest) => {
    const account = await access.account(req);
    if (!account || account.id !== req.headers["x-prepp-user"]) return null;
    return account.id;
  };
  const fullAccess = access.full;
  app.get("/api/roadmaps", async () =>
    db
      .selectDistinct({ slug: roadmaps.slug, title: roadmaps.title })
      .from(roadmaps)
      .innerJoin(versions, eq(roadmaps.id, versions.roadmap_id))
      .where(
        and(isNull(roadmaps.archived_at), isNotNull(versions.published_at)),
      )
      .orderBy(roadmaps.title),
  );
  function selected(req: FastifyRequest) {
    const selection = z
      .object({
        roadmap: z
          .string()
          .regex(/^[a-zA-Z0-9_-]{1,80}$/)
          .default("placement"),
      })
      .safeParse(req.query);
    if (!selection.success) throw Object.assign(Error(), { statusCode: 400 });
    return selection.data.roadmap;
  }
  app.get("/api/catalog", async (req) => {
    const list = await roadmap(db, selected(req));
    const rows = await db
      .select({
        topic: topics.title,
        topicId: topics.key,
        id: questions.key,
        title: questions.title,
        difficulty: questions.difficulty,
        free: sql<boolean>`sample_slot is not null`,
      })
      .from(questions)
      .innerJoin(topics, eq(topics.key, questions.topic_key))
      .where(isNull(questions.archived_at))
      .orderBy(topics.key, questions.position);
    const actor = await access.account(req);
    const groups = new Map<
      string,
      {
        topic: string;
        items: Omit<(typeof rows)[number], "topic" | "topicId">[];
      }
    >();
    for (const { topicId, topic, ...item } of rows) {
      const group = groups.get(topicId) ?? { topic, items: [] };
      group.items.push(item);
      groups.set(topicId, group);
    }
    return {
      resume: actor?.resume ?? undefined,
      fullAccess: await fullAccess(req),
      lessons: list,
      topics: [...groups.values()],
    };
  });
  app.get<{ Params: { key: string } }>(
    "/api/lessons/:key",
    async (req, res) => {
      if (!(await access.account(req))) return res.code(401).send();
      const entry = (await roadmap(db, selected(req))).find(
        (l) => l.key === req.params.key,
      );
      if (!entry || (!entry.free && !(await fullAccess(req))))
        return res.code(403).send();
      const [lesson] = await db
        .select()
        .from(lessons)
        .where(
          and(eq(lessons.key, req.params.key), isNull(lessons.archived_at)),
        );
      if (!lesson) return res.code(404).send();
      const links = await db
        .select({
          key: resources.key,
          kind: resources.kind,
          title: resources.title,
          start: sql<number | null>`${resources.content}->'start_seconds'`,
          end: sql<number | null>`${resources.content}->'stop_seconds'`,
          source: sql<string | null>`${resources.content}->>'source'`,
          url: sql<string>`${resources.content}->>'url'`,
        })
        .from(lessonResources)
        .innerJoin(resources, eq(resources.key, lessonResources.resource_key))
        .where(
          and(
            eq(lessonResources.lesson_key, req.params.key),
            isNull(resources.archived_at),
          ),
        )
        .orderBy(lessonResources.position);
      return {
        ...z
          .object({
            primer: z.string(),
            practice: z.string(),
            self_check: z.string(),
          })
          .parse(lesson.body),
        links,
      };
    },
  );
  async function availableQuestion(id: string, req: FastifyRequest) {
    const [q] = await db
      .select({ content: questions.content })
      .from(questions)
      .where(
        and(
          eq(questions.key, id),
          isNull(questions.archived_at),
          (await fullAccess(req))
            ? undefined
            : isNotNull(questions.sample_slot),
        ),
      );
    return q && body.parse(q.content);
  }
  app.get<{ Params: { id: string } }>(
    "/api/questions/:id",
    async (req, res) => {
      if (!(await access.account(req))) return res.code(401).send();
      const q = await availableQuestion(req.params.id, req);
      if (!q) return res.code(403).send();
      return { prompt: q.prompt, options: q.options };
    },
  );
  app.post<{ Params: { id: string } }>(
    "/api/questions/:id/answer",
    async (req, res) => {
      const uid = await user(req);
      if (!uid) return res.code(401).send();
      const id = req.params.id,
        q = await availableQuestion(id, req);
      if (!q) return res.code(403).send();
      const input = z
        .object({
          choice: z.number().int().min(0).lt(q.options.length),
          requestId: z.string().uuid().optional(),
        })
        .safeParse(req.body);
      if (!input.success) return res.code(400).send();
      const correct = input.data.choice === q.correct_option_index;
      const requestId = input.data.requestId ?? randomUUID();
      const accepted = await db.transaction(async (tx) => {
        const recorded = await tx
          .insert(attempts)
          .values({
            user_id: uid,
            question_key: id,
            choice: input.data.choice,
            correct,
            request_id: requestId,
          })
          .onConflictDoNothing()
          .returning();
        if (!recorded.length) {
          const [previous] = await tx
            .select()
            .from(attempts)
            .where(
              and(
                eq(attempts.user_id, uid),
                eq(attempts.request_id, requestId),
              ),
            );
          return (
            previous?.question_key === id &&
            previous.choice === input.data.choice &&
            previous.correct === correct
          );
        }
        if (correct) {
          await saveFields(tx, uid, [{ field: "done_" + id, payload: "true" }]);
        }
        await touch(tx, uid);
        return true;
      });
      if (!accepted)
        return res.code(409).send({ error: "Attempt has changed" });
      return { correct, solution: q.solution };
    },
  );
  app.get("/api/progress", async (req, res) => {
    const uid = await user(req);
    if (!uid) return res.code(401).send();
    const result =
      await db.execute(sql`select resource_key as key from resource_progress where user_id=${uid}
      union all select 'save'||question_key from question_progress where user_id=${uid} and saved_at is not null
      union all select question_key from question_progress where user_id=${uid} and solved_at is not null
      union all select lesson_key from lesson_progress where user_id=${uid}`);
    return result.rows.map((r) => r.key);
  });
  app.post("/api/progress", async (req, res) => {
    const uid = await user(req);
    if (!uid) return res.code(401).send();
    const parsed = mark.safeParse(req.body);
    if (!parsed.success) return res.code(400).send();
    const { key, value } = parsed.data;
    if (key.startsWith("session-")) {
      const lesson = (await roadmap(db, selected(req))).find(
        (l) => l.key === key,
      );
      if (!lesson || (!lesson.free && !(await fullAccess(req))))
        return res.code(403).send();
    }
    if (key.startsWith("save")) {
      const question_key = key.slice(4);
      const [q] = await db
        .select({ id: questions.key })
        .from(questions)
        .where(
          and(eq(questions.key, question_key), isNull(questions.archived_at)),
        );
      if (!q) return res.code(404).send();
    }
    return db.transaction(async (tx) => {
      const result = await saveFields(tx, uid, [
        {
          stamp: parsed.data.stamp,
          field: key.startsWith("save")
            ? "marks_" + key.slice(4)
            : "steps_" + key,
          payload: JSON.stringify(value),
        },
      ]);
      await touch(tx, uid);
      return result;
    });
  });
}
