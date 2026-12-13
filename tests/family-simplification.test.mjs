import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
const translations = await readFile(new URL("../lib/i18n.js", import.meta.url), "utf8");
test("rating label is short", () => {
  assert.match(translations, /rating: "Оценка"/);
});
