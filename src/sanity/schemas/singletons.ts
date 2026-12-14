import { defineArrayMember, defineField, defineType } from "sanity";
import { localized } from "./helpers.ts";

/** Documents there is exactly one of. Their id is their type name. */
export const SINGLETONS = [
  "siteSettings",
  "navigation",
  "homePage",
  "visitInfo",
] as const;

const ROUTE_SEO_PAGES = [
  { title: "Prohlídkové okruhy", value: "tours" },
  { title: "Vstupné a provozní doba", value: "admission" },
  { title: "Kde nás najdete", value: "directions" },
  { title: "Aktuality a akce", value: "news" },
  { title: "Fotogalerie", value: "gallery" },
  { title: "Fotogalerie – Z akcí na zámku", value: "galleryEvents" },
  { title: "Zámek v médiích", value: "media" },
  { title: "Partneři zámku", value: "partners" },
  { title: "Kontakty", value: "contact" },
  { title: "Povinné a statutární informace", value: "statutory" },
  { title: "Mapa stránek", value: "siteMap" },
] as const;

const routeTitle = Object.fromEntries(
  ROUTE_SEO_PAGES.map(({ value, title }) => [value, title]),
);

/** SEO of one page that lives in code. The home page has its own document. */
const routeSeoEntry = defineArrayMember({
  name: "routeSeoEntry",
  title: "Stránka",
  type: "object",
  fields: [
    defineField({
      name: "route",
      title: "Stránka",
      type: "string",
      options: { list: [...ROUTE_SEO_PAGES] },
      validation: (rule) => rule.required(),
    }),
    defineField({ name: "seo", title: "SEO", type: "seo" }),
  ],
  preview: {
    select: { route: "route", title: "seo.metaTitle.cs" },
    prepare: ({ route, title }) => ({
      title: (route && routeTitle[route]) || route || "Stránka",
      subtitle: title,
    }),
  },
});

export const siteSettings = defineType({
  name: "siteSettings",
  title: "Nastavení webu",
  type: "document",
  groups: [
    { name: "contact", title: "Kontakt", default: true },
    { name: "legal", title: "Statutární údaje" },
    { name: "social", title: "Sítě a hodnocení" },
    { name: "seo", title: "SEO" },
  ],
  fields: [
    localized("organisation", "Název organizace", "localizedString", {
      group: "contact",
    }),
    defineField({
      name: "street",
      title: "Ulice",
      type: "string",
      group: "contact",
    }),
    defineField({
      name: "postalCode",
      title: "PSČ",
      type: "string",
      group: "contact",
    }),
    defineField({
      name: "locality",
      title: "Obec",
      type: "string",
      group: "contact",
    }),
    defineField({
      name: "location",
      title: "GPS",
      type: "geopoint",
      group: "contact",
    }),
    defineField({
      name: "phone",
      title: "Telefon",
      type: "string",
      group: "contact",
    }),
    defineField({
      name: "mobile",
      title: "Mobil",
      type: "string",
      group: "contact",
    }),
    defineField({
      name: "email",
      title: "E-mail",
      type: "string",
      group: "contact",
    }),
    defineField({
      name: "formRecipient",
      title: "E-mail pro kontaktní formulář",
      type: "string",
      description: "Kam chodí zprávy z formuláře. Na webu se nezobrazuje.",
      group: "contact",
      validation: (rule) => rule.email(),
    }),
    localized("founder", "Zřizovatel", "localizedString", {
      required: false,
      group: "legal",
    }),
    defineField({
      name: "companyId",
      title: "IČ",
      type: "string",
      group: "legal",
    }),
    defineField({
      name: "bankAccount",
      title: "Bankovní spojení",
      type: "string",
      group: "legal",
    }),
    defineField({
      name: "socials",
      title: "Sociální sítě",
      type: "array",
      group: "social",
      of: [
        defineArrayMember({
          name: "social",
          type: "object",
          fields: [
            defineField({
              name: "network",
              title: "Síť",
              type: "string",
              options: {
                list: [
                  { title: "Facebook", value: "facebook" },
                  { title: "Instagram", value: "instagram" },
                  { title: "YouTube", value: "youtube" },
                ],
              },
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: "url",
              title: "Odkaz",
              type: "url",
              validation: (rule) => rule.required(),
            }),
          ],
          preview: { select: { title: "network", subtitle: "url" } },
        }),
      ],
    }),
    defineField({
      name: "rating",
      title: "Hodnocení",
      type: "object",
      group: "social",
      fields: [
        defineField({
          name: "value",
          title: "Hodnota",
          type: "number",
          validation: (rule) => rule.min(0).max(5).precision(1),
        }),
        defineField({
          name: "source",
          title: "Zdroj",
          type: "string",
          description: "Např. Mapy.com.",
        }),
        defineField({ name: "url", title: "Odkaz na hodnocení", type: "url" }),
        localized("label", "Popisek", "localizedString", { required: false }),
      ],
    }),
    localized("siteName", "Název webu", "localizedString", {
      required: false,
      group: "seo",
      description:
        "Připojuje se za titulek stránky („Kontakty | Zámek Rosice“) a je název při sdílení. Když zůstane prázdný, použije se Zámek Rosice / Rosice Castle.",
    }),
    localized("ogImageAlt", "Popis výchozího obrázku", "localizedString", {
      required: false,
      group: "seo",
      description:
        "Popis obrázku, který se ukáže při sdílení odkazu, když stránka nemá vlastní. Čte ho čtečka obrazovky.",
    }),
    defineField({
      name: "seo",
      title: "Výchozí SEO",
      type: "seo",
      group: "seo",
      description:
        "Platí, když stránka nemá vlastní titulek nebo popis. Titulek je celá věta a název webu se za něj nepřipojuje: dnes je to titulek úvodní stránky. Volba „Skrýt před vyhledávači“ se u výchozího SEO nepoužije.",
    }),
    defineField({
      name: "routeSeo",
      title: "SEO pevných stránek",
      type: "array",
      group: "seo",
      description:
        "Stránky, které jsou v kódu. Úvodní stránka má SEO u dokumentu Úvodní stránka. Prohlídka, album, aktualita a textová stránka mají vlastní SEO na svém dokumentu. V popisu lze nechat {list}, {address}, {phone}, {organisation} nebo {album}: web je doplní. Prázdné pole nechá výchozí text.",
      of: [routeSeoEntry],
      validation: (rule) =>
        rule.custom((value) => {
          const routes = ((value ?? []) as { route?: string }[])
            .map((item) => item?.route)
            .filter((item): item is string => Boolean(item));
          const duplicate = routes.find(
            (item, index) => routes.indexOf(item) !== index,
          );
          return duplicate
            ? "Každá stránka může být v seznamu jen jednou."
            : true;
        }),
    }),
  ],
  preview: { prepare: () => ({ title: "Nastavení webu" }) },
});

