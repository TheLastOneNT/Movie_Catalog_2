import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const layout = await readFile(new URL("../app/layout.js", import.meta.url), "utf8");
const manifest = await readFile(new URL("../app/manifest.js", import.meta.url), "utf8");

test("iPhone standalone layout respects safe areas", () => {
  assert.match(layout, /statusBarStyle:\s*"black"/);
});

test("the PWA uses the padded application icon", () => {
  assert.match(layout, /apple:\s*"\/app-icon-v2\.png"/);
  assert.match(manifest, /src:\s*"\/app-icon-v2\.png"/);
});

