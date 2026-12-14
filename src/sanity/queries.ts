import { LANGS, type Lang } from "@/consts.ts";
import { OPENING_2026 } from "@/data/opening-2026.ts";
import { fallbackShell } from "@/data/shell.ts";
import { ui } from "@/i18n/ui.ts";
import { ROUTES, type RouteId } from "@/i18n/routes.ts";
import { homePosts, splitPosts } from "@/utils/news.ts";
import type { Closure, OpeningPeriod } from "@/utils/opening.ts";
import type { StoredSeo } from "@/utils/seo.ts";
import { query } from "./client.ts";
import { resolveLink, type NavLink, type RawLink } from "./links.ts";
import { stegaKey } from "./stega.ts";

/* ------------------------------------------------------------ fragments -- */

export const text = (field: string) => `coalesce(${field}[$lang], ${field}.cs)`;

export const IMAGE = `{
  "url": asset->url,
  "width": asset->metadata.dimensions.width,
  "height": asset->metadata.dimensions.height,
  "alt": ${text("alt")},
  "caption": ${text("caption")},
  credit,
  "focus": hotspot{ x, y }
}`;

/** A document's SEO in the language of the request. Empty fields stay empty. */
export const SEO = `{
  "title": ${text("metaTitle")},
  "description": ${text("metaDescription")},
  "image": ogImage${IMAGE},
  noindex
}`;

/*
 * A link as stored, with what is needed to turn its target into an address.
 * Pages and news have one document per language: the reference points at the
 * Czech one and the translation is looked up through the plugin's metadata.
 * v6 stores that language on `language` (the `_key` is random); older metadata
 * stored it on `_key`. Match either, as the plugin's upgrade notes describe.
 *
 * `reference->` under the drafts perspective can come back empty when the
 * target has no draft of its own. Take a draft only when it actually has an
 * address; otherwise the published document. A page stores `slug.current`,
 * a tour or album stores `slug[lang].current`: either shape has to work,
 * without asking `_type` first (that check is what dropped page links).
 */
const LINK = `{
  "label": ${text("label")},
  kind,
  route,
  url,
  "target": coalesce(
    *[_id == "drafts." + ^.reference._ref && (defined(slug.current) || defined(slug.cs.current))][0],
    *[_id == ^.reference._ref][0]
  ){
    _type,
    parent,
    "slug": coalesce(slug.current, slug[$lang].current, slug.cs.current),
    "translated": select(
      $lang != "cs" && _type in ["page", "post"] => *[
        _type == "translation.metadata" && (
          references(^._id) ||
          references(select(
            string::startsWith(^._id, "drafts.") => string::split(^._id, "drafts.")[1],
            ^._id
          ))
        )
      ][0].translations[language == $lang || _key == $lang][0].value->{
        "slug": slug.current,
        parent
      }
    )
  }
}`;

const POST = `{
  title,
  "slug": slug.current,
  kind,
  perex,
  publishedAt,
  "createdAt": _createdAt,
  featured,
  eventStart,
  eventEnd,
  eventPrice,
  "image": image${IMAGE}
}`;

/* ---------------------------------------------------------------- types -- */

export interface Image {
  url: string;
  width: number;
  height: number;
  alt?: string;
  caption?: string;
  credit?: string;
  /** The point an editor marked as the photograph's subject, 0 to 1 from the top left. */
  focus?: { x?: number; y?: number } | null;
}

export type { NavLink } from "./links.ts";

export interface Post {
  title: string;
  slug: string;
  kind: "news" | "event";
  perex?: string;
  publishedAt: string;
  /** When the document was created. Sorts a news item that has no publication date. */
  createdAt?: string;
  /** Pinned above the listing. At most one published post per language. */
  featured?: boolean;
  eventStart?: string;
  eventEnd?: string;
  eventPrice?: string;
  image?: Image;
}

