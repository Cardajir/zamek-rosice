import assert from "node:assert/strict";
import { test } from "node:test";
import type { DocumentResolverContext } from "sanity/presentation";
import { mainDocuments, locations } from "./presentation.ts";

const context = (slug: string): DocumentResolverContext => ({
  origin: "https://zamek-rosice.cz",
  path: "/",
  params: { slug },
});

const byRoute = (route: string) => {
  const found = mainDocuments.find((item) => item.route === route);
  assert.ok(found, route);
  return found;
};

test("a text page opens on its own address, in the language it was written", () => {
  assert.deepEqual(
    locations.page?.resolve({
      title: "Z historie",
      slug: "z-historie",
      language: "cs",
      parent: "about",
    })?.locations,
    [{ title: "Z historie", href: "/o-zamku/z-historie/" }],
  );
  assert.deepEqual(
    locations.page?.resolve({
      title: "Weddings",
      slug: "weddings",
      language: "en",
      parent: "events",
    })?.locations,
    [{ title: "Weddings", href: "/en/events/weddings/" }],
  );
  assert.equal(
    locations.page?.resolve({ title: "Bez adresy", language: "cs" }),
    undefined,
  );
});

test("news, tours and albums point at the pages that show them", () => {
  assert.deepEqual(
    locations.post?.resolve({
      title: "Jarmark",
      slug: "jarmark",
      language: "cs",
    })?.locations,
    [
      { title: "Jarmark", href: "/aktuality/jarmark/" },
      { title: "Aktuality a akce", href: "/aktuality/" },
    ],
  );
  assert.deepEqual(
    locations.post?.resolve({
      title: "Fair",
      slug: "fair",
      language: "en",
    })?.locations,
    [
      { title: "Fair", href: "/en/news/fair/" },
      { title: "News and events", href: "/en/news/" },
    ],
  );

  const shown = locations.tour?.resolve({
    titleCs: "Hausperský okruh",
    titleEn: "Hausperg tour",
    slugCs: "hauspersky-okruh",
    slugEn: "hausperg-tour",
    showOnHome: true,
  })?.locations;
  assert.deepEqual(
    shown?.map((item) => item.href),
    [
      "/navstivte-nas/prohlidky/hauspersky-okruh/",
      "/en/visit/tours/hausperg-tour/",
      "/navstivte-nas/prohlidky/",
      "/en/visit/tours/",
      "/",
      "/en/",
    ],
  );
  assert.equal(
    locations.tour
      ?.resolve({ slugCs: "zahrada", showOnHome: false })
      ?.locations?.some((item) => item.href === "/"),
    false,
  );

  const castle = locations.gallery?.resolve({
    titleCs: "Zámecké okruhy",
    slugCs: "zamecke-okruhy",
    slugEn: "castle-tours",
    category: "castle",
  })?.locations;
  assert.ok(castle?.some((item) => item.href === "/fotogalerie/"));
  assert.equal(
    castle?.some((item) => item.href === "/fotogalerie/z-akci/"),
    false,
  );

  const event = locations.gallery?.resolve({
    titleCs: "Vánoční jarmark",
    slugCs: "vanocni-jarmark",
    category: "events",
  })?.locations;
  assert.deepEqual(
    event?.map((item) => item.href),
    [
      "/fotogalerie/vanocni-jarmark/",
      "/en/photo-gallery/vanocni-jarmark/",
      "/fotogalerie/z-akci/",
      "/en/photo-gallery/events/",
    ],
  );
});

test("shared documents open the pages that actually render them", () => {
  assert.deepEqual(
    locations.person
      ?.resolve({ name: "Jana" })
      ?.locations?.map((item) => item.href),
    ["/kontakt/", "/en/contact/"],
  );
  assert.deepEqual(
    locations.siteSettings?.resolve(null)?.locations?.map((item) => item.href),
    [
      "/kontakt/",
      "/en/contact/",
      "/statutarni-a-povinne-informace/",
      "/en/statutory-information/",
      "/",
      "/en/",
    ],
  );
  assert.equal(
    locations.partner
      ?.resolve({ footer: false })
      ?.locations?.some((item) => item.href === "/"),
    false,
  );
  assert.equal(
    locations.partner
      ?.resolve({ footer: true })
      ?.locations?.some((item) => item.href === "/en/"),
    true,
  );
  assert.equal(
    locations.ticketList
      ?.resolve({ bar: true })
      ?.locations?.some((item) => item.href === "/"),
    true,
  );
  assert.deepEqual(
    locations.mediaMention
      ?.resolve({ title: "Článek" })
      ?.locations?.map((item) => item.href),
    ["/o-zamku/zamek-v-mediich/", "/en/about/in-the-media/"],
  );
  assert.deepEqual(
    locations.fileDocument
      ?.resolve({ title: "Rozpočet" })
      ?.locations?.map((item) => item.href),
    ["/statutarni-a-povinne-informace/", "/en/statutory-information/"],
  );
});

test("the preview frame's address opens the document that owns it", () => {
  assert.deepEqual(
    mainDocuments.map((item) => item.route),
    [
      ["/", "/en"],
      "/aktuality/:slug",
      "/en/news/:slug",
      "/navstivte-nas/prohlidky/:slug",
      "/en/visit/tours/:slug",
      "/fotogalerie/:slug",
      "/en/photo-gallery/:slug",
      "/:slug",
      "/en/:slug",
      "/navstivte-nas/:slug",
      "/en/visit/:slug",
      "/akce-a-moznosti/:slug",
      "/en/events/:slug",
      "/o-zamku/:slug",
      "/en/about/:slug",
      "/statutarni-a-povinne-informace/:slug",
      "/en/statutory-information/:slug",
    ],
  );

  const visit = byRoute("/navstivte-nas/:slug");
  assert.equal(
    "resolve" in visit && visit.resolve?.(context("prohlidky")),
    undefined,
  );
  assert.deepEqual(visit.resolve?.(context("navstevni-rad")), {
    filter: `_type == "page" && language == $lang && slug.current == $slug && coalesce(parent, "none") == $parent`,
    params: { lang: "cs", slug: "navstevni-rad", parent: "visit" },
  });

  const albums = byRoute("/fotogalerie/:slug");
  assert.equal(albums.resolve?.(context("z-akci")), undefined);
  assert.equal(
    albums.resolve?.(context("zamecke-okruhy"))?.filter,
    `_type == "gallery" && slug.cs.current == $slug`,
  );

  const englishAlbums = byRoute("/en/photo-gallery/:slug");
  assert.equal(englishAlbums.resolve?.(context("events")), undefined);
});
