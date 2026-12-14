import { defineArrayMember, defineField, defineType } from "sanity";
import { byOrder, localized, orderField } from "./helpers.ts";

/** Set and kept by the document-internationalization plugin. */
const languageField = defineField({
  name: "language",
  title: "Jazyk",
  type: "string",
  readOnly: true,
  hidden: true,
});

const slugField = defineField({
  name: "slug",
  title: "Adresa",
  type: "slug",
  options: { source: "title", maxLength: 96 },
  validation: (rule) => rule.required(),
});

/* Sections of the page builder. General text pages only; key pages live in code. */

const sectionRichText = defineType({
  name: "sectionRichText",
  title: "Text",
  type: "object",
  fields: [defineField({ name: "body", title: "Text", type: "blockContent" })],
  preview: { prepare: () => ({ title: "Text" }) },
});

const sectionMedia = defineType({
  name: "sectionMedia",
  title: "Obrázky",
  type: "object",
  fields: [
    defineField({
      name: "images",
      title: "Obrázky",
      type: "array",
      of: [defineArrayMember({ type: "imageWithAlt" })],
      validation: (rule) => rule.min(1).max(2),
    }),
  ],
  preview: {
    select: { media: "images.0" },
    prepare: ({ media }) => ({ title: "Obrázky", media }),
  },
});

const referencesSection = (name: string, title: string, to: string) =>
  defineType({
    name,
    title,
    type: "object",
    fields: [
      defineField({ name: "heading", title: "Nadpis", type: "string" }),
      defineField({
        name: "items",
        title,
        type: "array",
        of: [defineArrayMember({ type: "reference", to: [{ type: to }] })],
        validation: (rule) => rule.min(1),
      }),
    ],
    preview: {
      select: { heading: "heading" },
      prepare: ({ heading }) => ({ title: heading || title }),
    },
  });

const sectionGallery = defineType({
  name: "sectionGallery",
  title: "Album",
  type: "object",
  fields: [
    defineField({ name: "heading", title: "Nadpis", type: "string" }),
    defineField({
      name: "gallery",
      title: "Album",
      type: "reference",
      to: [{ type: "gallery" }],
      validation: (rule) => rule.required(),
    }),
  ],
  preview: {
    select: { heading: "heading" },
    prepare: ({ heading }) => ({ title: heading || "Album" }),
  },
});

