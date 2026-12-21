import { existsSync, writeFileSync } from "node:fs";
// The owner's licensed typeface is optional and never bundled in the Pages export.
const local =
  process.env.NEXT_PUBLIC_STATIC !== "1" &&
  existsSync("src/assets/MorabbaVF.woff2");
writeFileSync(
  "src/app/local-font.css",
  local
    ? '@font-face{font-family:Morabba;src:url("../assets/MorabbaVF.woff2") format("woff2");font-weight:100 900;font-display:swap}'
    : "/* Public build uses Vazirmatn. */",
);
