import { connect } from "./connect.js";
import { verify } from "./verify.js";
import { migrate } from "drizzle-orm/node-postgres/migrator";
async function run(pooled: boolean) {
  const { pool, db } = await connect(pooled);
  try {
    if (!pooled && process.argv[2] === "migrate")
      await migrate(db, { migrationsFolder: "drizzle" });
    if (!pooled && process.argv[2] === "verify") {
      const client = await pool.connect();
      try {
        await verify(client);
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }
}

try {
  await run(true);
  await run(false);
} catch (e) {
  console.error(
    "Development check failed:",
    e instanceof Error
      ? e.message.replace(/postgres(ql)?:\/\/\S+/g, "[redacted]")
      : "unknown",
  );
  process.exitCode = 1;
}