const sectionCta = defineType({
  name: "sectionCta",
  title: "Výzva",
  type: "object",
  fields: [
    defineField({
      name: "heading",
      title: "Nadpis",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({ name: "image", title: "Fotka", type: "imageWithAlt" }),
    defineField({ name: "link", title: "Odkaz", type: "link" }),
  ],
  preview: { select: { title: "heading" } },
});

const sections = [
  sectionRichText,
  sectionMedia,
  referencesSection("sectionPricing", "Ceníky", "ticketList"),
  sectionGallery,
  referencesSection("sectionDocuments", "Dokumenty ke stažení", "fileDocument"),
  referencesSection("sectionContact", "Kontaktní osoby", "person"),
  sectionCta,
];

export const page = defineType({
  name: "page",
  title: "Stránka",
  type: "document",
  fields: [
    languageField,
    defineField({
      name: "title",
      title: "Titulek (h1)",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    slugField,
    defineField({
      name: "parent",
      title: "Nadřazená část webu",
      type: "string",
      description: "Určuje začátek adresy.",
      options: {
        list: [
          { title: "Bez nadřazené", value: "none" },
          { title: "Pro návštěvníky", value: "visit" },
          { title: "Akce a pronájmy", value: "events" },
          { title: "O zámku", value: "about" },
          { title: "Povinné a statutární informace", value: "statutory" },
        ],
      },
      initialValue: "none",
    }),
    defineField({ name: "perex", title: "Perex", type: "text", rows: 3 }),
    defineField({
      name: "image",
      title: "Hlavní obrázek",
      type: "imageWithAlt",
    }),
    defineField({
      name: "sections",
      title: "Sekce",
      type: "array",
      of: sections.map((section) => defineArrayMember({ type: section.name })),
      /* A text section is a long document; the default dialog is 640px wide. */
      options: { modal: { type: "dialog", width: "auto" } },
    }),
    defineField({ name: "seo", title: "SEO", type: "seo" }),
  ],
  preview: { select: { title: "title", subtitle: "language", media: "image" } },
});

export const post = defineType({
  name: "post",
  title: "Aktualita / akce",
  type: "document",
  groups: [
    { name: "content", title: "Obsah", default: true },
    { name: "event", title: "Akce" },
    { name: "seo", title: "SEO" },
  ],
  fields: [
    languageField,
    defineField({
      name: "kind",
      title: "Druh",
      type: "string",
      group: "content",
      options: {
        list: [
          { title: "Aktualita", value: "news" },
          { title: "Akce", value: "event" },
        ],
        layout: "radio",
      },
      initialValue: "news",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "title",
      title: "Titulek",
      type: "string",
      group: "content",
      validation: (rule) => rule.required(),
    }),
    { ...slugField, group: "content" },
    defineField({
      name: "publishedAt",
      title: "Datum zveřejnění",
      type: "datetime",
      group: "content",
      initialValue: () => new Date().toISOString(),
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "image",
      title: "Obrázek / plakát",
      type: "imageWithAlt",
      group: "content",
    }),
    defineField({
      name: "perex",
      title: "Perex",
      type: "text",
      rows: 3,
      group: "content",
      validation: (rule) => rule.required().max(300),
    }),
    defineField({
      name: "body",
      title: "Text",
      type: "blockContent",
      group: "content",
    }),
    defineField({
      name: "featured",
      title: "Zvýraznit nahoře",
      type: "boolean",
      description:
        "Velký blok „Důležitá událost“ nad výpisem. V každém jazyce může být zvýrazněný jen jeden příspěvek. Proběhlá akce se na webu nezobrazí.",
      group: "content",
      initialValue: false,
      validation: (rule) =>
        rule.custom(async (value, context) => {
          if (value !== true) return true;
          const language = context.document?.language;
          const rawId = context.document?._id;
          if (typeof language !== "string" || typeof rawId !== "string")
            return true;
          const id = rawId.replace(/^drafts\./, "");
          try {
            const other = await context
              .getClient({ apiVersion: "2026-11-01" })
              .fetch<{ title?: string } | null>(
                `*[_type == "post" && language == $language && featured == true && !(_id in path("drafts.**")) && _id != $id][0]{title}`,
                { language, id },
              );
            if (!other) return true;
            const title = other.title?.trim() || "bez názvu";
            return `Zvýrazněná už je „${title}“. Nejdřív u ní zvýraznění vypněte.`;
          } catch {
            return "Zvýraznění se nepodařilo ověřit. Zkuste publikaci znovu.";
          }
        }),
    }),
    defineField({
      name: "eventStart",
      title: "Začátek akce",
      type: "datetime",
      description: "Datum a čas začátku. Čas se na webu zobrazí u akce.",
      group: "event",
      hidden: ({ document }) => document?.kind !== "event",
      validation: (rule) =>
        rule.custom((value, { document }) =>
          document?.kind === "event" && !value ? "Akce potřebuje datum" : true,
        ),
    }),
    defineField({
      name: "eventEnd",
      title: "Konec akce",
      type: "datetime",
      description:
        "Datum a čas konce. Po tomto čase se akce na webu sama přesune do archivu (časové pásmo Evropa/Praha). Prázdné pole znamená, že akce končí o půlnoci dne začátku.",
      group: "event",
      hidden: ({ document }) => document?.kind !== "event",
      validation: (rule) => rule.min(rule.valueOfField("eventStart")),
    }),
    defineField({
      name: "eventTimeNote",
      title: "Čas slovy",
      type: "string",
      group: "event",
      description: "Např. „od 18 hodin“.",
      hidden: ({ document }) => document?.kind !== "event",
    }),
    defineField({
      name: "eventPlace",
      title: "Místo slovy",
      type: "string",
      group: "event",
      hidden: ({ document }) => document?.kind !== "event",
    }),
    defineField({
      name: "eventPrice",
      title: "Vstupné slovy",
      type: "string",
      group: "event",
      hidden: ({ document }) => document?.kind !== "event",
    }),
    defineField({
      name: "eventTicketUrl",
      title: "Odkaz na vstupenky",
      type: "url",
      group: "event",
      hidden: ({ document }) => document?.kind !== "event",
    }),
    defineField({
      name: "eventStatus",
      title: "Stav",
      type: "string",
      group: "event",
      options: {
        list: [
          { title: "Koná se", value: "scheduled" },
          { title: "Zrušeno", value: "cancelled" },
          { title: "Přesunuto", value: "postponed" },
        ],
        layout: "radio",
      },
      initialValue: "scheduled",
      hidden: ({ document }) => document?.kind !== "event",
    }),
    defineField({ name: "seo", title: "SEO", type: "seo", group: "seo" }),
  ],
  orderings: [
    {
      title: "Nejnovější",
      name: "newest",
      by: [{ field: "publishedAt", direction: "desc" }],
    },
    {
      title: "Podle data akce",
      name: "event",
      by: [{ field: "eventStart", direction: "asc" }],
    },
  ],
  preview: {
    select: {
      title: "title",
      kind: "kind",
      language: "language",
      media: "image",
    },
    prepare: ({ title, kind, language, media }) => ({
      title,
      subtitle: `${kind === "event" ? "Akce" : "Aktualita"} · ${language ?? "cs"}`,
      media,
    }),
  },
});

export const fileDocument = defineType({
  name: "fileDocument",
  title: "Dokument ke stažení",
  type: "document",
  fields: [
    localized("title", "Název", "localizedString", { required: "cs" }),
    defineField({
      name: "category",
      title: "Kategorie",
      type: "string",
      options: {
        list: [
          { title: "Závěrečná zpráva", value: "report" },
          { title: "Rozpočet", value: "budget" },
          { title: "Střednědobý výhled", value: "outlook" },
          { title: "Objednávka a ceník", value: "order" },
          { title: "Ostatní", value: "other" },
        ],
      },
      validation: (rule) => rule.required(),
    }),
    defineField({ name: "year", title: "Rok", type: "number" }),
    defineField({
      name: "file",
      title: "Soubor",
      type: "file",
      validation: (rule) => rule.required(),
    }),
    defineField({ name: "fileEn", title: "Soubor anglicky", type: "file" }),
    defineField({ name: "validUntil", title: "Platí do", type: "date" }),
  ],
  orderings: [
    { title: "Rok", name: "year", by: [{ field: "year", direction: "desc" }] },
  ],
  preview: { select: { title: "title.cs", subtitle: "year" } },
});

export const person = defineType({
  name: "person",
  title: "Kontaktní osoba",
  type: "document",
  orderings: byOrder,
  fields: [
    defineField({
      name: "name",
      title: "Jméno",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    localized("role", "Funkce", "localizedString"),
    defineField({ name: "phone", title: "Telefon", type: "string" }),
    defineField({
      name: "email",
      title: "E-mail",
      type: "string",
      validation: (rule) => rule.email(),
    }),
    defineField({ name: "photo", title: "Foto", type: "imageWithAlt" }),
    orderField,
  ],
  preview: { select: { title: "name", subtitle: "role.cs", media: "photo" } },
});

export const partner = defineType({
  name: "partner",
  title: "Partner zámku",
  type: "document",
  orderings: byOrder,
  fields: [
    defineField({
      name: "name",
      title: "Název",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    localized("description", "Popis", "localizedText", { required: false }),
    defineField({ name: "url", title: "Web", type: "url" }),
    defineField({
      name: "logo",
      title: "Logo",
      type: "image",
      description: "Odkaz s logem dostane jako přístupný název jméno partnera.",
    }),
    defineField({
      name: "showInFooter",
      title: "Zobrazit v patičce",
      type: "boolean",
      initialValue: false,
    }),
    orderField,
  ],
  preview: { select: { title: "name", media: "logo" } },
});

export const mediaMention = defineType({
  name: "mediaMention",
  title: "Zámek v médiích",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Název",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({ name: "outlet", title: "Médium", type: "string" }),
    defineField({ name: "date", title: "Datum", type: "date" }),
    defineField({
      name: "url",
      title: "Odkaz",
      type: "url",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "kind",
      title: "Typ",
      type: "string",
      options: {
        list: [
          { title: "Video", value: "video" },
          { title: "Článek", value: "article" },
          { title: "Podcast", value: "podcast" },
          { title: "TV", value: "tv" },
        ],
      },
    }),
  ],
  orderings: [
    {
      title: "Nejnovější",
      name: "newest",
      by: [{ field: "date", direction: "desc" }],
    },
  ],
  preview: { select: { title: "title", subtitle: "outlet" } },
});

export const contentTypes = [
  ...sections,
  page,
  post,
  fileDocument,
  person,
  partner,
  mediaMention,
];
