import assert from "node:assert/strict";
import { test } from "node:test";
import {
  endOfPragueDay,
  eventHasEnded,
  formatEventWhen,
  homePosts,
  parseEventInstant,
  pragueClock,
  pragueWallTime,
  splitPosts,
  type TimedPost,
} from "./news.ts";

/** An absolute instant, so the Worker's zone cannot move it. */
const at = (iso: string) => new Date(iso);

const post = (extra: TimedPost): TimedPost => ({
  slug: extra.slug ?? "item",
  ...extra,
});

test("a Prague wall-clock time is the same instant in winter and summer", () => {
  assert.equal(
    pragueWallTime(2026, 12, 20, 15, 0).toISOString(),
    "2026-12-20T14:00:00.000Z",
  );
  assert.equal(
    pragueWallTime(2026, 7, 20, 15, 0).toISOString(),
    "2026-07-20T13:00:00.000Z",
  );
  assert.equal(pragueClock(at("2026-12-20T14:00:00.000Z")).hour, 15);
  assert.equal(pragueClock(at("2026-07-20T13:00:00.000Z")).hour, 15);
});

test("a datetime without a zone is read as Prague time, not as UTC", () => {
  assert.equal(
    parseEventInstant("2026-12-20T15:00:00")?.toISOString(),
    "2026-12-20T14:00:00.000Z",
  );
  assert.equal(
    parseEventInstant("2026-07-20T15:00:00")?.toISOString(),
    "2026-07-20T13:00:00.000Z",
  );
});

test("midnight after a Prague day is the archive boundary, including the DST weekends", () => {
  /* Winter: 15 Dec lasts until 16 Dec 00:00 CET, which is 23:00 UTC. */
  assert.equal(
    endOfPragueDay(at("2026-12-15T08:00:00.000Z")).toISOString(),
    "2026-12-15T23:00:00.000Z",
  );
  /* Summer: 15 Jun lasts until 16 Jun 00:00 CEST, which is 22:00 UTC. */
  assert.equal(
    endOfPragueDay(at("2026-06-15T08:00:00.000Z")).toISOString(),
    "2026-06-15T22:00:00.000Z",
  );
  /* Spring forward, 29 Mar 2026: the day ends at 30 Mar 00:00 CEST. */
  assert.equal(
    endOfPragueDay(at("2026-03-29T00:30:00.000Z")).toISOString(),
    "2026-03-29T22:00:00.000Z",
  );
  /* Fall back, 25 Oct 2026: the 25-hour day ends at 26 Oct 00:00 CET. */
  assert.equal(
    endOfPragueDay(at("2026-10-25T12:00:00.000Z")).toISOString(),
    "2026-10-25T23:00:00.000Z",
  );
});

test("an event ending later today stays upcoming, and one that already ended is archived", () => {
  const ending = post({
    kind: "event",
    slug: "recital",
    eventStart: "2026-12-20T14:00:00.000Z",
    eventEnd: "2026-12-20T16:00:00.000Z",
  });
  /* 15:30 Prague is before 17:00. 17:30 Prague is after. */
  assert.equal(eventHasEnded(ending, at("2026-12-20T14:30:00.000Z")), false);
  assert.equal(eventHasEnded(ending, at("2026-12-20T16:30:00.000Z")), true);
  /* The exact end instant has passed. */
  assert.equal(eventHasEnded(ending, at("2026-12-20T16:00:00.000Z")), true);
});

test("an event with no end time lasts until midnight and is archived the next day", () => {
  const open = post({
    kind: "event",
    slug: "market",
    eventStart: "2026-12-15T08:00:00.000Z",
  });
  /* 23:30 Prague on the 15th is still that day. 00:30 on the 16th is not. */
  assert.equal(eventHasEnded(open, at("2026-12-15T22:30:00.000Z")), false);
  assert.equal(eventHasEnded(open, at("2026-12-15T23:30:00.000Z")), true);
});

test("a no-end event on a DST day is still on that day after the clock changes", () => {
  const spring = post({
    kind: "event",
    slug: "spring",
    eventStart: "2026-03-29T00:30:00.000Z",
  });
  /* 01:30 CET, before the jump, and 23:00 CEST, after it, are both 29 Mar. */
  assert.equal(eventHasEnded(spring, at("2026-03-29T00:30:00.000Z")), false);
  assert.equal(eventHasEnded(spring, at("2026-03-29T21:00:00.000Z")), false);
  assert.equal(eventHasEnded(spring, at("2026-03-29T22:00:00.000Z")), true);

  const autumn = post({
    kind: "event",
    slug: "autumn",
    eventStart: "2026-10-25T00:30:00.000Z",
  });
  /* 00:30 UTC is 02:30 CEST, the first of the repeated hours. 22:30 UTC is 23:30 CET. */
  assert.equal(eventHasEnded(autumn, at("2026-10-25T00:30:00.000Z")), false);
  assert.equal(eventHasEnded(autumn, at("2026-10-25T22:30:00.000Z")), false);
  assert.equal(eventHasEnded(autumn, at("2026-10-25T23:00:00.000Z")), true);
});

