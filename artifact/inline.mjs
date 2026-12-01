// Inlines the built JS and CSS into one HTML fragment for publishing as an artifact.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(import.meta.dirname, "../dist-artifact");
const html = readFileSync(path.join(dir, "index.html"), "utf8");
const asset = (re) => {
  const m = html.match(re);
  return m ? readFileSync(path.join(dir, m[1]), "utf8") : "";
};
const js = asset(/<script[^>]+src="\.\/([^"]+)"/);
// The root route imports styles.css as a URL, so Vite emits it without a <link>; take every CSS file.
const css = readdirSync(path.join(dir, "assets"))
  .filter((f) => f.endsWith(".css"))
  .map((f) => readFileSync(path.join(dir, "assets", f), "utf8"))
  .join("\n");
const fonts = "https://fonts.googleapis.com/css2?family=Comfortaa:wght@500;700&family=Figtree:wght@400;500;600;700&display=swap";
const out = `<title>NemWeb</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${fonts}">
<style>${css}</style>
<div id="app"></div>
<script type="module">${js.replace(/<\/script/gi, "<\\/script")}</script>
`;
writeFileSync(path.join(dir, "nemweb.html"), out);
console.log(`dist-artifact/nemweb.html (${Math.round(out.length / 1024)} KB)`);
