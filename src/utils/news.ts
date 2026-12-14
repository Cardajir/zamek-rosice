/**
 * News and events: which list an item belongs to, and how an event's time
 * is read. Pure functions over plain data, so the Worker's UTC clock never
 * decides a Prague evening.
 *
 * A stored datetime with a zone (`Z` or `±hh:mm`) is an absolute instant.
 * A value without one is a wall-clock time in Europe/Prague. An event with
 * no end time lasts until midnight at the end of its start day, Prague time,
 * and only then moves to the archive.
 */

import type { Lang } from "../consts.ts";
import { stegaKey } from "../sanity/stega.ts";

const TIME_ZONE = "Europe/Prague";

const CLOCK = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const EN_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** How many of the newest news items the home page leads with. */
export const HOME_NEWS_LIMIT = 2;
/** News and upcoming events together on the home page. */
export const HOME_TOTAL = 4;

export interface PragueClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** The wall clock in Prague at an absolute instant. */
export function pragueClock(at: Date): PragueClock {
  const parts = CLOCK.formatToParts(at);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  let hour = get("hour");
  /* Some engines report midnight as 24:00 on the same calendar day. */
  if (hour === 24) hour = 0;
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour,
    minute: get("minute"),
    second: get("second"),
  };
}

/** Minutes east of UTC for the Prague clock at this instant. */
function offsetMinutes(at: Date): number {
  const clock = pragueClock(at);
  const asUtc = Date.UTC(
    clock.year,
    clock.month - 1,
    clock.day,
    clock.hour,
    clock.minute,
    clock.second,
  );
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/**
 * The UTC instant of a Prague wall-clock time. A time that the spring
 * change skips (02:00–03:00) is read as the same minute after the jump.
 */
export function pragueWallTime(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date {
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  let utc = wall - offsetMinutes(new Date(wall)) * 60_000;
  utc = wall - offsetMinutes(new Date(utc)) * 60_000;
  const local = pragueClock(new Date(utc));
  if (
    local.year === year &&
    local.month === month &&
    local.day === day &&
    local.hour === hour &&
    local.minute === minute
  ) {
    return new Date(utc);
  }
  /* The requested minute does not exist. Step to the first real one after it. */
  for (let extra = 1; extra <= 3; extra++) {
    const candidate = new Date(utc + extra * 3_600_000);
    const next = pragueClock(candidate);
    if (next.year === year && next.month === month && next.day === day) {
      return candidate;
    }
  }
  return new Date(utc);
}

const HAS_ZONE = /(?:[zZ]|[+-]\d{2}:?\d{2})$/;

/** An absolute instant for a stored datetime. `undefined` when it is not a date. */
export function parseEventInstant(value: string | undefined): Date | undefined {
  const text = value ? stegaKey(value).trim() : "";
  if (!text) return undefined;
  if (HAS_ZONE.test(text)) {
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?/.exec(
      text,
    );
  if (!match) return undefined;
  return pragueWallTime(
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4] ?? 0),
    Number(match[5] ?? 0),
    Number(match[6] ?? 0),
  );
}

function nextCalendarDay(
  year: number,
  month: number,
  day: number,
): PragueClock {
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + 1);
  return {
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
    hour: 0,
    minute: 0,
    second: 0,
  };
}

/** Midnight at the end of the Prague calendar day that contains `at`. */
export function endOfPragueDay(at: Date): Date {
  const clock = pragueClock(at);
  const next = nextCalendarDay(clock.year, clock.month, clock.day);
  return pragueWallTime(next.year, next.month, next.day, 0, 0, 0);
}

export interface TimedPost {
  kind?: string;
  slug?: string;
  publishedAt?: string;
  createdAt?: string;
  eventStart?: string;
  eventEnd?: string;
  featured?: boolean;
}

const clean = (value?: string) => {
  const text = value ? stegaKey(value).trim() : "";
  return text || undefined;
};

/** When the event is over. No end time means midnight after its start day. */
export function eventEndInstant(item: TimedPost): Date | undefined {
  const end = parseEventInstant(clean(item.eventEnd));
  if (end) return end;
  const start = parseEventInstant(clean(item.eventStart));
  return start ? endOfPragueDay(start) : undefined;
}

/** `true` once the event's end time has passed in Europe/Prague. */
export function eventHasEnded(item: TimedPost, now: Date): boolean {
  const end = eventEndInstant(item);
  return end ? now.getTime() >= end.getTime() : false;
}

const kindOf = (item: TimedPost) => stegaKey(item.kind);

function insertedMs(item: TimedPost): number {
  const value = clean(item.publishedAt) ?? clean(item.createdAt);
  return value ? (parseEventInstant(value)?.getTime() ?? 0) : 0;
}

function startMs(item: TimedPost): number {
  const start = parseEventInstant(clean(item.eventStart));
  return start ? start.getTime() : Number.POSITIVE_INFINITY;
}

const bySlug = (a: TimedPost, b: TimedPost) =>
  (a.slug ?? "").localeCompare(b.slug ?? "");

