import { migrate } from "drizzle-orm/node-postgres/migrator";
import { connect } from "./connect.js";
import { maintenanceTarget } from "./target.js";
const stage = maintenanceTarget();
if (stage === "development") throw Error("Use db:migrate for development");
const { pool, db } = await connect(false, stage);
try {
  await migrate(db, { migrationsFolder: "drizzle" });
  console.log("Migration finished");
} finally {
  await pool.end();
}