export interface Shell {
  organisation: string;
  street: string;
  postalCode: string;
  locality: string;
  phone?: string;
  mobile?: string;
  email?: string;
  socials: { network: string; url: string }[];
  /** The organisation's company number (IČ), for structured data. */
  companyId?: string;
  /** The castle's coordinates, for structured data. */
  location?: { lat?: number; lng?: number };
  rating?: { value: number; source?: string; url?: string; label?: string };
  groups: { label: string; items: NavLink[] }[];
  /** Single links on the left, after the groups. */
  mainLinks: NavLink[];
  topLinks: NavLink[];
  footerColumns: NavLink[][];
  partners: { name: string; url?: string; logo?: string }[];
  /** Full and reduced admission, for the status bar. */
  prices: number[];
  opening: OpeningPeriod[];
  /** Days the castle is shut whatever the opening hours say. */
  closures: Closure[];
  cta?: { title: string; image?: Image; link?: NavLink };
  /** The photograph at the top of every subpage: the home page's hero, as the design has it. */
  pageHero?: Image;
  /** The name appended to a page title and used as `og:site_name`, in this language. */
  siteName?: string;
  /** The site's name in every language, for structured data that names it once. */
  siteNames?: Partial<Record<Lang, string>>;
  /** Description of the picture shown when a page has none of its own. */
  ogImageAlt?: string;
  /** Title, description and picture used when a page sets none of its own. */
  defaultSeo?: StoredSeo;
  /** SEO of the pages that live in code, keyed by the route. */
  routeSeo: Partial<Record<RouteId, StoredSeo>>;
}

const links = (raw: RawLink[] | null | undefined, lang: Lang): NavLink[] =>
  (raw ?? []).flatMap((item) => resolveLink(item, lang) ?? []);

/**
 * The listing was renamed in code. A menu item that still says the old name
 * shows the new one, so the published navigation does not have to be edited.
 * Any other label, such as the footer's "Akce a pronájmy", is left as written.
 */
function listingTitle(items: NavLink[], lang: Lang): NavLink[] {
  const previous = lang === "en" ? "News" : "Aktuality";
  const title = ui(lang).newsPage;
  return items.map((item) =>
    stegaKey(item.label) === previous ? { ...item, label: title } : item,
  );
}

/* ---------------------------------------------------------------- shell -- */

interface RawPeriod extends Omit<OpeningPeriod, "subject"> {
  subjects?: (string | null)[];
}

interface RawShell {
  settings?: Partial<Shell> | null;
  navigation?: {
    groups?: { label?: string; items?: RawLink[] }[];
    mainLinks?: RawLink[];
    topLinks?: RawLink[];
    footerColumns?: { items?: RawLink[] }[];
  } | null;
  partners?: Shell["partners"];
  prices?: (number | null)[] | null;
  opening?: RawPeriod[];
  closures?: Closure[] | null;
  cta?: { title?: string; image?: Image; link?: RawLink } | null;
  pageHero?: Image | null;
  routeSeo?: (StoredSeo & { route?: string | null })[] | null;
}

const SHELL = `{
  "settings": *[_id == "siteSettings"][0]{
    "organisation": ${text("organisation")},
    street, postalCode, locality, phone, mobile, email, companyId,
    location{ lat, lng },
    socials[]{ network, url },
    rating{ value, source, url, "label": ${text("label")} },
    "siteName": ${text("siteName")},
    "siteNames": siteName{ cs, en },
    "ogImageAlt": ${text("ogImageAlt")},
    "defaultSeo": seo${SEO}
  },
  "routeSeo": *[_id == "siteSettings"][0].routeSeo[]{
    route,
    "title": ${text("seo.metaTitle")},
    "description": ${text("seo.metaDescription")},
    "image": seo.ogImage${IMAGE},
    noindex
  },
  "navigation": *[_id == "navigation"][0]{
    groups[]{ "label": ${text("label")}, items[]${LINK} },
    mainLinks[]${LINK},
    topLinks[]${LINK},
    footerColumns[]{ items[]${LINK} }
  },
  "partners": *[_type == "partner" && showInFooter == true] | order(order asc){
    name, url, "logo": logo.asset->url
  },
  "prices": *[_type == "ticketList" && showInStatusBar == true][0].rows[0..1]{ "price": prices[0] }.price,
  "opening": *[_type == "openingPeriod"]{
    kind, dateFrom, dateTo, days, closed, opens, closes, lastEntry,
    startRule, startTimes, priority,
    "subjects": appliesTo[]->subject
  },
  "closures": *[_id == "visitInfo"][0].closures[defined(from)]{
    from, to, "reason": ${text("reason")}
  },
  "pageHero": *[_id == "homePage"][0].heroImage${IMAGE},
  "cta": *[_id == "homePage"][0].cta{
    "title": ${text("title")},
    "image": image${IMAGE},
    link${LINK}
  }
}`;