const navItem = defineArrayMember({ type: "link", title: "Položka" });

export const navigation = defineType({
  name: "navigation",
  title: "Navigace",
  type: "document",
  fields: [
    defineField({
      name: "groups",
      title: "Hlavní menu",
      type: "array",
      description: "Tři rozbalovací skupiny vlevo od loga.",
      validation: (rule) => rule.max(3),
      of: [
        defineArrayMember({
          name: "group",
          title: "Skupina",
          type: "object",
          fields: [
            localized("label", "Název skupiny", "localizedString"),
            defineField({
              name: "items",
              title: "Položky",
              type: "array",
              of: [navItem],
            }),
          ],
          preview: { select: { title: "label.cs" } },
        }),
      ],
    }),
    defineField({
      name: "mainLinks",
      title: "Odkazy v hlavním menu",
      description:
        "Samostatné odkazy vlevo od loga, hned za rozbalovacími skupinami (například Aktuality).",
      type: "array",
      validation: (rule) => rule.max(2),
      of: [navItem],
    }),
    defineField({
      name: "topLinks",
      title: "Odkazy vpravo v liště",
      type: "array",
      of: [navItem],
    }),
    defineField({
      name: "footerColumns",
      title: "Sloupce patičky",
      type: "array",
      validation: (rule) => rule.max(3),
      of: [
        defineArrayMember({
          name: "column",
          title: "Sloupec",
          type: "object",
          fields: [
            defineField({
              name: "items",
              title: "Odkazy",
              type: "array",
              of: [navItem],
            }),
          ],
          preview: {
            select: { first: "items.0.label.cs" },
            prepare: ({ first }) => ({
              title: first ? `${first} …` : "Sloupec",
            }),
          },
        }),
      ],
    }),
  ],
  preview: { prepare: () => ({ title: "Navigace" }) },
});

