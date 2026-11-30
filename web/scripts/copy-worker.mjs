// Copy MapLibre's worker into public/vendor/ (its "shared" file is empty in this MapLibre version: not copied),
// so the worker loads the same way in dev and on the live site.
import { copyFileSync, mkdirSync } from "node:fs";
const src = "node_modules/maplibre-gl/dist/";
mkdirSync("public/vendor", { recursive: true });
for (const f of ["maplibre-gl-worker.mjs"]) copyFileSync(src + f, "public/vendor/" + f);
console.log("✓ MapLibre worker copied to public/vendor/");
