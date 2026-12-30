import { maintenanceTarget } from "./target.js";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { eq, and } from "drizzle-orm";
import { connect } from "./connect.js";
import * as s from "./schema.js";
import catalog from "../catalog.json" with { type: "json" };
import { z } from "zod";
const read = (name: string) =>
  readFileSync("server/private/v24/" + name + ".js", "utf8");
const [track, arithmetic] = read("track")
  .trim()
  .split(/\r?\n/)
  .map((line) =>
    JSON.parse(line.slice(line.indexOf("=") + 1).replace(/;$/, "")),
  );
const content = read("content");
const quant = JSON.parse(content.slice(content.indexOf("=") + 1))[2];
const resource = z
  .object({
    key: z.string(),
    focus: z.string().optional(),
    label: z.string().optional(),
    url: z.string().url(),
  })
  .passthrough();
const lessons = z
  .array(
    z
      .object({
        session: z.number(),
        title: z.string(),
        phase: z.number(),
        videos: z.array(resource),
        external_practice: z.array(resource),
      })
      .passthrough(),
  )
  .length(49)
  .parse(track);
const question = z
  .object({
    title: z.string(),
    prompt: z.string(),
    options: z.array(z.string()),
    correct_option_index: z.number().int().nonnegative(),
    solution: z.string(),
  })
  .passthrough();
const topics = catalog.topics.map(({ topic }, i) => ({
  key: "oa-" + i,
  title: topic,
}));
const questions = catalog.topics.flatMap(({ items }, i) =>
  items.map(({ id, title, difficulty, sample }, position) => {
    const body = question.parse(
      (id.startsWith("q") ? quant : arithmetic)[Number(id.slice(1))],
    );
    assert.equal(body.title, title);
    assert.ok(body.options[body.correct_option_index]);
    assert.equal(!!sample, position < 2);
    return {
      key: id,
      topic_key: topics[i].key,
      title,
      difficulty,
      position,
      sample_slot: sample ? position + 1 : null,
      content: body,
    };
  }),
);
assert.equal(new Set(questions.map((q) => q.key)).size, 175);
const resources = lessons.flatMap((l) =>
  [...l.videos, ...l.external_practice].map((r, position) => ({
    key: r.key,
    title: r.focus || r.label || r.key,
    kind: position < l.videos.length ? "video" : "practice",
    content: r,
    lesson_key: "session-" + l.session,
    position,
  })),
);
assert.equal(new Set(resources.map((r) => r.key)).size, 113);
assert.deepEqual(
  lessons.map(({ session, title, phase }) => ({ session, title, phase })),
  catalog.lessons,
);
const { db, pool } = await connect(false, maintenanceTarget());
try {
  await db.transaction(async (tx) => {
    const slug = "placement";
    const [existing] = await tx
      .select()
      .from(s.roadmaps)
      .where(eq(s.roadmaps.slug, slug));
    if (existing) {
      const [v] = await tx
        .select()
        .from(s.versions)
        .where(
          and(
            eq(s.versions.roadmap_id, existing.id),
            eq(s.versions.version, 24),
          ),
        );
      assert.ok(v?.published_at, "Existing roadmap requires manual review");
      const mapped = await tx
        .select({ key: s.moduleLessons.lesson_key })
        .from(s.moduleLessons)
        .innerJoin(s.modules, eq(s.modules.id, s.moduleLessons.module_id))
        .where(eq(s.modules.version_id, v.id));
      assert.deepEqual(
        new Set(mapped.map((l) => l.key)),
        new Set(lessons.map((l) => "session-" + l.session)),
        "Incomplete v24 lesson set",
      );
      console.log("v24 already imported. No changes.");
      return;
    }
    const [road] = await tx
      .insert(s.roadmaps)
      .values({ slug, title: "Placement preparation" })
      .returning();
    const [version] = await tx
      .insert(s.versions)
      .values({ roadmap_id: road.id, version: 24, published_at: new Date() })
      .returning();
    const modules = await tx
      .insert(s.modules)
      .values(
        [
          "SQL",
          "Guesstimates & cases",
          "Python, DSA, ML, AI & statistics",
          "Résumé & interviews",
        ].map((title, i) => ({
          version_id: version.id,
          position: i + 1,
          title,
        })),
      )
      .returning();
    await tx.insert(s.lessons).values(
      lessons.map(({ session, title, videos, external_practice, ...body }) => ({
        key: "session-" + session,
        legacy_session: session,
        title,
        body,
      })),
    );
    await tx.insert(s.moduleLessons).values(
      lessons.map((l, position) => ({
        module_id: modules.find((m) => m.position === l.phase)!.id,
        lesson_key: "session-" + l.session,
        position,
      })),
    );
    await tx.insert(s.resources).values(
      resources.map(({ key, title, kind, content }) => ({
        key,
        title,
        kind,
        content,
      })),
    );
    await tx.insert(s.lessonResources).values(
      resources.map(({ key, lesson_key, position }) => ({
        resource_key: key,
        lesson_key,
        position,
      })),
    );
    await tx.insert(s.topics).values(topics);
    await tx.insert(s.questions).values(questions);
  });
  console.log("Curriculum import complete");
} catch (e) {
  console.error(
    "Import aborted",
    (e as { cause?: { code: string } }).cause?.code,
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
