import { and, eq, isNull, isNotNull, desc, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { FastifyRequest } from "fastify";
import { site } from "./config.js";
import { sessionUser } from "./auth.js";
import { hasPass } from "./payments/service.js";
import {
  profiles,
  lessons,
  modules,
  moduleLessons,
  versions,
  roadmaps,
} from "./db/schema.js";
export type DB = NodePgDatabase;
export type Grant = () => { id: string; until: number } | undefined;
export function permissions(db: DB, grant?: Grant) {
  const cache = new WeakMap<FastifyRequest, ReturnType<typeof sessionUser>>();
  const account = (r: FastifyRequest) => {
    if (!cache.has(r)) cache.set(r, sessionUser(db, r.cookies?.prepp_sid));
    return cache.get(r)!;
  };
  async function full(r: FastifyRequest) {
    const u = await account(r);
    if (!u) return false;
    if (u.role === "admin") return true;
    const [p] = await db
      .select({ until: profiles.access_until })
      .from(profiles)
      .where(eq(profiles.user_id, u.id));
    if (p?.until && p.until > new Date()) return true;
    if (!site().local) return false;
    const pass = grant?.();
    return (
      (pass?.id === u.id &&
        Number.isFinite(pass.until) &&
        pass.until > Date.now()) ||
      hasPass(db, u.id)
    );
  }
  return { account, full };
}
export type Access = ReturnType<typeof permissions>;
// Apply the preview rule to the actual published order, never to numeric IDs.
export async function roadmap(db: DB, slug = "placement") {
  const rows = await db
    .select({
      key: lessons.key,
      session: lessons.legacy_session,
      title: lessons.title,
      phase: modules.position,
      module: modules.title,
      topic: lessons.topic,
      sub: sql<string>`${lessons.body}->>'subphase'`,
    })
    .from(lessons)
    .innerJoin(moduleLessons, eq(moduleLessons.lesson_key, lessons.key))
    .innerJoin(modules, eq(modules.id, moduleLessons.module_id))
    .innerJoin(versions, eq(versions.id, modules.version_id))
    .innerJoin(roadmaps, eq(roadmaps.id, versions.roadmap_id))
    .where(
      and(
        eq(roadmaps.slug, slug),
        isNull(roadmaps.archived_at),
        isNull(lessons.archived_at),
        eq(
          versions.id,
          db
            .select({ id: versions.id })
            .from(versions)
            .innerJoin(roadmaps, eq(roadmaps.id, versions.roadmap_id))
            .where(
              and(eq(roadmaps.slug, slug), isNotNull(versions.published_at)),
            )
            .orderBy(desc(versions.version))
            .limit(1),
        ),
      ),
    )
    .orderBy(modules.position, moduleLessons.position);
  const counts = new Map<string, number>();
  const names: Record<string, string> = {
    "2.1": "Guesstimates",
    "3.1": "Python",
    "3.2": "DSA",
    "3.3": "Machine learning",
    "3.4": "Generative AI",
    "3.5": "Statistics",
  };
  return rows.map(({ sub, topic, ...item }) => {
    const group =
      topic ||
      names[sub] ||
      ["SQL", "Cases", "Programming", "Career"][item.phase - 1] ||
      item.module;
    const n = (counts.get(group) ?? 0) + 1;
    counts.set(group, n);
    return { ...item, topic: group, free: n <= 2 };
  });
}
