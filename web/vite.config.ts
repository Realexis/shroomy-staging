import { defineConfig, loadEnv, type Plugin } from "vite";
import { resolve } from "node:path";
import { createReadStream, existsSync, statSync } from "node:fs";
import { HTML_EL } from "./src/i18n/html.el";

// PRIVATE data (future finds log, village notes) lives in ../data/web-private and is served ONLY by the
// local dev server. It is never copied into the built site.
function privateData(): Plugin {
  const dir = resolve(__dirname, "../data/web-private");
  return {
    name: "private-data-dev-only",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/private/", (req, res, next) => {
        const file = resolve(dir, (req.url ?? "").split("?")[0].replace(/^\//, ""));
        if (!file.startsWith(dir) || !existsSync(file)) return next();
        const size = statSync(file).size;
        const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
        if (range) {
          const start = Number(range[1]);
          const end = range[2] ? Number(range[2]) : size - 1;
          res.writeHead(206, { "Content-Range": `bytes ${start}-${end}/${size}`,
            "Accept-Ranges": "bytes", "Content-Length": end - start + 1 });
          createReadStream(file, { start, end }).pipe(res);
        } else {
          res.writeHead(200, { "Content-Length": size, "Accept-Ranges": "bytes" });
          createReadStream(file).pipe(res);
        }
      });
    },
  };
}

// The language of the build (VITE_LANG=el -> Greek; nothing -> English, the pages as written).
// The text of index.html and about.html is English in the files. For a Greek build every English
// piece listed in src/i18n/html.el.ts is swapped for its Greek text here, at build time, so the
// title, the share text and the first paint are Greek. A piece that is no longer in the page stops
// the build: the two languages cannot drift apart unnoticed.
// VITE_NOINDEX=1 (test copies) asks search engines to skip the site.
// VITE_SITE_URL (the site's full address, set by the daily update) adds the share picture: chat apps
// and social sites need its full address, so it is only added when the address is known.
const STAGING_LABEL = {
  en: ["STAGING – test copy", "A test copy of ShroomyMap. Changes are tried here before they go live."],
  el: ["STAGING – δοκιμαστικό αντίγραφο", "Δοκιμαστικό αντίγραφο του ShroomyMap. Εδώ δοκιμάζουμε τις αλλαγές πριν περάσουν στον κανονικό ιστότοπο."],
};
// UX TEST copy (VITE_UX=1, realexis.github.io/shroomy-ux): same label, its own wording.
const UX_LABEL = {
  en: ["UX TEST – test copy", "A test copy of ShroomyMap for trying layout and design changes. Not the live site."],
  el: ["UX TEST – δοκιμαστικό αντίγραφο", "Δοκιμαστικό αντίγραφο του ShroomyMap για δοκιμές στη διάταξη και στην εμφάνιση. Δεν είναι ο κανονικός ιστότοπος."],
};
function pageLanguage(lang: string, noindex: boolean, siteUrl: string, staging = false): Plugin {
  const squash = (s: string) => s.replace(/\s+/g, " ");
  return {
    name: "page-language",
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        let out = html;
        if (lang === "el") {
          out = squash(out).replace('<html lang="en">', '<html lang="el">');
          // The Greek pages sit in el/ and use the English build's icons and app file (no copy in el/).
          out = out.split('href="brand/').join('href="../brand/').split('href="site.webmanifest"').join('href="../site.webmanifest"');
          const page = ctx.path.includes("about") ? "about" : "index";
          const pairs = [...HTML_EL.both, ...HTML_EL[page]].sort((a, b) => b[0].length - a[0].length);
          for (const [en, el] of pairs) {
            const key = squash(en);
            if (!out.includes(key)) throw new Error(`Greek page text: this English piece is not in ${ctx.path} any more: "${key.slice(0, 80)}"`);
            out = out.split(key).join(el);
          }
        }
        if (siteUrl && !ctx.path.includes("about")) {
          const img = siteUrl.replace(/\/?$/, "/") + "brand/social.png";
          out = out.replace("</title>", `</title>\n  <meta property="og:image" content="${img}" />\n  <meta property="og:image:width" content="1200" />\n  <meta property="og:image:height" content="630" />\n  <meta name="twitter:card" content="summary_large_image" />`);
        }
        if (noindex) out = out.replace("<head>", '<head>\n  <meta name="robots" content="noindex, nofollow" />');
        // STAGING (VITE_STAGING=1): a small label on top of every page, so a test copy is never taken for the live site.
        if (staging) {
          const [label, tip] = (process.env.VITE_UX === "1" ? UX_LABEL : STAGING_LABEL)[lang === "el" ? "el" : "en"];
          out = out.replace(/<body([^>]*)>/, `<body$1>\n  <div class="staging-strip" role="note" title="${tip}">${label}</div>`);
        }
        return out;
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, __dirname, "VITE_"), ...process.env };
  return {
  base: "./",
  // A new id for every build. Map files carry it in their address, so a phone that has pieces of an
  // older upload never mixes them with the new one (that left the map empty until you zoomed).
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  // UX copy, Mac only (VITE_DATA_PROXY=1): the dev server borrows staging's published data and map tiles
  // (realexis.github.io/shroomy-staging), so the site runs on this Mac (and a phone on the same Wi-Fi) without
  // the big files here. Their published names end in .zip (see src/map/files.ts).
  // VITE_DATA_PROXY=tiles: only the map tiles; the data comes from this folder's own build (web/public/data).
  server: env.VITE_DATA_PROXY ? { proxy: { [env.VITE_DATA_PROXY === "tiles" ? "^/tiles/" : "^/(data|tiles)/"]: { target: "https://realexis.github.io",
    changeOrigin: true, rewrite: (p: string) => "/shroomy-staging" + p.replace(/\.(pmtiles|bin)(?=\?|$)/, ".$1.zip") } } } : undefined,
  plugins: [privateData(), pageLanguage(env.VITE_LANG ?? "en", env.VITE_NOINDEX === "1", env.VITE_SITE_URL ?? "", env.VITE_STAGING === "1")],
  build: {
    rollupOptions: {
      input: { main: resolve(__dirname, "index.html"), about: resolve(__dirname, "about.html") },
    },
  },
};
});
