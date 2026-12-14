import type {
  DocumentLocationResolverObject,
  DocumentResolver,
  DocumentResolverContext,
} from "sanity/presentation";
import type { Lang } from "../consts.ts";
import { PAGE_PARENTS, pagePath, type PageParent } from "../i18n/pages.ts";
import { ROUTES, routePath, type RouteId } from "../i18n/routes.ts";

/**
 * Where each document shows up on the site, so the Studio's Presentation tool
 * can open that page. Addresses come from the same route tables the site
 * uses. A type that is not rendered anywhere is left out: a location has to
 * be a page that exists.
 */

interface Place {
  title: string;
  href: string;
}

const segments = (path: string) => path.split("/").filter(Boolean);

/** The address of a code route, with the English prefix the site adds. */
const pattern = (lang: Lang, path: string, withSlug = false) => {
  const bare = path === "/" ? "" : path;
  const prefixed = lang === "en" ? `/en${bare}` : bare;
  if (!withSlug) return prefixed || "/";
  return `${prefixed}/:slug`;
};

/** The address of a page-builder page, before its own slug. */
const pagePattern = (lang: Lang, parent: PageParent) =>
  pattern(lang, PAGE_PARENTS[parent][lang] || "/", true);

/**
 * Slugs a page-builder route must not claim. A page in code already lives
 * there, and Presentation should not open a text page for it.
 */
const reserved = (parent: PageParent, lang: Lang) => {
  const base = segments(PAGE_PARENTS[parent][lang]);
  const taken = new Set<string>();
  for (const routes of Object.values(ROUTES)) {
    const parts = segments(routes[lang]);
    if (parts.length !== base.length + 1) continue;
    if (base.every((part, index) => parts[index] === part)) {
      taken.add(parts[base.length] ?? "");
    }
  }
  return taken;
};

/** The album slug the events listing uses, so an album cannot take it. */
const eventsSlug = (lang: Lang) => {
  const base = segments(ROUTES.gallery[lang]);
  const parts = segments(ROUTES.galleryEvents[lang]);
  return parts.length === base.length + 1 ? parts[base.length] : undefined;
};

const langOf = (language: unknown): Lang => (language === "en" ? "en" : "cs");

/** The same page in both languages, titled so the two can be told apart. */
const inBoth = (title: string, id: RouteId): Place[] => [
  { title, href: routePath(id, "cs") },
  { title: `${title} (en)`, href: routePath(id, "en") },
];

const PARENTS = Object.keys(PAGE_PARENTS) as PageParent[];

const pageDocuments: DocumentResolver[] = PARENTS.flatMap((parent) =>
  (["cs", "en"] as const).map((lang) => {
    const taken = reserved(parent, lang);
    return {
      route: pagePattern(lang, parent),
      resolve: ({ params }: DocumentResolverContext) => {
        const slug = params.slug;
        if (!slug || taken.has(slug)) return undefined;
        return {
          filter: `_type == "page" && language == $lang && slug.current == $slug && coalesce(parent, "none") == $parent`,
          params: { lang, slug, parent },
        };
      },
    };
  }),
);

export const mainDocuments: DocumentResolver[] = [
  { route: ["/", "/en"], type: "homePage" },
  {
    route: pattern("cs", ROUTES.news.cs, true),
    filter: `_type == "post" && language == "cs" && slug.current == $slug`,
  },
  {
    route: pattern("en", ROUTES.news.en, true),
    filter: `_type == "post" && language == "en" && slug.current == $slug`,
  },
  {
    route: pattern("cs", ROUTES.tours.cs, true),
    filter: `_type == "tour" && slug.cs.current == $slug`,
  },
  {
    route: pattern("en", ROUTES.tours.en, true),
    filter: `_type == "tour" && coalesce(slug.en.current, slug.cs.current) == $slug`,
  },
  ...(["cs", "en"] as const).map((lang) => {
    const blocked = eventsSlug(lang);
    const slug =
      lang === "en"
        ? "coalesce(slug.en.current, slug.cs.current)"
        : "slug.cs.current";
    return {
      route: pattern(lang, ROUTES.gallery[lang], true),
      resolve: ({ params }: DocumentResolverContext) => {
        const value = params.slug;
        if (!value || value === blocked) return undefined;
        return {
          filter: `_type == "gallery" && ${slug} == $slug`,
          params: { slug: value },
        };
      },
    };
  }),
  ...pageDocuments,
];

const detail = (
  title: string | undefined,
  href: string,
  fallback: string,
): Place => ({ title: title?.trim() || fallback, href });

