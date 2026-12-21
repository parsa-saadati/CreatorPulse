import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "/CreatorPulse";
if (!/^(\/[A-Za-z0-9._-]+)?$/.test(base))
  throw Error("Expected an empty base path or /repository");
execFileSync(process.execPath, ["scripts/fonts.mjs"], {
  env: { ...process.env, NEXT_PUBLIC_STATIC: "1" },
});
execFileSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
  stdio: "inherit",
  env: {
    ...process.env,
    NEXT_PUBLIC_BASE_PATH: base,
    NEXT_PUBLIC_STATIC: "1",
    NEXT_TELEMETRY_DISABLED: "1",
  },
});
// The exported segment may be nested while the app router requests a flat filename.
for (const page of ["demo", "status"]) {
  const dir = "out/" + page + "/__next." + page;
  if (existsSync(dir + "/__PAGE__.txt") && !existsSync(dir + ".__PAGE__.txt"))
    copyFileSync(dir + "/__PAGE__.txt", dir + ".__PAGE__.txt");
}
writeFileSync("out/.nojekyll", "");
if (!readFileSync("out/index.html", "utf8").includes(base + "/demo/"))
  throw Error("Invalid demo base path");