/** One rule per subject, as `src/utils/opening.ts` reads them. */
function expand(periods: RawPeriod[] | undefined): OpeningPeriod[] {
  return (periods ?? []).flatMap(({ subjects, ...rule }) =>
    (subjects ?? [])
      .filter((subject): subject is string => Boolean(subject))
      .map((subject) => ({ ...rule, subject })),
  );
}

/** Keep an SEO object only when an editor has filled something in. */
function storedOf(raw?: StoredSeo | null): StoredSeo | undefined {
  if (!raw) return undefined;
  const title = raw.title?.trim() || undefined;
  const description = raw.description?.trim() || undefined;
  const image = raw.image?.url ? raw.image : undefined;
  const noindex = raw.noindex === true ? true : undefined;
  if (!title && !description && !image && !noindex) return undefined;
  return { title, description, image, noindex };
}

function namesOf(
  raw?: Partial<Record<Lang, string | null>> | null,
): Shell["siteNames"] {
  const cs = raw?.cs?.trim();
  const en = raw?.en?.trim();
  return { ...(cs ? { cs } : {}), ...(en ? { en } : {}) };
}

function routesOf(entries: RawShell["routeSeo"]): Shell["routeSeo"] {
  const map: Shell["routeSeo"] = {};
  for (const entry of entries ?? []) {
    const route = entry?.route && stegaKey(entry.route);
    if (!route || !(route in ROUTES)) continue;
    const seo = storedOf(entry);
    if (seo) map[route as RouteId] = seo;
  }
  return map;
}

/**
 * What every page shares: contact details, the menu, the footer, admission
 * for the status bar and the opening hours. Anything Sanity does not have yet
 * falls back to the static copy in `src/data`.
 */
export async function getShell(lang: Lang): Promise<Shell> {
  const fallback = fallbackShell(lang);
  const raw = await query<RawShell>(SHELL, { lang }, {});

  const groups = (raw.navigation?.groups ?? [])
    .map((group) => ({
      label: group.label ?? "",
      items: listingTitle(links(group.items, lang), lang),
    }))
    .filter((group) => group.label && group.items.length > 0);
  const mainLinks = listingTitle(links(raw.navigation?.mainLinks, lang), lang);
  const topLinks = listingTitle(links(raw.navigation?.topLinks, lang), lang);
  const footerColumns = (raw.navigation?.footerColumns ?? [])
    .map((column) => listingTitle(links(column.items, lang), lang))
    .filter((column) => column.length > 0);
  const prices = (raw.prices ?? []).filter(
    (price): price is number => typeof price === "number",
  );
  const opening = expand(raw.opening);
  const settings = raw.settings ?? {};

  return {
    ...fallback,
    ...Object.fromEntries(
      Object.entries(settings).filter(([, value]) => value != null),
    ),
    socials: settings.socials ?? [],
    groups: groups.length > 0 ? groups : fallback.groups,
    mainLinks,
    topLinks: topLinks.length > 0 ? topLinks : fallback.topLinks,
    footerColumns:
      footerColumns.length > 0 ? footerColumns : fallback.footerColumns,
    partners: raw.partners ?? [],
    prices: prices.length > 0 ? prices : fallback.prices,
    opening: opening.length > 0 ? opening : OPENING_2026,
    closures: (raw.closures ?? []).map(({ from, to, reason }) => ({
      from,
      ...(to ? { to } : {}),
      ...(reason ? { reason } : {}),
    })),
    cta: raw.cta?.title
      ? {
          title: raw.cta.title,
          image: raw.cta.image,
          link: resolveLink(raw.cta.link, lang),
        }
      : fallback.cta,
    pageHero: raw.pageHero?.url ? raw.pageHero : undefined,
    siteName: settings.siteName?.trim() || undefined,
    siteNames: namesOf(settings.siteNames),
    ogImageAlt: settings.ogImageAlt?.trim() || undefined,
    defaultSeo: storedOf(settings.defaultSeo),
    routeSeo: routesOf(raw.routeSeo),
  };
}