/** Newest publication first. A missing date falls back to when it was created. */
function byInsertedDesc(a: TimedPost, b: TimedPost): number {
  return insertedMs(b) - insertedMs(a) || bySlug(a, b);
}

/** Soonest start first. */
function byStartAsc(a: TimedPost, b: TimedPost): number {
  return startMs(a) - startMs(b) || bySlug(a, b);
}

/** Most recently ended first. */
function byEndDesc(a: TimedPost, b: TimedPost): number {
  const end = (item: TimedPost) => eventEndInstant(item)?.getTime() ?? 0;
  return end(b) - end(a) || bySlug(a, b);
}

export interface SplitPosts<T> {
  /** The one highlighted item, when it is still worth showing. */
  featured?: T;
  /** News only, newest first. News is never archived. */
  news: T[];
  /** Events that have not ended, soonest first. */
  upcoming: T[];
  /** Events that have ended, most recent first. No news. */
  past: T[];
}

/**
 * Split posts into the listing's four places. A highlighted event whose end
 * has passed is left out of the highlight and stays in the archive. When
 * more than one item is highlighted, the newest publication wins.
 */
export function splitPosts<T extends TimedPost>(
  items: T[],
  now: Date,
): SplitPosts<T> {
  const news: T[] = [];
  const upcoming: T[] = [];
  const past: T[] = [];
  const highlighted: T[] = [];

  for (const item of items) {
    const kind = kindOf(item);
    if (kind === "news") news.push(item);
    else if (kind === "event") {
      if (eventHasEnded(item, now)) past.push(item);
      else upcoming.push(item);
    }
    if (item.featured === true) highlighted.push(item);
  }

  news.sort(byInsertedDesc);
  upcoming.sort(byStartAsc);
  past.sort(byEndDesc);

  const featured = highlighted
    .filter((item) => {
      const kind = kindOf(item);
      if (kind === "news") return true;
      return kind === "event" && !eventHasEnded(item, now);
    })
    .sort(byInsertedDesc)[0];

  return { featured, news, upcoming, past };
}

/**
 * The home page mixes both, news first: at most two news items, then
 * upcoming events, four in all. Fewer news items leave room for more events.
 */
export function homePosts<T extends TimedPost>(items: T[], now: Date): T[] {
  const { news, upcoming } = splitPosts(items, now);
  const picked = news.slice(0, HOME_NEWS_LIMIT);
  return [...picked, ...upcoming.slice(0, HOME_TOTAL - picked.length)];
}

export interface EventWhen {
  /** The whole line, for the detail page and the highlighted card. */
  text: string;
  /** Year, or a year range when the event crosses New Year. */
  year: string;
  /** The day, or the day range, without the year. */
  day: string;
  /** The clock range. The start only, when the event has no end time. */
  time: string;
  /** The start, for the `<time>` element. */
  datetime: string;
}

const pad = (value: number) => String(value).padStart(2, "0");

const sameDay = (a: PragueClock, b: PragueClock) =>
  a.year === b.year && a.month === b.month && a.day === b.day;

function dayLabel(clock: PragueClock, lang: Lang, withYear: boolean): string {
  if (lang === "en") {
    const month = EN_MONTHS[clock.month - 1] ?? "";
    return withYear
      ? `${clock.day} ${month} ${clock.year}`
      : `${clock.day} ${month}`;
  }
  const date = `${clock.day}. ${clock.month}.`;
  return withYear ? `${date} ${clock.year}` : date;
}

const clockLabel = (clock: PragueClock) =>
  `${pad(clock.hour)}:${pad(clock.minute)}`;

/**
 * How an event's start and end read. Czech: `20. 12. – 30. 12. 2026, 15:00–17:00`.
 * `undefined` when the event has no start.
 */
export function formatEventWhen(
  start: string | undefined,
  end: string | undefined,
  lang: Lang,
): EventWhen | undefined {
  const startAt = parseEventInstant(clean(start));
  if (!startAt) return undefined;
  const startClock = pragueClock(startAt);
  const endAt = parseEventInstant(clean(end));
  const endClock = endAt ? pragueClock(endAt) : undefined;

  const time = endClock
    ? `${clockLabel(startClock)}–${clockLabel(endClock)}`
    : clockLabel(startClock);

  let day: string;
  let year: string;
  let dateText: string;
  if (!endClock || sameDay(startClock, endClock)) {
    day = dayLabel(startClock, lang, false);
    year = String(startClock.year);
    dateText = dayLabel(startClock, lang, true);
  } else if (startClock.year === endClock.year) {
    day = `${dayLabel(startClock, lang, false)} – ${dayLabel(endClock, lang, false)}`;
    year = String(startClock.year);
    dateText = `${day} ${year}`;
  } else {
    day = `${dayLabel(startClock, lang, false)} – ${dayLabel(endClock, lang, false)}`;
    year = `${startClock.year} – ${endClock.year}`;
    dateText = `${dayLabel(startClock, lang, true)} – ${dayLabel(endClock, lang, true)}`;
  }

  return {
    text: `${dateText}, ${time}`,
    year,
    day,
    time,
    datetime: startAt.toISOString(),
  };
}