test("news stays listed forever and events split by their end, in the listing's order", () => {
  const now = at("2026-12-20T15:00:00.000Z");
  const split = splitPosts(
    [
      post({
        kind: "news",
        slug: "old-news",
        publishedAt: "2024-01-01T10:00:00.000Z",
      }),
      post({
        kind: "news",
        slug: "new-news",
        publishedAt: "2026-12-01T10:00:00.000Z",
      }),
      post({
        kind: "news",
        slug: "undated",
        createdAt: "2026-11-01T10:00:00.000Z",
      }),
      post({
        kind: "event",
        slug: "later",
        eventStart: "2026-12-30T08:00:00.000Z",
        eventEnd: "2026-12-30T11:00:00.000Z",
      }),
      post({
        kind: "event",
        slug: "sooner",
        eventStart: "2026-12-20T14:00:00.000Z",
        eventEnd: "2026-12-20T18:00:00.000Z",
      }),
      post({
        kind: "event",
        slug: "yesterday",
        eventStart: "2026-12-05T09:00:00.000Z",
        eventEnd: "2026-12-05T12:00:00.000Z",
      }),
      post({
        kind: "event",
        slug: "last-week",
        publishedAt: "2026-12-10T10:00:00.000Z",
        eventStart: "2026-12-10T09:00:00.000Z",
        eventEnd: "2026-12-10T12:00:00.000Z",
      }),
    ],
    now,
  );

  assert.deepEqual(
    split.news.map((item) => item.slug),
    ["new-news", "undated", "old-news"],
  );
  assert.deepEqual(
    split.upcoming.map((item) => item.slug),
    ["sooner", "later"],
  );
  assert.deepEqual(
    split.past.map((item) => item.slug),
    ["last-week", "yesterday"],
  );
  assert.equal(split.featured, undefined);
});

test("a past highlighted event is not highlighted, and news never is archived", () => {
  const now = at("2026-12-14T12:00:00.000Z");
  const split = splitPosts(
    [
      post({
        kind: "event",
        slug: "october",
        featured: true,
        publishedAt: "2026-10-01T10:00:00.000Z",
        eventStart: "2026-10-31T08:00:00.000Z",
        eventEnd: "2026-10-31T16:00:00.000Z",
      }),
      post({
        kind: "news",
        slug: "notice",
        featured: true,
        publishedAt: "2026-12-01T10:00:00.000Z",
      }),
      post({
        kind: "news",
        slug: "older-notice",
        featured: true,
        publishedAt: "2025-01-01T10:00:00.000Z",
      }),
    ],
    now,
  );
  assert.equal(split.featured?.slug, "notice");
  assert.deepEqual(
    split.past.map((item) => item.slug),
    ["october"],
  );
  assert.ok(split.news.some((item) => item.slug === "older-notice"));
});

test("the home page leads with at most two news items and fills up to four with events", () => {
  const now = at("2026-12-20T12:00:00.000Z");
  const news = (slug: string, publishedAt: string): TimedPost =>
    post({ kind: "news", slug, publishedAt });
  const event = (slug: string, eventStart: string): TimedPost =>
    post({
      kind: "event",
      slug,
      eventStart,
      eventEnd: eventStart.replace("T09", "T18"),
    });
  const many = homePosts(
    [
      news("n1", "2026-12-03T10:00:00.000Z"),
      news("n2", "2026-12-02T10:00:00.000Z"),
      news("n3", "2026-12-01T10:00:00.000Z"),
      event("e1", "2026-12-21T09:00:00.000Z"),
      event("e2", "2026-12-22T09:00:00.000Z"),
      event("e3", "2026-12-23T09:00:00.000Z"),
    ],
    now,
  );
  assert.deepEqual(
    many.map((item) => item.slug),
    ["n1", "n2", "e1", "e2"],
  );

  const few = homePosts(
    [
      news("only", "2026-12-01T10:00:00.000Z"),
      event("e1", "2026-12-21T09:00:00.000Z"),
      event("e2", "2026-12-22T09:00:00.000Z"),
      event("e3", "2026-12-23T09:00:00.000Z"),
      event("e4", "2026-12-24T09:00:00.000Z"),
    ],
    now,
  );
  assert.deepEqual(
    few.map((item) => item.slug),
    ["only", "e1", "e2", "e3"],
  );

  const none = homePosts(
    [
      news("stale", "2020-01-01T10:00:00.000Z"),
      event("past", "2026-12-01T09:00:00.000Z"),
      event("e1", "2026-12-21T09:00:00.000Z"),
    ],
    now,
  );
  /* The old news item still counts; the past event does not. */
  assert.deepEqual(
    none.map((item) => item.slug),
    ["stale", "e1"],
  );
});

test("an event reads with its end time in Prague", () => {
  assert.equal(
    formatEventWhen(
      "2026-12-20T14:00:00.000Z",
      "2026-12-20T16:00:00.000Z",
      "cs",
    )?.text,
    "20. 12. 2026, 15:00–17:00",
  );
  assert.equal(
    formatEventWhen(
      "2026-12-20T14:00:00.000Z",
      "2026-12-30T14:00:00.000Z",
      "cs",
    )?.text,
    "20. 12. – 30. 12. 2026, 15:00–15:00",
  );
  assert.equal(
    formatEventWhen("2026-12-31T08:00:00.000Z", undefined, "cs")?.text,
    "31. 12. 2026, 09:00",
  );
  const english = formatEventWhen(
    "2026-12-20T14:00:00.000Z",
    "2027-01-02T16:00:00.000Z",
    "en",
  );
  assert.equal(english?.text, "20 Dec 2026 – 2 Jan 2027, 15:00–17:00");
  assert.equal(english?.year, "2026 – 2027");
  assert.equal(english?.time, "15:00–17:00");
});
