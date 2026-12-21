import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { strict as assert } from "node:assert";
const files = readdirSync("out", { recursive: true }).map((f) =>
  f.replaceAll("\\", "/"),
);
for (const key of [
  "index.html",
  "demo/index.html",
  "404.html",
  "case/index.html",
  "case/assets/results.json",
  "case/assets/CreatorPulse-fa.mp4",
  "case/assets/CreatorPulse.mp4",
  "tour/en.mp4",
  "tour/fa.mp4",
  "tour/en.vtt",
  "tour/fa.vtt",
]) {
  assert(files.includes(key) && statSync(join("out", key)).size > 0, key);
}
for (const f of files) {
  assert(
    !/(^|\/)(?:\.env|\.git|p05|practice|node_modules|.*\.zip$|.*\.map$|.*MorabbaVF)/i.test(
      f,
    ),
    f,
  );
  if (/\.(?:js|html|txt|css|json)$/.test(f)) {
    const content = readFileSync(join("out", f), "utf8");
    assert(
      !/AIza[\w-]{30,}|AQ\.[\w-]{30,}|-----BEGIN [\w ]*PRIVATE KEY|github_pat_[\w]{32,}|MorabbaVF\.woff2|[A-Za-z]:[\\/]+Users[\\/]/i.test(
        content,
      ),
      f,
    );
  }
}
for (const lang of ["en", "fa"]) {
  const text = readFileSync("out/tour/" + lang + ".vtt", "utf8");
  assert.equal(text.match(/-->/g)?.length, 15);
  assert(text.includes("00:01:15.000"));
}
console.log(
  "Checked the visitor build, public assets and both tour transcripts.",
);