export const homePage = defineType({
  name: "homePage",
  title: "Úvodní stránka",
  type: "document",
  fields: [
    localized("heading", "Hlavní nadpis (h1)", "localizedText"),
    defineField({
      name: "headingLink",
      title: "Odkaz pod nadpisem",
      type: "link",
    }),
    defineField({
      name: "heroImage",
      title: "Fotka v záhlaví",
      type: "imageWithAlt",
    }),
    defineField({
      name: "secondImage",
      title: "Druhá fotka",
      type: "imageWithAlt",
      description: "Přes celou šířku nad hodnocením návštěvníků.",
    }),
    localized("heritageNote", "Poznámka pod druhou fotkou", "localizedString", {
      required: false,
      description: "Např. „Národní kulturní památka od roku 2022“.",
    }),
    defineField({
      name: "promos",
      title: "Promo bloky",
      type: "array",
      description: "Svatba, Šenk, školní výlety.",
      of: [
        defineArrayMember({
          name: "promo",
          title: "Blok",
          type: "object",
          fields: [
            localized("eyebrow", "Štítek", "localizedString", {
              required: false,
            }),
            localized("title", "Nadpis", "localizedString"),
            localized("text", "Text", "localizedText"),
            defineField({
              name: "images",
              title: "Fotky",
              type: "array",
              of: [defineArrayMember({ type: "imageWithAlt" })],
              validation: (rule) => rule.max(3),
            }),
            defineField({ name: "link", title: "Odkaz", type: "link" }),
          ],
          preview: { select: { title: "title.cs", media: "images.0" } },
        }),
      ],
    }),
    defineField({
      name: "quote",
      title: "Citace",
      type: "object",
      fields: [
        localized("text", "Text", "localizedText"),
        localized("author", "Autor", "localizedString"),
        defineField({ name: "date", title: "Datum", type: "date" }),
      ],
    }),
    defineField({
      name: "cta",
      title: "Výzva na konci",
      type: "object",
      fields: [
        localized("title", "Nadpis", "localizedString"),
        defineField({ name: "image", title: "Fotka", type: "imageWithAlt" }),
        defineField({ name: "link", title: "Odkaz", type: "link" }),
      ],
    }),
    defineField({
      name: "seo",
      title: "SEO",
      type: "seo",
      description:
        "Titulek úvodní stránky se použije celý, název webu se za něj nepřipojuje. Když zůstane prázdný, platí výchozí SEO z nastavení webu.",
    }),
  ],
  preview: { prepare: () => ({ title: "Úvodní stránka" }) },
});

export const visitInfo = defineType({
  name: "visitInfo",
  title: "Provoz a oznámení",
  type: "document",
  fields: [
    defineField({
      name: "closures",
      title: "Mimořádně zavřeno",
      type: "array",
      description:
        "Den nebo dny, kdy je zámek zavřený mimo běžnou provozní dobu: porucha, soukromá akce. Má přednost před vším ostatním. Web v ty dny ukáže „Dnes mimořádně zavřeno“ a datum příštího otevření.",
      of: [
        defineArrayMember({
          name: "closure",
          title: "Zavření",
          type: "object",
          fields: [
            defineField({
              name: "from",
              title: "Od",
              type: "date",
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: "to",
              title: "Do",
              type: "date",
              description: "Prázdné znamená jeden den.",
              validation: (rule) => rule.min(rule.valueOfField("from")),
            }),
            localized("reason", "Důvod", "localizedString", {
              required: false,
              description:
                "Ukáže se u data na stránce Vstupné a provozní doba. Např. „soukromá akce“.",
            }),
          ],
          preview: {
            select: { from: "from", to: "to", reason: "reason.cs" },
            prepare: ({ from, to, reason }) => ({
              title: to && to !== from ? `${from} – ${to}` : from,
              subtitle: reason,
            }),
          },
        }),
      ],
    }),
    defineField({
      name: "notices",
      title: "Oznámení",
      type: "array",
      description:
        "Krátká provozní zpráva v liště: uzavírka okruhu, změna hodin. Vždy ve všech třech jazycích.",
      of: [
        defineArrayMember({
          name: "notice",
          title: "Oznámení",
          type: "object",
          fields: [
            localized("text", "Text", "localizedString"),
            defineField({
              name: "tone",
              title: "Tón",
              type: "string",
              options: {
                list: [
                  { title: "Informace", value: "info" },
                  { title: "Upozornění", value: "warning" },
                ],
                layout: "radio",
              },
              initialValue: "info",
            }),
            defineField({
              name: "from",
              title: "Zobrazit od",
              type: "date",
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: "to",
              title: "Zobrazit do",
              type: "date",
              validation: (rule) =>
                rule.required().min(rule.valueOfField("from")),
            }),
            defineField({ name: "link", title: "Odkaz", type: "link" }),
          ],
          preview: { select: { title: "text.cs", subtitle: "to" } },
        }),
      ],
    }),
    localized("intro", "Kde nás najdete: úvod", "localizedText", {
      required: false,
    }),
    localized("byCar", "Automobilem", "localizedText", { required: false }),
    localized("byTrain", "Vlakem", "localizedText", { required: false }),
    localized("byBus", "Autobusem", "localizedText", { required: false }),
    localized("parking", "Parkování", "localizedText", { required: false }),
    localized("accessibility", "Bezbariérovost", "localizedText", {
      required: false,
    }),
    defineField({ name: "mapUrl", title: "Odkaz na mapu", type: "url" }),
    defineField({ name: "image", title: "Fotka", type: "imageWithAlt" }),
  ],
  preview: { prepare: () => ({ title: "Provoz a oznámení" }) },
});

export const singletonTypes = [siteSettings, navigation, homePage, visitInfo];
