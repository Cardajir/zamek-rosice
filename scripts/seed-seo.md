# Výchozí SEO do Sanity

`scripts/seed-seo.json` jsou texty, které web dnes vypisuje do `<title>`, popisu a názvu webu, dokud je pole ve Studiu prázdné. Soubor nic sám nezapíše.

```bash
npm run seo:seed -- --dry   # jen vypíše, co by doplnil
npm run seo:seed             # zapíše chybějící pole
```

Skript (`sanity exec scripts/apply-seo.ts`) používá **setIfMissing**:

- hodnota, která v dokumentu už je, se nepřepíše
- `routeSeo` se doplní jen o stránky, které v seznamu ještě nejsou; existující položky se nemění
- když existuje koncept `drafts.<id>`, totéž se zapíše i do něj

Doplní se:

| Dokument       | Pole                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------ |
| `siteSettings` | `siteName` (cs, en), `ogImageAlt` (cs, en), `seo.metaTitle`, `seo.metaDescription`, `routeSeo[]` pro pevné stránky |
| `homePage`     | `seo.metaTitle`, `seo.metaDescription`                                                                             |

`routeSeo` má záznamy `tours`, `admission`, `directions`, `news`, `gallery`, `galleryEvents`, `media`, `partners`, `contact`, `statutory`, `siteMap`. V popisech zůstávají značky `{list}`, `{address}`, `{phone}`, `{organisation}` — web je doplní z obsahu stránky.

SEO prohlídek, alb, aktualit a textových stránek se neseeduje. Prázdné pole dál bere název, perex a fotografii dokumentu. Obrázky pro sdílení zůstávají soubory v `public/og/` a `public/og-image.jpg`, dokud se ve Studiu nenahraje „Obrázek pro sdílení“.
