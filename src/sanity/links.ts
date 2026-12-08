import type { Lang } from "../consts.ts";
import { pagePath } from "../i18n/pages.ts";
import { ROUTES, routePath, type RouteId } from "../i18n/routes.ts";
import { stegaAttr, stegaKey } from "./stega.ts";

export interface NavLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface RawLink {
  label?: string;
  kind?: "internal" | "route" | "external" | "file";
  route?: string;
  url?: string;
  target?: {
    _type: string;
    parent?: string;
    slug?: string;
    translated?: { slug?: string; parent?: string } | null;
  } | null;
}

const isRoute = (value: unknown): value is RouteId =>
  typeof value === "string" && value in ROUTES;

/**
 * Turn a stored link into a label and an address. `undefined` when it leads
 * nowhere. The type, the slug and the parent are read with preview marks
 * removed: a marked `_type` never equals `"page"`, and the link was dropped.
 */
export function resolveLink(
  raw: RawLink | null | undefined,
  lang: Lang,
): NavLink | undefined {
  if (!raw?.label) return undefined;
  const label = raw.label;
  const kind = stegaKey(raw.kind);

  const route = stegaKey(raw.route);
  if (kind === "route" && isRoute(route)) {
    return { label, href: stegaAttr(routePath(route, lang)) };
  }
  if (kind === "external" && raw.url) {
    return {
      label,
      href: stegaAttr(raw.url),
      external: /^https?:/.test(raw.url),
    };
  }

  const target = raw.target;
  const type = stegaKey(target?._type);
  const slug = stegaKey(target?.slug);
  if (kind !== "internal" || !slug) return undefined;

  switch (type) {
    case "tour":
      return { label, href: stegaAttr(routePath("tours", lang, slug)) };
    case "gallery":
      return { label, href: stegaAttr(routePath("gallery", lang, slug)) };
    case "post": {
      const translated = stegaKey(target?.translated?.slug);
      return translated
        ? { label, href: stegaAttr(routePath("news", lang, translated)) }
        : { label, href: stegaAttr(routePath("news", "cs", slug)) };
    }
    case "page": {
      /* A page with no translation yet is linked in Czech rather than to a 404. */
      const translated = stegaKey(target?.translated?.slug);
      return translated
        ? {
            label,
            href: stegaAttr(
              pagePath(target?.translated?.parent, translated, lang),
            ),
          }
        : {
            label,
            href: stegaAttr(pagePath(target?.parent, slug, "cs")),
          };
    }
    default:
      return undefined;
  }
}
