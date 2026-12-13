import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../app/page.js", import.meta.url), "utf8");

test("editing a title has a save handler (regression: v7 crash)", () => {
  assert.match(page, /onCreate=\{editingMovie \? saveEditedMovie : createMovie\}/);
  assert.match(page, /const saveEditedMovie = async \(form, posterFile\) =>/);
});
