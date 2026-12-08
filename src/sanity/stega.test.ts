import assert from "node:assert/strict";
import { test } from "node:test";
import { vercelStegaCombine } from "@vercel/stega";
import { stegaAttr } from "./stega.ts";

test("attribute values lose preview marks and keep the words", () => {
  assert.equal(stegaAttr("Kontakty"), "Kontakty");
  assert.equal(stegaAttr(undefined), undefined);
  const marked = vercelStegaCombine("Nádvoří", { path: "title" }, false);
  assert.notEqual(marked, "Nádvoří");
  assert.equal(stegaAttr(marked), "Nádvoří");
});
