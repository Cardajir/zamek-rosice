/**
 * Writes `scripts/seed-seo.json` into the dataset. A value that is already
 * there is left as it is, including on `drafts.<id>` when that draft exists.
 * Routes already listed in `routeSeo` are not changed; missing ones are added.
 *
 *   npm run seo:seed
 *   npm run seo:seed -- --dry
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getCliClient } from "sanity/cli";

interface RouteEntry {
  _key: string;
  _type: string;
  route: string;
  seo: Record<string, unknown>;
}

interface Patch {
  id: string;
  setIfMissing?: Record<string, unknown>;
  routeSeo?: RouteEntry[];
}

const dry = process.argv.includes("--dry");
const file = join(dirname(fileURLToPath(import.meta.url)), "seed-seo.json");
const { patches } = JSON.parse(readFileSync(file, "utf8")) as {
  patches: Patch[];
};

const client = getCliClient({ apiVersion: "2026-11-01" });

const say = (text: string) => console.log(dry ? `would ${text}` : text);

async function apply(id: string, patch: Patch) {
  const current = await client.getDocument(id);
  if (!current) {
    console.log(`skip ${id}: no such document`);
    return;
  }

  const missing = patch.setIfMissing ?? {};
  const paths = Object.keys(missing);
  if (paths.length > 0) {
    say(`set if missing on ${id}: ${paths.join(", ")}`);
    if (!dry) await client.patch(id).setIfMissing(missing).commit();
  }

  if (!patch.routeSeo?.length) return;
  const existing = (current.routeSeo ?? []) as { route?: string }[];
  const have = new Set(existing.map((item) => item.route).filter(Boolean));
  const adding = patch.routeSeo.filter((item) => !have.has(item.route));
  if (adding.length === 0) {
    console.log(`routeSeo on ${id}: already complete`);
    return;
  }
  say(`add routeSeo on ${id}: ${adding.map((item) => item.route).join(", ")}`);
  if (dry) return;
  /* An empty list is already "present", so setIfMissing alone would not fill it. */
  await client
    .patch(id)
    .setIfMissing({ routeSeo: [] })
    .append("routeSeo", adding)
    .commit({ autoGenerateArrayKeys: true });
}

for (const patch of patches) {
  await apply(patch.id, patch);
  const draftId = `drafts.${patch.id}`;
  if (await client.getDocument(draftId)) {
    console.log(`draft ${draftId}`);
    await apply(draftId, patch);
  } else {
    console.log(`no draft for ${patch.id}`);
  }
}
