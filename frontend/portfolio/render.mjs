import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Embed data so file:// works even when the browser blocks local fetch().
export function render(folder) {
  const template = readFileSync(
    new URL("./replay.html", import.meta.url),
    "utf8",
  );
  const proof = JSON.parse(readFileSync(join(folder, "results.json"), "utf8"));
  const html = template.replace("/* EVIDENCE */ null", () =>
    JSON.stringify(proof).replaceAll("<", "\\u003c"),
  );
  if (html === template) throw Error("Missing evidence placeholder");
  writeFileSync(join(folder, "index.html"), html);
}
