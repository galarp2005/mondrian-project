/**
 * Assert the works collection contains the measured corpus entries.
 * Astro getCollection is exercised at build via content.config; this guards the glob.
 */
import { readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const worksDir = join(root, "packages/works/works");
const entries = readdirSync(worksDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .filter((name) => existsSync(join(worksDir, name, "work.yml")))
  .sort();

const expected = ["cleveland-1927-ryb", "kunsthaus-1930-rbby", "torres-garcia-color-structure-1930"];
const missing = expected.filter((name) => !entries.includes(name));
if (entries.length !== expected.length || missing.length > 0) {
  console.error(
    "assert-works-collection: expected " + expected.length + " work.yml files, found " + entries.length + ":",
    entries,
  );
  process.exit(1);
}
console.log("assert-works-collection: ok " + entries.length + ":" + entries.join(","));
