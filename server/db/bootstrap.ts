import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { connect } from "./connect.js";
import { maintenanceTarget } from "./target.js";
import { users, identities, audit } from "./schema.js";
// Manual provisioning is disabled when the Google owner is configured.
if (process.env.PREPP_ADMIN_EMAIL)
  throw Error("Use verified owner login instead");
const stage = maintenanceTarget();
const id = z.string().uuid().parse(process.argv.at(-1));
const { pool, db } = await connect(false, stage);
try {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(40961)`);
    const existing = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, "admin"));
    if (existing.length) throw Error("Administrator already exists");
    const verified = await tx
      .select()
      .from(identities)
      .where(eq(identities.user_id, id));
    if (!verified.some((i) => i.issuer === "https://accounts.google.com"))
      throw Error("Verify Google identity first");
    await tx.update(users).set({ role: "admin" }).where(eq(users.id, id));
    await tx.insert(audit).values({ action: "operator-bootstrap", target: id });
  });
} finally {
  await pool.end();
}
