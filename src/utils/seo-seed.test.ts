import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ui, type Dictionary } from "../i18n/ui.ts";

/**
 * The seed is the copy the site shows today. If a fallback sentence changes,
 * the file has to change with it, or an empty Studio field and a seeded
 * field would disagree.
 */
const seed = JSON.parse(
  readFileSync(new URL("../../scripts/seed-seo.json", import.meta.url), "utf8"),
) as {
  patches: {
    id: string;
    setIfMissing: Record<string, string>;
    routeSeo?: {
      route: string;
      seo: {
        metaTitle: { cs: string; en: string };
        metaDescription: { cs: string; en: string };
      };
    }[];
  }[];
};

const text = (lang: "cs" | "en", key: keyof Dictionary) => ui(lang)[key];

test("the SEO seed is the copy the site already shows", () => {
  const settings = seed.patches.find((patch) => patch.id === "siteSettings");
  const home = seed.patches.find((patch) => patch.id === "homePage");
  assert.ok(settings && home);

  assert.equal(settings.setIfMissing["siteName.cs"], text("cs", "siteName"));
  assert.equal(settings.setIfMissing["siteName.en"], text("en", "siteName"));
  assert.equal(
    settings.setIfMissing["ogImageAlt.cs"],
    text("cs", "ogImageAlt"),
  );
  assert.equal(
    settings.setIfMissing["ogImageAlt.en"],
    text("en", "ogImageAlt"),
  );
  assert.equal(
    settings.setIfMissing["seo.metaTitle.cs"],
    text("cs", "homeTitle"),
  );
  assert.equal(
    settings.setIfMissing["seo.metaTitle.en"],
    text("en", "homeTitle"),
  );
  assert.equal(
    settings.setIfMissing["seo.metaDescription.cs"],
    text("cs", "metaHome"),
  );
  assert.equal(
    settings.setIfMissing["seo.metaDescription.en"],
    text("en", "metaHome"),
  );
  assert.equal(home.setIfMissing["seo.metaTitle.cs"], text("cs", "homeTitle"));
  assert.equal(home.setIfMissing["seo.metaTitle.en"], text("en", "homeTitle"));
  assert.equal(
    home.setIfMissing["seo.metaDescription.cs"],
    text("cs", "metaHome"),
  );
  assert.equal(
    home.setIfMissing["seo.metaDescription.en"],
    text("en", "metaHome"),
  );

  const routes = Object.fromEntries(
    (settings.routeSeo ?? []).map((entry) => [entry.route, entry.seo]),
  );
  const expectRoute = (
    id: string,
    title: keyof Dictionary,
    description: keyof Dictionary,
    titleText?: (lang: "cs" | "en") => string,
  ) => {
    const entry = routes[id];
    assert.ok(entry, id);
    for (const lang of ["cs", "en"] as const) {
      assert.equal(
        entry.metaTitle[lang],
        titleText ? titleText(lang) : text(lang, title),
      );
      assert.equal(entry.metaDescription[lang], text(lang, description));
    }
  };

  expectRoute("tours", "toursPageTitle", "metaTours");
  expectRoute("admission", "admissionTitle", "metaAdmission");
  expectRoute("directions", "directionsTitle", "metaDirections");
  expectRoute("news", "newsPage", "metaNews");
  expectRoute("gallery", "galleryTitle", "metaGallery");
  expectRoute("galleryEvents", "galleryEvents", "metaGalleryEvents", (lang) => {
    const dictionary = ui(lang);
    return `${dictionary.galleryEvents} – ${dictionary.galleryTitle}`;
  });
  expectRoute("media", "mediaTitle", "metaMedia");
  expectRoute("partners", "partnersTitle", "metaPartners");
  expectRoute("contact", "contactTitle", "metaContact");
  expectRoute("statutory", "statutoryTitle", "metaStatutory");
  expectRoute("siteMap", "siteMapTitle", "metaSiteMap");
  assert.equal(Object.keys(routes).length, 11);
});
