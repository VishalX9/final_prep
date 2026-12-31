import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { FastifyInstance } from "fastify";

// Small indexed batches keep maintenance from blocking sign-ins or other replicas.
export async function pruneSessions(db: NodePgDatabase) {
  await db.execute(sql`delete from sessions where digest in (
    select digest from sessions where expires_at <= now()
    order by expires_at limit 1000 for update skip locked
  )`);
}

export function scheduleCleanup(app: FastifyInstance, db: NodePgDatabase) {
  const timer = setInterval(
    () => {
      pruneSessions(db).catch(() =>
        console.warn("Expired session cleanup failed"),
      );
    },
    60 * 60 * 1000,
  );
  timer.unref();
  app.addHook("onClose", async () => {
    clearInterval(timer);
  });
}
