import { connect } from "../server/db/connect.js";
import { studyScript } from "../server/study-content.js";
import { roadmap } from "../server/access.js";
import { sql } from "drizzle-orm";
import assert from "node:assert/strict";
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  cpSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
const dir = mkdtempSync(join(tmpdir(), "prepp-tests-"));
const root = "server/private/v24";
const out = join(dir, root);
try {
  const { pool, db } = await connect(true);
  try {
    cpSync(root, out, { recursive: true });
    const read = (name: string) => readFileSync(join(root, name), "utf8");
    const [lessons, arithmetic] = read("track.js")
      .trim()
      .split(/\r?\n/)
      .map((s) => JSON.parse(s.slice(s.indexOf("=") + 1).replace(/;$/, "")));
    const quant = JSON.parse(read("content.js").split(/^[^=]*=/)[1])[2];
    const published = await roadmap(db);
    assert.deepEqual(
      published.map((l) => l.session),
      lessons.map((l: any) => l.session),
    );
    const generated = async (name: string) => {
      const script = await studyScript(db, name);
      assert.ok(script);
      writeFileSync(join(out, name), script);
      return script;
    };
    const [track, h] = (await generated("track.js"))
      .split(";\nconst arithmetic=")
      .map((s, i) =>
        JSON.parse(i ? s.slice(0, -1) : s.slice("const track=".length)),
      );
    const q = JSON.parse(
      (await generated("content.js")).split(/^[^=]*=/)[1],
    )[2];
    let links = 0;
    for (const [i, l] of lessons.entries()) {
      const current = track[i];
      for (const key of [
        "session",
        "title",
        "primer",
        "practice",
        "self_check",
        "existing_activities",
      ])
        assert.deepEqual(current[key], l[key], l.session + " " + key);
      for (const kind of ["videos", "external_practice"]) {
        assert.equal(current[kind].length, l[kind].length);
        for (const [j, r] of l[kind].entries()) {
          const now = current[kind][j];
          for (const key of Object.keys(r))
            assert.deepEqual(now[key], r[key], r.key + " " + key);
          assert.equal(new URL(now.url).protocol, "https:");
          links++;
        }
      }
    }
    for (const [original, actual] of [
      [arithmetic, h],
      [quant, q],
    ]) {
      assert.equal(Object.keys(actual).length, original.length);
      for (const [i, row] of original.entries()) {
        for (const k of [
          "prompt",
          "options",
          "correct_option_index",
          "solution",
          "title",
        ])
          assert.deepEqual(actual[i][k], row[k], i + " " + k);
        assert.ok(row.options[row.correct_option_index]);
      }
    }
    for (const name of ["app.js", "main.js", "oa.js"]) await generated(name);
    const samples = await db.execute(
      sql`select t.key from topics t left join questions q on t.key=q.topic_key and q.archived_at is null group by t.key having count(q.sample_slot)<>2`,
    );
    assert.equal(samples.rows.length, 0);
    console.log(
      "Verified",
      track.length,
      "lessons,",
      links,
      "resource links,",
      quant.length + arithmetic.length,
      "questions and all sample counts.",
    );
  } finally {
    await pool.end();
  }
  for (const file of readdirSync("tests/study").filter((f) =>
    f.endsWith(".cjs"),
  )) {
    console.log(file);
    execFileSync(process.execPath, [resolve("tests/study", file)], {
      cwd: dir,
      stdio: "inherit",
      timeout: 60000,
    });
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
