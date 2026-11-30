import { defineConfig, loadEnv } from "vite";
import { resolve } from "node:path";
import { PostgrestClient } from "@supabase/postgrest-js";
import { fetchCatalog, heroImage } from "./src/catalog.js";
import { DEFAULTS } from "./content-defaults.js";
import "./logic.js"; // globalThis.DK.pic: mismas URLs de fotos que la tienda

// Al compilar, incrusta el catálogo en index.html (<script id="seed">): la tienda pinta sin esperar a Supabase y después
// confirma con la consulta en vivo. También precarga la foto grande del hero (LCP). Si Supabase no responde, la
// compilación sigue sin la copia (la tienda la consulta como antes).
function seedCatalog() {
  let env;
  return {
    name: "dogker-seed-catalog",
    apply: "build",
    configResolved(c) { env = loadEnv(c.mode, c.root, "VITE_"); },
    async transformIndexHtml(html, ctx) {
      if (ctx.path !== "/index.html" || !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) return html;
      try {
        const db = new PostgrestClient(`${env.VITE_SUPABASE_URL}/rest/v1`, { headers: { apikey: env.VITE_SUPABASE_ANON_KEY } });
        const data = await fetchCatalog(db);
        const json = JSON.stringify(data).replace(/</g, "\\u003c"); // nada de "</script>" dentro del JSON
        const img = heroImage(data, DEFAULTS); const { pic } = globalThis.DK;
        // mismos src/srcset/sizes que el <img> del hero en app.js, para que el navegador reutilice la descarga
        const preload = img ? `<link rel="preload" as="image" href="${pic(img)}" imagesrcset="${pic(img, 1)} 540w, ${pic(img)} 1080w" imagesizes="(min-width:1024px) 30vw, 70vw" fetchpriority="high">\n` : "";
        return html.replace("</head>", `${preload}</head>`).replace("</body>", `<script type="application/json" id="seed">${json}</script>\n</body>`);
      } catch (e) {
        this.warn?.(`Catálogo no incrustado: ${e.message}`);
        return html;
      }
    },
  };
}

// El CSS de la tienda (~7 KB comprimido) va dentro del HTML: una petición bloqueante menos antes del primer pintado.
function inlineCss() {
  return {
    name: "dogker-inline-css",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (ctx.path !== "/index.html" || !ctx.bundle) return html;
        return html.replace(/<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"[^>]*>/g, (tag, file) => {
          const css = ctx.bundle[file]?.source;
          return css ? `<style>${css}</style>` : tag;
        });
      },
    },
  };
}

// Sitio multipágina: tienda + panel /admin (cada ruta es un index.html real, sirve en cualquier hosting estático).
const page = (p) => resolve(import.meta.dirname, p);
export default defineConfig({
  plugins: [seedCatalog(), inlineCss()],
  build: {
    target: "es2022", // el panel usa await de nivel superior
    rollupOptions: {
      input: {
        tienda: page("index.html"),
        admin: page("admin/index.html"),
        login: page("admin/login/index.html"),
        productos: page("admin/productos/index.html"),
        editar: page("admin/productos/editar/index.html"),
        categorias: page("admin/categorias/index.html"),
        textos: page("admin/textos/index.html"),
      },
    },
  },
});