/* ----------------------------------------------------------------- home -- */

export interface TourCard {
  title: string;
  slug: string;
  perex?: string;
  kind: "tour" | "exhibition" | "outdoor";
  duration?: { min?: number; max?: number; unlimited?: boolean };
  free?: boolean;
  image?: Image;
  /** Slug of the album linked to the tour, in the requested language. */
  gallery?: string;
  /** Title of the price list that covers the tour, for a link straight to it. */
  priceList?: string;
}

export interface Promo {
  eyebrow?: string;
  title: string;
  text?: string;
  images: Image[];
  link?: NavLink;
}

export interface Home {
  heading?: string;
  headingLink?: NavLink;
  heroImage?: Image;
  /** The wide photograph above the visitors' rating. */
  secondImage?: Image;
  heritageNote?: string;
  promos: Promo[];
  quote?: { text: string; author?: string; date?: string };
  tours: TourCard[];
  posts: Post[];
  /** The home page's own SEO. Empty fields fall back to the site defaults. */
  seo?: StoredSeo;
}

interface RawHome {
  home?: {
    heading?: string;
    headingLink?: RawLink;
    heroImage?: Image;
    secondImage?: Image;
    heritageNote?: string;
    promos?: (Omit<Promo, "link" | "images"> & {
      images?: Image[];
      link?: RawLink;
    })[];
    quote?: Home["quote"];
    seo?: StoredSeo | null;
  } | null;
  tours?: TourCard[];
  posts?: Post[];
}

const HOME = `{
  "home": *[_id == "homePage"][0]{
    "heading": ${text("heading")},
    headingLink${LINK},
    "heroImage": heroImage${IMAGE},
    "secondImage": secondImage${IMAGE},
    "heritageNote": ${text("heritageNote")},
    promos[]{
      "eyebrow": ${text("eyebrow")},
      "title": ${text("title")},
      "text": ${text("text")},
      images[]${IMAGE},
      link${LINK}
    },
    quote{ "text": ${text("text")}, "author": ${text("author")}, date },
    "seo": seo${SEO}
  },
  "tours": *[_type == "tour" && showOnHome == true] | order(order asc){
    "title": ${text("title")},
    "slug": coalesce(slug[$lang].current, slug.cs.current),
    "perex": ${text("perex")},
    kind, duration, free,
    "image": images[0]${IMAGE}
  },
  "posts": *[_type == "post" && language == $lang && defined(slug.current)]${POST}
}`;

/** The home page: its own texts, the tours it shows and the events list. */
export async function getHome(lang: Lang): Promise<Home> {
  const raw = await query<RawHome>(HOME, { lang }, {});
  const home = raw.home ?? {};

  /* At most two news items, then upcoming events, four in all. */
  const posts = homePosts(
    (raw.posts ?? []).map((post) => ({
      ...post,
      image: post.image?.url ? post.image : undefined,
    })),
    new Date(),
  );

  return {
    heading: home.heading,
    headingLink: resolveLink(home.headingLink, lang),
    heroImage: home.heroImage?.url ? home.heroImage : undefined,
    secondImage: home.secondImage?.url ? home.secondImage : undefined,
    heritageNote: home.heritageNote,
    promos: (home.promos ?? []).map((promo) => ({
      ...promo,
      images: (promo.images ?? []).filter((image) => image?.url),
      link: resolveLink(promo.link, lang),
    })),
    quote: home.quote?.text ? home.quote : undefined,
    seo: storedOf(home.seo),
    tours: (raw.tours ?? []).map((tour) => ({
      ...tour,
      image: tour.image?.url ? tour.image : undefined,
    })),
    posts,
  };
}

/* ----------------------------------------------------------------- page -- */

export interface TextPage {
  title: string;
  perex?: string;
  parent?: string;
  slug: string;
  /** The same page in the other languages, for `hreflang`. */
  translations: { lang: Lang; slug: string; parent?: string }[];
  seo?: StoredSeo;
}

