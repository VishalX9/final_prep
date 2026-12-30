import { JSDOM } from "jsdom";
import { buildSync } from "esbuild";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { connect } from "../server/db/connect.ts";
import { createApp } from "../server/app.ts";
import { users, sessions } from "../server/db/schema.ts";
import { site } from "../server/config.ts";
const { db, pool } = await connect(true);
const rollback = Error("rollback");
try {
  await db.transaction(async (tx) => {
    const [owner] = await tx
      .insert(users)
      .values({ role: "admin" })
      .returning();
    const [student] = await tx
      .insert(users)
      .values({ role: "student", display_name: "UI test learner" })
      .returning();
    const sid = randomUUID();
    await tx.insert(sessions).values({
      digest: createHash("sha256").update(sid).digest("base64url"),
      user_id: owner.id,
      expires_at: new Date(Date.now() + 600000),
    });
    const app = createApp(tx);
    const { window: w } = new JSDOM('<div id="root"></div>', {
      url: site().origin + "/admin#topics",
      runScripts: "outside-only",
      pretendToBeVisual: true,
    });
    const d = w.document;
    const errors = [];
    let pending = 0;
    const commands = [];
    w.HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    w.HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    w.scrollTo = () => {};
    w.confirm = () => true;
    w.alert = (m) => errors.push(m);
    // A rollback transaction owns a single pg client. Queue concurrent UI reads on it.
    let queue = Promise.resolve();
    w.fetch = async (url, options = {}) => {
      pending++;
      const previous = queue;
      let release;
      queue = new Promise((r) => {
        release = r;
      });
      await previous;
      try {
        const r = await app.inject({
          method: options.method || "GET",
          url,
          cookies: { prepp_sid: sid },
          headers: { origin: site().origin, ...options.headers },
          payload: options.body,
        });
        if (r.statusCode !== 200) errors.push(url + " status " + r.statusCode);
        if (options.body) commands.push(JSON.parse(options.body).action);
        return {
          status: r.statusCode,
          ok: r.statusCode === 200,
          json: async () => r.json(),
        };
      } finally {
        pending--;
        release();
      }
    };
    const bundle = buildSync({
      stdin: {
        resolveDir: process.cwd(),
        loader: "tsx",
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import Admin from './src/Admin';createRoot(document.querySelector('#root')).render(<Admin user={{name:"Owner",id:"${owner.id}"}} logout={()=>{}} error=""/>)`,
      },
      bundle: true,
      write: false,
      loader: { ".css": "empty" },
    });
    const button = (name, el = d) =>
      [...el.querySelectorAll("button")].find(
        (b) => b.textContent.trim() === name,
      );
    const until = async (check, label) => {
      for (let i = 0; i < 1000; i++) {
        if (errors.length) throw Error(errors.join(","));
        if (!pending && check()) return;
        await new Promise((r) => setTimeout(r, 30));
      }
      throw Error(
        "Timed out " +
          label +
          " " +
          [...d.querySelectorAll("button")]
            .slice(0, 8)
            .map((b) => b.textContent)
            .join(","),
      );
    };
    const click = async (name, el = d) => {
      await until(() => button(name, el), name);
      button(name, el).click();
    };
    const save = async (fields) => {
      await until(() => d.querySelector("dialog[open]"), "dialog");
      const form = d.querySelector("form");
      for (const [key, value] of Object.entries(fields))
        form.elements.namedItem(key).value = value;
      assert.ok(
        form.checkValidity(),
        [...form.elements]
          .filter((e) => !e.validity.valid)
          .map((e) => e.name)
          .join(","),
      );
      const count = commands.length;
      form.requestSubmit();
      await until(
        () =>
          commands.length > count &&
          !d.querySelector("dialog") &&
          !d.body.textContent.includes("Loading"),
        "save",
      );
    };
    try {
      w.eval(bundle.outputFiles[0].text);
      await click("Add topic");
      await save({ key: "ui-test", title: "UI test" });
      const row = () =>
        [...d.querySelectorAll("tbody tr")].find((tr) =>
          tr.textContent.includes("UI test"),
        );
      await until(row, "topic row");
      await click("Edit", row());
      await save({ title: "UI test edited" });
      await until(() => row()?.textContent.includes("edited"), "edit");
      const input = (element, value) => {
        Object.getOwnPropertyDescriptor(
          w.HTMLInputElement.prototype,
          "value",
        ).set.call(element, value);
        element.dispatchEvent(new w.Event("input", { bubbles: true }));
      };
      const find = async () => {
        await until(() => d.querySelector("input[type=search]"), "search");
        input(d.querySelector("input[type=search]"), "UI test");
        await until(row, "matching record");
      };
      w.location.hash = "lessons";
      await click("Add lesson");
      await save({
        session: 9999,
        title: "UI test lesson",
        topic: "SQL",
        primer: "Intro",
        practice: "Exercise",
        self_check: "Check",
      });
      await find();
      await click("Edit", row());
      await save({ primer: "Changed introduction" });
      w.location.hash = "resources";
      await click("Add resource");
      await save({
        key: "ui-resource",
        title: "UI test link",
        lesson: "session-9999",
        position: 0,
        kind: "practice",
        url: "https://www.postgresql.org/",
      });
      await find();
      await click("Edit", row());
      await save({ title: "UI test updated link" });
      w.location.hash = "questions";
      await click("Add question");
      await until(() => d.querySelector("dialog[open]"), "question dialog");
      const topic = d.querySelector("select[name=topic]");
      topic.value = "ui-test";
      topic.dispatchEvent(new w.Event("change", { bubbles: true }));
      for (const [i, el] of [
        ...d.querySelectorAll(".ad-choice input:not([type=radio])"),
      ].entries())
        input(el, "Choice " + i);
      await save({
        title: "UI test question",
        position: 0,
        slot: 1,
        prompt: "Pick one",
        solution: "Option one",
      });
      await find();
      await click("Edit", row());
      await save({ prompt: "Changed question" });
      await click("Archive", row());
      await until(() => button("Restore", row()), "archived");
      await click("Restore", row());
      await until(() => button("Archive", row()), "restored");
      w.location.hash = "students";
      await until(
        () =>
          d.querySelector('a[href="#students"][aria-current=true]') &&
          d.querySelector("tbody"),
        "students",
      );
      await find();
      assert.ok(row().textContent.includes(student.id));
      await click("View", row());
      await click("Grant access");
      await save({ accessUntil: "2099-01-01T01:00" });
      await click("Remove grant");
      await until(
        () => button("Suspend account") && !button("Remove grant"),
        "revoked",
      );
      await click("Suspend account");
      await click("Restore account");
      await until(() => button("Suspend account"), "student restored");
      w.location.hash = "roadmaps";
      await click("Add roadmap");
      await save({ slug: "ui-test", title: "UI test roadmap" });
      await until(row, "roadmap row");
      await click("View", row());
      await click("New version");
      await save({ version: 1 });
      await click("Add module");
      await save({ title: "UI module", position: 1 });
      await click("Rename");
      await save({ title: "UI module renamed" });
      await click("Place lesson");
      await save({ lesson: "session-9999", position: 1 });
      await click("Publish");
      await until(
        () =>
          commands.includes("publish") &&
          !button("Publish") &&
          button("New version"),
        "publish",
      );
      const published = await app.inject("/api/catalog?roadmap=ui-test");
      assert.equal(published.json().lessons[0].key, "session-9999");
      console.log(
        "PASS admin UI through Fastify and Neon",
        commands.join(", "),
      );
      throw rollback;
    } finally {
      w.close();
      await app.close();
    }
  });
} catch (e) {
  if (e !== rollback) throw e;
} finally {
  await pool.end();
}
