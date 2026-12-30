import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { eq } from "drizzle-orm";
import { connect } from "./db/connect.js";
import { identities, users } from "./db/schema.js";
const file = ".env.dev-access";
if (process.argv.includes("--revoke")) {
  writeFileSync(file, "{}", { mode: 0o600 });
  console.log("Development access revoked. Refresh Prepp.");
} else {
  const { db, pool } = await connect(true);
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const accounts = await db
      .select({ id: users.id, name: users.display_name })
      .from(users)
      .innerJoin(identities, eq(users.id, identities.user_id))
      .where(eq(identities.issuer, "https://accounts.google.com"));
    accounts.forEach((a, i) =>
      console.log(i + 1, a.name?.replace(/\p{C}/gu, ""), a.id),
    );
    if (!accounts.length) throw Error("Sign in to Prepp with Google first.");
    const selected =
      accounts[
        Number(
          await terminal.question(
            "Select your account number for seven days of development access: ",
          ),
        ) - 1
      ];
    if (!selected) throw Error("No account selected");
    const until = Date.now() + 7 * 86400000;
    writeFileSync(file, JSON.stringify({ id: selected.id, until }), {
      mode: 0o600,
    });
    console.log(
      "Refresh Prepp. Development access expires",
      new Date(until).toISOString(),
    );
  } finally {
    terminal.close();
    await pool.end();
  }
}