const PAGE = `*[_type == "page" && language == $lang && slug.current == $slug
    && coalesce(parent, "none") == $parent][0]{
  title, perex, parent, "slug": slug.current,
  "seo": seo${SEO},
  "translations": *[_type == "translation.metadata" && references(^._id)][0]
    .translations[]{ "lang": coalesce(language, _key), "slug": value->slug.current, "parent": value->parent }
}`;

/** A page-builder page by where it sits and its slug, or `undefined`. */
export async function getPage(
  lang: Lang,
  parent: string,
  slug: string,
): Promise<TextPage | undefined> {
  const page = await query<TextPage | null>(PAGE, { lang, parent, slug }, null);
  if (!page) return undefined;
  return {
    ...page,
    seo: storedOf(page.seo),
    translations: (page.translations ?? []).filter((item) => item?.slug),
  };
}

/** The shell for this request, loaded once however many components ask. */
export function shellFor(locals: App.Locals): Promise<Shell> {
  locals.shell ??= getShell(locals.lang ?? "cs");
  return locals.shell;
}

/* ----------------------------------------------------- formatted text -- */

/* Portable Text with its photographs resolved to an address and a size. */
const BODY = `[]{
  ...,
  _type == "imageWithAlt" => {
    "url": asset->url,
    "width": asset->metadata.dimensions.width,
    "height": asset->metadata.dimensions.height,
    "alt": ${text("alt")},
    "caption": ${text("caption")},
    credit
  }
}`;

/* ---------------------------------------------------------- text page -- */

export interface PageSection {
  _type: string;
  _key: string;
  body?: unknown[];
}

const PAGE_SECTIONS = `*[_type == "page" && language == $lang && slug.current == $slug
    && coalesce(parent, "none") == $parent][0].sections[]{
  _type, _key,
  "body": body${BODY}
}`;

/** The sections of a page-builder page, in order. */
export async function getPageSections(
  lang: Lang,
  parent: string,
  slug: string,
): Promise<PageSection[]> {
  return query<PageSection[]>(PAGE_SECTIONS, { lang, parent, slug }, []);
}

/* ---------------------------------------------------------------- news -- */

export interface News {
  /** The highlighted item, when it is still worth showing. */
  featured?: Post;
  /** News items only, newest first. They stay until an editor deletes them. */
  news: Post[];
  /** Events that have not ended, soonest first. */
  upcoming: Post[];
  /** Events that have ended, most recent first. No news. */
  past: Post[];
}

const NEWS = `*[_type == "post" && language == $lang && defined(slug.current)]${POST}`;

/**
 * The listing. Which list an item belongs to is decided here, at request
 * time, in Europe/Prague — not by a stored flag.
 */
export async function getNews(lang: Lang): Promise<News> {
  const posts = await query<Post[]>(NEWS, { lang }, []);
  return splitPosts(
    posts.map((post) => ({
      ...post,
      image: post.image?.url ? post.image : undefined,
    })),
    new Date(),
  );
}

export interface PostDetail extends Post {
  body?: unknown[];
  /** When the item was last edited, for `dateModified`. */
  updatedAt?: string;
  eventTimeNote?: string;
  eventPlace?: string;
  eventTicketUrl?: string;
  eventStatus?: string;
  /** The same item in the other languages, for `hreflang`. */
  translations: { lang: string; slug: string }[];
  seo?: StoredSeo;
}

const POST_DETAIL = `*[_type == "post" && language == $lang && slug.current == $slug][0]{
  title, "slug": slug.current, kind, perex, publishedAt, "updatedAt": _updatedAt,
  eventStart, eventEnd, eventPrice, eventTimeNote, eventPlace, eventTicketUrl, eventStatus,
  "image": image${IMAGE},
  "body": body${BODY},
  "seo": seo${SEO},
  "translations": *[_type == "translation.metadata" && references(^._id)][0]
    .translations[]{ "lang": coalesce(language, _key), "slug": value->slug.current }
}`;

