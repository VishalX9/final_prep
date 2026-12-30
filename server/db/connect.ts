import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
const branch = "br-snowy-rice-bsii1fxc";
export async function connect(
  pooled: boolean,
  stage: "development" | "staging" | "production" = "development",
) {
  const local = stage === "development";
  const pin = pooled
    ? process.env.EXPECTED_NEON_HOST
    : process.env.EXPECTED_NEON_DIRECT_HOST;
  const expected = local ? branch : process.env.EXPECTED_NEON_BRANCH_ID;
  if (
    !expected ||
    (!local && (expected === branch || !/^br-[a-z0-9-]+$/.test(expected)))
  )
    throw Error("Explicit isolated branch required");
  const uri = process.env[pooled ? "DATABASE_URL" : "DATABASE_URL_UNPOOLED"];
  if (
    !uri ||
    process.env.NEON_BRANCH_ID !== expected ||
    process.env.NEON_BRANCH !== stage
  )
    throw Error("Unexpected Neon checkout");
  const u = new URL(uri);
  if (
    (local &&
      u.hostname.split(".")[0] !==
        "ep-long-cloud-bsquo897" + (pooled ? "-pooler" : "")) ||
    (!local &&
      (u.hostname !== pin ||
        u.hostname.startsWith("ep-long-cloud-bsquo897"))) ||
    !u.hostname.endsWith(".neon.tech")
  )
    throw Error("Unexpected endpoint");
  const pool = new pg.Pool({
    host: u.hostname,
    database: decodeURIComponent(u.pathname.slice(1)),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
    statement_timeout: 15000,
    max: 10,
    idleTimeoutMillis: 30000,
  });
  pool.on("error", () => console.error("Idle database connection failed"));
  try {
    const db = drizzle(pool);
    const {
      rows: [row],
    } = await db.execute(
      sql`select current_setting('neon.branch_id',true) as branch,1 as ok`,
    );
    if (row.branch !== expected || row.ok !== 1)
      throw Error("Branch check failed");
    console.log(pooled ? "Pooled" : "Direct", stage, "connection verified");
    return { pool, db };
  } catch (error) {
    await pool.end();
    throw error;
  }
}
