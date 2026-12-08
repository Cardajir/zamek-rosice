import assert from "node:assert/strict";
import { test } from "node:test";
import { vercelStegaCombine } from "@vercel/stega";
import { resolveLink, type RawLink } from "./links.ts";

const mark = (value: string) =>
  vercelStegaCombine(value, { path: value }, false);

test("a page link still resolves when preview marks sit on its type and address", () => {
  assert.notEqual(mark("page"), "page");
  const link = resolveLink(
    {
      label: mark("Svatby"),
      kind: mark("internal"),
      target: {
        _type: mark("page"),
        parent: mark("events"),
        slug: mark("svatby"),
      },
    } as RawLink,
    "cs",
  );
  assert.equal(link?.href, "/akce-a-moznosti/svatby/");
  /* The words on the link stay marked, so click-to-edit still finds them. */
  assert.equal(link?.label, mark("Svatby"));
});

test("a route link is unchanged by the page-target fix", () => {
  assert.equal(
    resolveLink({ label: "Aktuality", kind: "route", route: "news" }, "cs")
      ?.href,
    "/aktuality/",
  );
});

test("a page with an English translation uses that address", () => {
  const link = resolveLink(
    {
      label: "Weddings",
      kind: "internal",
      target: {
        _type: mark("page"),
        parent: "events",
        slug: "svatby",
        translated: { slug: mark("weddings"), parent: mark("events") },
      },
    } as RawLink,
    "en",
  );
  assert.equal(link?.href, "/en/events/weddings/");
});
