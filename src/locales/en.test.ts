/** Every translation key the code names must exist: i18next would show the key itself otherwise. */
import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { en } from "./en";

const SRC = join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const lookup = (key: string): unknown =>
  key.split(".").reduce((node, part) => (node && typeof node === "object" ? node[part] : undefined), en as unknown);

describe("strings", () => {
  it("exist for every key the code uses", () => {
    const namespaces = Object.keys(en).filter((key) => typeof en[key] === "object");
    // t("key"), and "namespace.key" literals wherever they are.
    const patterns = [/\bt\(\s*["']([\w.]+)["']/g, new RegExp(`["']((?:${namespaces.join("|")})\\.[\\w.]+)["']`, "g")];
    const used = new Set<string>();
    sourceFiles(SRC)
      .filter((file) => !file.includes("network"))
      .forEach((file) => {
        const source = readFileSync(file, "utf8");
        patterns.forEach((pattern) => Array.from(source.matchAll(pattern)).forEach((match) => used.add(match[1])));
      });

    expect(used.size).toBeGreaterThan(150);
    const missing = Array.from(used).filter(
      (key) => typeof lookup(key) !== "string" && typeof lookup(`${key}_plural`) !== "string"
    );
    expect(missing).toEqual([]);
  });
});