export const locations: Record<string, DocumentLocationResolverObject> = {
  homePage: {
    select: { heading: "heading.cs" },
    resolve: () => ({ locations: inBoth("Úvodní stránka", "home") }),
  },
  siteSettings: {
    select: { email: "email" },
    resolve: () => ({
      locations: [
        ...inBoth("Kontakty", "contact"),
        ...inBoth("Statutární informace", "statutory"),
        ...inBoth("Úvodní stránka", "home"),
      ],
    }),
  },
  navigation: {
    select: { label: "groups.0.label.cs" },
    resolve: () => ({ locations: inBoth("Úvodní stránka", "home") }),
  },
  visitInfo: {
    select: { intro: "intro.cs" },
    resolve: () => ({
      locations: [
        ...inBoth("Kde nás najdete", "directions"),
        ...inBoth("Vstupné a provozní doba", "admission"),
        ...inBoth("Úvodní stránka", "home"),
      ],
    }),
  },
  page: {
    select: {
      title: "title",
      slug: "slug.current",
      language: "language",
      parent: "parent",
    },
    resolve: (doc) => {
      if (!doc?.slug) return undefined;
      const lang = langOf(doc.language);
      return {
        locations: [
          detail(doc.title, pagePath(doc.parent, doc.slug, lang), "Stránka"),
        ],
      };
    },
  },
  post: {
    select: {
      title: "title",
      slug: "slug.current",
      language: "language",
    },
    resolve: (doc) => {
      if (!doc?.slug) return undefined;
      const lang = langOf(doc.language);
      return {
        locations: [
          detail(doc.title, routePath("news", lang, doc.slug), "Aktualita"),
          {
            title: lang === "en" ? "News and events" : "Aktuality a akce",
            href: routePath("news", lang),
          },
        ],
      };
    },
  },
  tour: {
    select: {
      titleCs: "title.cs",
      titleEn: "title.en",
      slugCs: "slug.cs.current",
      slugEn: "slug.en.current",
      showOnHome: "showOnHome",
    },
    resolve: (doc) => {
      const slugCs = doc?.slugCs;
      const slugEn = doc?.slugEn || slugCs;
      return {
        locations: [
          ...(slugCs
            ? [
                detail(
                  doc?.titleCs,
                  routePath("tours", "cs", slugCs),
                  "Prohlídka",
                ),
              ]
            : []),
          ...(slugEn
            ? [
                detail(
                  doc?.titleEn || doc?.titleCs,
                  routePath("tours", "en", slugEn),
                  "Prohlídka (en)",
                ),
              ]
            : []),
          ...inBoth("Prohlídky a expozice", "tours"),
          ...(doc?.showOnHome ? inBoth("Úvodní stránka", "home") : []),
        ],
      };
    },
  },
  gallery: {
    select: {
      titleCs: "title.cs",
      titleEn: "title.en",
      slugCs: "slug.cs.current",
      slugEn: "slug.en.current",
      category: "category",
    },
    resolve: (doc) => {
      const slugCs = doc?.slugCs;
      const slugEn = doc?.slugEn || slugCs;
      const events = doc?.category === "events";
      return {
        locations: [
          ...(slugCs
            ? [
                detail(
                  doc?.titleCs,
                  routePath("gallery", "cs", slugCs),
                  "Album",
                ),
              ]
            : []),
          ...(slugEn
            ? [
                detail(
                  doc?.titleEn || doc?.titleCs,
                  routePath("gallery", "en", slugEn),
                  "Album (en)",
                ),
              ]
            : []),
          ...inBoth(
            events ? "Fotogalerie z akcí" : "Fotogalerie",
            events ? "galleryEvents" : "gallery",
          ),
        ],
      };
    },
  },
  ticketList: {
    select: { bar: "showInStatusBar" },
    resolve: (doc) => ({
      locations: [
        ...inBoth("Vstupné a provozní doba", "admission"),
        ...(doc?.bar ? inBoth("Úvodní stránka", "home") : []),
      ],
    }),
  },
  openingPeriod: {
    select: { label: "label.cs" },
    resolve: () => ({
      locations: [
        ...inBoth("Vstupné a provozní doba", "admission"),
        ...inBoth("Úvodní stránka", "home"),
      ],
    }),
  },
  person: {
    select: { name: "name" },
    resolve: () => ({ locations: inBoth("Kontakty", "contact") }),
  },
  partner: {
    select: { footer: "showInFooter" },
    resolve: (doc) => ({
      locations: [
        ...inBoth("Partneři zámku", "partners"),
        ...(doc?.footer ? inBoth("Úvodní stránka", "home") : []),
      ],
    }),
  },
  mediaMention: {
    select: { title: "title" },
    resolve: () => ({ locations: inBoth("Zámek v médiích", "media") }),
  },
  fileDocument: {
    select: { title: "title.cs" },
    resolve: () => ({
      locations: inBoth("Statutární informace", "statutory"),
    }),
  },
};
