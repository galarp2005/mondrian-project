#!/usr/bin/env node
/** Assert the expected measured works are present under packages/works/works. */
import { readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const worksRoot = join(root, "packages/works/works");
const dirs = readdirSync(worksRoot, { withFileTypes: true }).filter((d) => d.isDirectory());
const withYml = dirs
  .filter((d) => existsSync(join(worksRoot, d.name, "work.yml")))
  .map((d) => d.name)
  .sort();
const expected = ["cleveland-1927-ryb", "kunsthaus-1930-rbby", "torres-garcia-color-structure-1930"];
const missing = expected.filter((name) => !withYml.includes(name));
if (withYml.length !== expected.length || missing.length > 0) {
  console.error(
    "assert-works-count: expected " + expected.length + " work.yml files, found " + withYml.length + ":",
    withYml,
  );
  process.exit(1);
}
console.log("assert-works-count: OK (" + withYml.join(", ") + ")");