/** One news item or event by its slug, or `undefined`. */
export async function getPost(
  lang: Lang,
  slug: string,
): Promise<PostDetail | undefined> {
  const post = await query<PostDetail | null>(
    POST_DETAIL,
    { lang, slug },
    null,
  );
  if (!post) return undefined;
  return {
    ...post,
    image: post.image?.url ? post.image : undefined,
    seo: storedOf(post.seo),
    translations: (post.translations ?? []).filter((item) => item?.slug),
  };
}

/* --------------------------------------------------------------- tours -- */

export interface TourDetail extends TourCard {
  body?: unknown[];
  images: Image[];
  /** The tour's slug in every language, for `hreflang`. */
  slugs: Partial<Record<Lang, string>>;
  seo?: StoredSeo;
}

const TOUR_FIELDS = `
  "title": ${text("title")},
  "slug": coalesce(slug[$lang].current, slug.cs.current),
  "perex": ${text("perex")},
  kind, duration, free,
  "image": images[0]${IMAGE},
  "gallery": coalesce(gallery->slug[$lang].current, gallery->slug.cs.current),
  "priceList": *[_type == "ticketList" && references(^._id)] | order(order asc)[0]{
    "title": ${text("title")}
  }.title`;

const TOURS = `*[_type == "tour"] | order(order asc){${TOUR_FIELDS}}`;

/** Every tour and exhibition, in the order an editor set. */
export async function getTours(lang: Lang): Promise<TourCard[]> {
  const tours = await query<TourCard[]>(TOURS, { lang }, []);
  return tours.map((tour) => ({
    ...tour,
    image: tour.image?.url ? tour.image : undefined,
  }));
}

const TOUR = `*[_type == "tour" && coalesce(slug[$lang].current, slug.cs.current) == $slug][0]{
  ${TOUR_FIELDS},
  "body": coalesce(body[$lang], body.cs)${BODY},
  "images": images[]${IMAGE},
  "slugs": { "cs": slug.cs.current, "en": slug.en.current },
  "seo": seo${SEO}
}`;

/** One tour by its slug in a language, or `undefined`. */
export async function getTour(
  lang: Lang,
  slug: string,
): Promise<TourDetail | undefined> {
  const tour = await query<TourDetail | null>(TOUR, { lang, slug }, null);
  if (!tour) return undefined;
  return {
    ...tour,
    image: tour.image?.url ? tour.image : undefined,
    images: (tour.images ?? []).filter((image) => image?.url),
    seo: storedOf(tour.seo),
  };
}

/* ------------------------------------------------------------- search -- */

const NEWS_LANGUAGES = `array::unique(*[_type == "post"].language)`;

/** The languages that have news items, so an empty list is kept out of search. */
export async function getNewsLanguages(): Promise<Lang[]> {
  const langs = await query<(string | null)[]>(NEWS_LANGUAGES, {}, ["cs"]);
  return LANGS.filter((lang) => langs.includes(lang));
}

/** Slugs per language, and when the document last changed. */
export interface SitemapDocuments {
  tours: {
    slugs: Partial<Record<Lang, string>>;
    updatedAt?: string;
    noindex?: boolean;
  }[];
  albums: {
    slugs: Partial<Record<Lang, string>>;
    updatedAt?: string;
    /** `events` albums are not in the gallery's list, so none is its front page. */
    category?: "castle" | "events";
    noindex?: boolean;
  }[];
  posts: {
    lang: string;
    slug: string;
    updatedAt?: string;
    noindex?: boolean;
    translations?: { lang: string; slug?: string }[] | null;
  }[];
  pages: {
    lang: string;
    slug: string;
    parent?: string;
    updatedAt?: string;
    noindex?: boolean;
    translations?: { lang: string; slug?: string; parent?: string }[] | null;
  }[];
  /** Code routes an editor has asked search engines to skip. */
  hiddenRoutes?: string[];
}

const SLUGS = `{ "cs": slug.cs.current, "en": slug.en.current }`;

