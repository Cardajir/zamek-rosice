import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("..", import.meta.url));

/** A template or string that is GROQ, rather than a URL or a sentence. */
const GROQ =
  /\*\[|->|\b_type\b|\bcoalesce\s*\(|\bslug\.|\breferences\s*\(|\border\s*\(|\bdefined\s*\(|\bcount\s*\(|\bselect\s*\(|\basset\b/;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    if (!entry.name.endsWith(".ts") || entry.name.endsWith(".test.ts")) {
      return [];
    }
    return [path];
  });
}

/** Quoted text, with escapes kept as the characters they stand for. */
function skipQuoted(
  source: string,
  start: number,
): { text: string; end: number } {
  const quote = source[start];
  let text = "";
  let i = start + 1;
  while (i < source.length) {
    if (source[i] === "\\") {
      text += source[i + 1] ?? "";
      i += 2;
      continue;
    }
    if (source[i] === quote) return { text, end: i + 1 };
    text += source[i];
    i++;
  }
  return { text, end: i };
}

/**
 * Static text of one template literal. `${...}` is left out: a comment there
 * is JavaScript, and the GROQ is the text around it.
 */
function readTemplate(
  source: string,
  start: number,
): { text: string; end: number } {
  let text = "";
  let i = start + 1;
  while (i < source.length) {
    if (source[i] === "\\") {
      text += source[i + 1] ?? "";
      i += 2;
      continue;
    }
    if (source[i] === "`") return { text, end: i + 1 };
    if (source[i] === "$" && source[i + 1] === "{") {
      i = skipBraces(source, i + 1);
      continue;
    }
    text += source[i];
    i++;
  }
  return { text, end: i };
}

/** From the `{` of an interpolation to just after its `}`. */
function skipBraces(source: string, open: number): number {
  let depth = 1;
  let i = open + 1;
  while (i < source.length && depth > 0) {
    const next = source[i + 1];
    if (source[i] === "/" && next === "/") {
      const nl = source.indexOf("\n", i + 2);
      i = nl === -1 ? source.length : nl + 1;
      continue;
    }
    if (source[i] === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 2;
      continue;
    }
    if (source[i] === '"' || source[i] === "'") {
      i = skipQuoted(source, i).end;
      continue;
    }
    if (source[i] === "`") {
      i = readTemplate(source, i).end;
      continue;
    }
    if (source[i] === "{") depth++;
    else if (source[i] === "}") depth--;
    i++;
  }
  return i;
}

/** Every string a GROQ query could be built from. Comments are not strings. */
function literals(source: string): string[] {
  const found: string[] = [];
  let i = 0;
  while (i < source.length) {
    const next = source[i + 1];
    if (source[i] === "/" && next === "/") {
      const nl = source.indexOf("\n", i + 2);
      i = nl === -1 ? source.length : nl + 1;
      continue;
    }
    if (source[i] === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 2;
      continue;
    }
    if (source[i] === '"' || source[i] === "'") {
      const quoted = skipQuoted(source, i);
      found.push(quoted.text);
      i = quoted.end;
      continue;
    }
    if (source[i] === "`") {
      const template = readTemplate(source, i);
      found.push(template.text);
      i = template.end;
      continue;
    }
    i++;
  }
  return found;
}

/** A translation lookup that still treats `_key` as the language id. */
const LEGACY_TRANSLATION = /translations\s*\[\s*_key\s*==|"lang"\s*:\s*_key\b/;

test("translation lookups match language, and the legacy key", () => {
  const hits: string[] = [];
  for (const file of files(src)) {
    for (const literal of literals(readFileSync(file, "utf8"))) {
      if (GROQ.test(literal) && LEGACY_TRANSLATION.test(literal)) {
        hits.push(relative(src, file));
        break;
      }
    }
  }
  assert.deepEqual(hits, []);

  const queries = literals(
    readFileSync(new URL("./queries.ts", import.meta.url), "utf8"),
  )
    .filter((literal) => GROQ.test(literal))
    .join("\n");
  assert.match(
    queries,
    /translations\[language == \$lang \|\| _key == \$lang\]/,
  );
  assert.equal(queries.match(/"lang": coalesce\(language, _key\)/g)?.length, 4);
});

test("exported GROQ query strings contain no block comment", () => {
  const hits: string[] = [];
  for (const file of files(src)) {
    for (const literal of literals(readFileSync(file, "utf8"))) {
      if (GROQ.test(literal) && literal.includes("/*")) {
        hits.push(relative(src, file));
        break;
      }
    }
  }
  assert.deepEqual(hits, []);
});
