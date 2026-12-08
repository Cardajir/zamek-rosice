import assert from "node:assert/strict";
import { test } from "node:test";
import { vercelStegaCombine } from "@vercel/stega";
import { stegaAttr, stegaFilter, stegaKey } from "./stega.ts";

test("attribute values lose preview marks and keep the words", () => {
  assert.equal(stegaAttr("Kontakty"), "Kontakty");
  assert.equal(stegaAttr(undefined), undefined);
  const marked = vercelStegaCombine("Nádvoří", { path: "title" }, false);
  assert.notEqual(marked, "Nádvoří");
  assert.equal(stegaAttr(marked), "Nádvoří");
  assert.equal(stegaKey(marked), "Nádvoří");
});

test("enum fields are not encoded, titles still are", () => {
  const props = (sourcePath: string[]) => ({
    sourcePath,
    resultPath: sourcePath,
    value: "daily",
    sourceDocument: { _id: "x", _type: "openingPeriod" },
    filterDefault: () => true,
  });
  assert.equal(stegaFilter(props(["days"])), false);
  assert.equal(stegaFilter(props(["startRule"])), false);
  assert.equal(stegaFilter(props(["kind"])), false);
  assert.equal(stegaFilter(props(["label"])), true);
  assert.equal(stegaFilter(props(["title"])), true);
});
