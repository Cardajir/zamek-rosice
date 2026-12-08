/**
 * The opening-hours table: the rules stored in Sanity turned into the rows a
 * visitor reads. Pure functions over plain data; the words come in from the
 * dictionary, so the same code writes Czech and English.
 */

import { stegaKey } from "../sanity/stega.ts";
import type { OpeningDays, OpeningPeriod, StartRule } from "./opening.ts";

/** A rule as the table needs it: what it is for, and what the row is called. */
export interface LabelledPeriod extends Omit<OpeningPeriod, "subject"> {
  /** The name of the period: "Květen", "28. 3. – 29. 3.". */
  label?: string;
  note?: string;
  /** Every tour or place the rule applies to. */
  subjects: string[];
}

export interface HoursWords {
  days: Record<OpeningDays, string>;
  closed: string;
  /** "last tour at" */
  lastEntry: string;
  /** "tours start at" */
  startsAt: string;
  /** Sentences with `{name}` where the tour's name goes. */
  startRules: Partial<Record<StartRule, string>>;
}

export interface HoursRow {
  label: string;
  lines: string[];
}

export interface HoursGroup {
  /** The tours and places that keep these hours, in the order given. */
  names: string[];
  rows: HoursRow[];
  /** When tours start, for the subjects that start by a rule. */
  notes: string[];
}

/** `09:00` as `9:00`. Marks on the string are left, so the hours stay editable. */
const time = (value: string) => value.replace(/^0/, "");

const days = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${stegaKey(to)}T00:00:00Z`) -
      Date.parse(`${stegaKey(from)}T00:00:00Z`)) /
      86_400_000,
  ) + 1;

const DAY_KEYS = new Set<OpeningDays>([
  "daily",
  "weekdays",
  "weekends",
  "holidays",
  "weekendsAndHolidays",
]);

const dayKey = (value: string): OpeningDays | undefined => {
  const key = stegaKey(value);
  return DAY_KEYS.has(key as OpeningDays) ? (key as OpeningDays) : undefined;
};

/** One rule as a sentence: "daily 10:00–16:00, last tour at 15:00". */
export function periodLine(period: LabelledPeriod, words: HoursWords): string {
  if (period.closed || !period.opens || !period.closes) return words.closed;

  const whichDays = dayKey(period.days);
  /* A few named days need no "daily": the label already says which. */
  const everyDayOfAShortRange =
    whichDays === "daily" && days(period.dateFrom, period.dateTo) < 7;
  const dayWord = whichDays ? words.days[whichDays] : "";
  const which = everyDayOfAShortRange || !dayWord ? "" : `${dayWord} `;

  const rule = stegaKey(period.startRule ?? "none");
  if (rule === "listed" && period.startTimes?.length) {
    const starts = [...period.startTimes]
      .sort((a, b) => stegaKey(a).localeCompare(stegaKey(b)))
      .map(time)
      .join(", ");
    return `${which}${words.startsAt} ${starts}`;
  }

  const hours = `${time(period.opens)}–${time(period.closes)}`;
  const last =
    period.lastEntry && stegaKey(period.lastEntry) !== stegaKey(period.closes)
      ? `, ${words.lastEntry} ${time(period.lastEntry)}`
      : "";
  return [`${which}${hours}${last}`, period.note].filter(Boolean).join(". ");
}

/** The rows of one subject, in date order; rules sharing a label share a row. */
function rowsFor(
  periods: LabelledPeriod[],
  subject: string,
  words: HoursWords,
): HoursRow[] {
  const rows: HoursRow[] = [];
  const wanted = stegaKey(subject);
  const own = periods
    .filter((period) =>
      period.subjects.some((item) => stegaKey(item) === wanted),
    )
    .sort(
      (a, b) =>
        stegaKey(a.dateFrom).localeCompare(stegaKey(b.dateFrom)) ||
        stegaKey(a.days).localeCompare(stegaKey(b.days)),
    );

  for (const period of own) {
    const label = period.label ?? `${period.dateFrom} – ${period.dateTo}`;
    const line = periodLine(period, words);
    const last = rows.at(-1);
    /* Two labels that read the same belong on one row, marks or not. */
    if (last && stegaKey(last.label) === stegaKey(label)) last.lines.push(line);
    else rows.push({ label, lines: [line] });
  }
  return rows;
}

/** The start rule a subject follows through the season, when it has just one. */
function startRuleOf(
  periods: LabelledPeriod[],
  subject: string,
): StartRule | undefined {
  const wanted = stegaKey(subject);
  const rules = new Set(
    periods
      .filter(
        (period) =>
          period.subjects.some((item) => stegaKey(item) === wanted) &&
          !period.closed,
      )
      .map((period) => stegaKey(period.startRule ?? "none")),
  );
  const [only] = [...rules];
  if (rules.size !== 1 || only === "none" || only === "listed")
    return undefined;
  return only === "everyHour" || only === "oddHours" || only === "evenHours"
    ? only
    : undefined;
}

/**
 * The table, one group per set of hours. Subjects that keep the same hours
 * all season are listed together, as the printed timetable does.
 *
 * @param order The subjects in the order they should appear, with their names.
 */
export function hoursTable(
  periods: LabelledPeriod[],
  order: { subject: string; name: string }[],
  words: HoursWords,
): HoursGroup[] {
  const groups = new Map<string, HoursGroup>();

  for (const { subject, name } of order) {
    const rows = rowsFor(periods, subject, words);
    if (rows.length === 0) continue;

    const key = JSON.stringify(rows);
    const group = groups.get(key) ?? { names: [], rows, notes: [] };
    group.names.push(name);

    const rule = startRuleOf(periods, subject);
    const sentence = rule && words.startRules[rule];
    if (sentence) group.notes.push(sentence.replace("{name}", name));

    groups.set(key, group);
  }
  return [...groups.values()];
}
