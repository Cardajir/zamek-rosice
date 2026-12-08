import { stegaClean } from "@sanity/client/stega";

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
  return typeof value === "string" ? stegaClean(value) : undefined;
}