const SITEMAP = `{
  "tours": *[_type == "tour" && defined(slug.cs.current)] | order(order asc){
    "slugs": ${SLUGS}, "updatedAt": _updatedAt, "noindex": seo.noindex == true
  },
  "albums": *[_type == "gallery" && (count(images) > 0
      || (category == "events" && count(videos) > 0))] | order(order asc){
    "slugs": ${SLUGS}, "updatedAt": _updatedAt,
    "category": coalesce(category, "castle"),
    "noindex": seo.noindex == true
  },
  "posts": *[_type == "post" && defined(slug.current)] | order(publishedAt desc){
    "lang": language, "slug": slug.current, "updatedAt": _updatedAt,
    "noindex": seo.noindex == true,
    "translations": *[_type == "translation.metadata" && references(^._id)][0]
      .translations[]{ "lang": coalesce(language, _key), "slug": value->slug.current }
  },
  "pages": *[_type == "page" && defined(slug.current)]{
    "lang": language, "slug": slug.current, parent, "updatedAt": _updatedAt,
    "noindex": seo.noindex == true,
    "translations": *[_type == "translation.metadata" && references(^._id)][0]
      .translations[]{ "lang": coalesce(language, _key), "slug": value->slug.current, "parent": value->parent }
  },
  "hiddenRoutes": *[_id == "siteSettings"][0].routeSeo[seo.noindex == true].route
}`;

/** Every published tour, album, news item and text page, for the sitemap. */
export async function getSitemapDocuments(): Promise<SitemapDocuments> {
  const raw = await query<Partial<SitemapDocuments>>(SITEMAP, {}, {});
  return {
    tours: raw.tours ?? [],
    albums: raw.albums ?? [],
    posts: raw.posts ?? [],
    pages: raw.pages ?? [],
    hiddenRoutes: (raw.hiddenRoutes ?? []).filter((id): id is string =>
      Boolean(id),
    ),
  };
}

/** What the plain-text summaries for AI assistants are written from. */
export interface LlmsContent {
  pages: {
    title: string;
    perex?: string;
    parent?: string;
    slug: string;
    sections?: { body?: unknown[] }[] | null;
    seoTitle?: string;
    seoDescription?: string;
  }[];
  tours: {
    title: string;
    titleEn?: string;
    perex?: string;
    perexEn?: string;
    slug: string;
    slugEn?: string;
    kind?: TourCard["kind"];
    duration?: TourCard["duration"];
    free?: boolean;
    body?: unknown[];
    bodyEn?: unknown[];
    seoTitle?: string;
    seoTitleEn?: string;
    seoDescription?: string;
    seoDescriptionEn?: string;
  }[];
  posts: (Pick<
    Post,
    | "title"
    | "slug"
    | "kind"
    | "perex"
    | "publishedAt"
    | "eventStart"
    | "eventEnd"
  > & { seoTitle?: string; seoDescription?: string })[];
}

const LLMS = `{
  "pages": *[_type == "page" && language == "cs" && defined(slug.current)]
    | order(parent asc, title asc){
    title, perex, parent, "slug": slug.current,
    "sections": sections[_type == "sectionRichText"]{ body },
    "seoTitle": seo.metaTitle.cs, "seoDescription": seo.metaDescription.cs
  },
  "tours": *[_type == "tour" && defined(slug.cs.current)] | order(order asc){
    "title": title.cs, "titleEn": title.en,
    "perex": perex.cs, "perexEn": perex.en,
    "slug": slug.cs.current, "slugEn": slug.en.current,
    kind, duration, free,
    "body": body.cs, "bodyEn": body.en,
    "seoTitle": seo.metaTitle.cs, "seoTitleEn": seo.metaTitle.en,
    "seoDescription": seo.metaDescription.cs, "seoDescriptionEn": seo.metaDescription.en
  },
  "posts": *[_type == "post" && language == "cs" && defined(slug.current)]
    | order(publishedAt desc)[0...20]{
    title, "slug": slug.current, kind, perex, publishedAt, eventStart, eventEnd,
    "seoTitle": seo.metaTitle.cs, "seoDescription": seo.metaDescription.cs
  }
}`;

/** Text pages, tours and recent news in the words editors wrote them. */
export async function getLlmsContent(): Promise<LlmsContent> {
  const raw = await query<Partial<LlmsContent>>(LLMS, {}, {});
  return {
    pages: (raw.pages ?? []).filter((page) => page.title && page.slug),
    tours: (raw.tours ?? []).filter((tour) => tour.title && tour.slug),
    posts: (raw.posts ?? []).filter((post) => post.title && post.slug),
  };
}
