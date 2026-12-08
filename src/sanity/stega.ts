import type { FilterDefault } from "@sanity/client/stega";
import { stegaClean } from "@sanity/client/stega";

const strip = (value: string | null | undefined) =>
  typeof value === "string" ? stegaClean(value) : undefined;

/**
 * A string with Sanity's invisible preview marks taken out, for a value that
 * is about to become an attribute. `href`, `alt` and `aria-label` break or
 * read nonsense with those marks still in them. Visible text is left encoded,
 * so a click in the preview still finds the field it came from.
 */
export function stegaAttr(value: string): string;
export function stegaAttr(value: string | null | undefined): string | undefined;
export function stegaAttr(
  value: string | null | undefined,
): string | undefined {
  return strip(value);
}

/**
 * The same marks taken out of a string that is compared, used as a key, or
 * parsed. An enum such as `daily` no longer matches once the marks are in it,
 * and a time such as `10:00` no longer parses. The words a visitor reads stay
 * encoded; only the copy used for the decision is cleaned.
 */
export function stegaKey(value: string): string;
export function stegaKey(value: string | null | undefined): string | undefined;
export function stegaKey(value: string | null | undefined): string | undefined {
  return strip(value);
}

/**
 * Field names whose value is a key or an enum, never a sentence. The preview
 * client refuses to encode them, so a comparison against a literal still holds.
 * `label`, `title`, `note` and the rest are not in here.
 */
const LOGIC_FIELDS = new Set([
  "category",
  "days",
  "eventStatus",
  "kind",
  "network",
  "parent",
  "startRule",
  "subject",
  "tone",
]);

/** Stega filter: the default rules, plus the enum fields above. */
export const stegaFilter: FilterDefault = (props) => {
  const end = props.sourcePath.at(-1);
  if (typeof end === "string" && LOGIC_FIELDS.has(end)) return false;
  return props.filterDefault(props);
};
