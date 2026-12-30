import { JSDOM } from "jsdom";
import { buildSync } from "esbuild";
import assert from "node:assert/strict";
const { window: w } = new JSDOM('<div id="root"></div>', {
  url: "http://localhost/admin",
  runScripts: "outside-only",
  pretendToBeVisual: true,
});
const d = w.document;
w.HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
w.scrollTo = () => {};
w.fetch = async (path) => ({
  ok: true,
  status: 200,
  json: async () =>
    path.endsWith("overview")
      ? { users: 13 }
      : path.endsWith("catalog")
        ? { lessons: [] }
        : [],
});
const result = buildSync({
  stdin: {
    resolveDir: process.cwd(),
    loader: "tsx",
    contents: `import React from 'react';import {createRoot} from 'react-dom/client';import Admin from './src/Admin';createRoot(document.querySelector('#root')).render(<Admin user={{name:'Owner',id:'owner'}} logout={()=>{}} error=""/>)`,
  },
  bundle: true,
  write: false,
  loader: { ".css": "empty" },
});
w.eval(result.outputFiles[0].text);
async function until(test) {
  for (let i = 0; i < 100; i++) {
    if (test()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw Error(d.body.textContent);
}
try {
  await until(() => d.querySelector(".ad-cards strong")?.textContent === "13");
  const links = [...d.querySelectorAll('.ad-rail a[href^="#"]')];
  assert.equal(links.length, 9);
  for (const a of links.slice(1)) {
    w.location.hash = a.hash;
    await until(
      () =>
        a.getAttribute("aria-current") === "true" &&
        !d.body.textContent.includes("Loading"),
    );
    assert.ok(d.querySelector(".ad-table,.ad-box,.ad-search"));
  }
  w.location.hash = "#topics";
  await until(() =>
    d.querySelector(".ad-primary")?.textContent.includes("topic"),
  );
  d.querySelector(".ad-primary").click();
  await until(() => d.querySelector("dialog[open]"));
  console.log("PASS admin navigation, overview totals and topic editor");
} finally {
  w.close();
}
