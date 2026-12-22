import { readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

// The template's shared assets and source links are relative to docs/p01.
// Each run keeps its own images and results.json next to its replay.
const published = fileURLToPath(new URL("../../docs/p01/", import.meta.url));

function replayLinks(template, folder) {
  if (resolve(folder) === resolve(published)) return template;
  return template.replace(
    /(href="|url\()(\.\.\/[^")]+|README\.md)/g,
    (_, prefix, link) =>
      prefix + relative(folder, resolve(published, link)).split(sep).join("/"),
  );
}

// Embed data so file:// works even when the browser blocks local fetch().
export function render(folder) {
  const template = readFileSync(
    new URL("./replay.html", import.meta.url),
    "utf8",
  );
  const proof = JSON.parse(readFileSync(join(folder, "results.json"), "utf8"));
  const linked = replayLinks(template, folder);
  const html = linked.replace("/* EVIDENCE */ null", () =>
    JSON.stringify(proof).replaceAll("<", "\\u003c"),
  );
  if (html === linked) throw Error("Missing evidence placeholder");
  writeFileSync(join(folder, "index.html"), html);
}
