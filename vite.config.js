import { defineConfig, loadEnv } from "vite";
import { resolve } from "node:path";
import { PostgrestClient } from "@supabase/postgrest-js";
import { fetchCatalog, HERO_BANNERS } from "./src/catalog.js";
import "./logic.js"; // deja DK en globalThis (categorías de la tienda)

// Al compilar, incrusta el catálogo en index.html (<script id="seed">): la tienda pinta sin esperar a Supabase y después
// confirma con la consulta en vivo. También precarga la primera foto del hero (LCP). Si Supabase no responde, la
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
        const preload = `<link rel="preload" as="image" href="${HERO_BANNERS[0][1]}" fetchpriority="high">
`;
        return html.replace("</head>", `${preload}</head>`).replace("</body>", `<script type="application/json" id="seed">${json}</script>\n</body>`);
      } catch (e) {
        this.warn?.(`Catálogo no incrustado: ${e.message}`);
        return html;
      }
    },
  };
}

// sitemap.xml con las páginas públicas y cada producto activo. Si Supabase no responde se omite sin romper la compilación
// (queda el anterior en Search Console, que vuelve a leerlo solo).
function sitemap() {
  let env;
  return {
    name: "dogker-sitemap",
    apply: "build",
    configResolved(c) { env = loadEnv(c.mode, c.root, "VITE_"); },
    async generateBundle() {
      if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) return;
      try {
        const db = new PostgrestClient(`${env.VITE_SUPABASE_URL}/rest/v1`, { headers: { apikey: env.VITE_SUPABASE_ANON_KEY } });
        const { prods } = await fetchCatalog(db);
        const site = (env.VITE_SITE_URL || "https://www.dogker.com").replace(/\/$/, "");
        const paths = ["/", "/catalogo/todo", ...globalThis.DK.DEPTS.map((d) => `/catalogo/${d.slug}`), "/dogker-en-casa", "/conocenos", "/contacto",
          ...["terminos", "pqrs", "envios", "privacidad"].map((p) => `/info/${p}`), ...prods.map((p) => `/p/${p.slug}`)];
        const esc = (u) => u.replace(/&/g, "&amp;").replace(/</g, "&lt;");
        this.emitFile({ type: "asset", fileName: "sitemap.xml", source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `<url><loc>${esc(site + p)}</loc></url>`).join("\n")}\n</urlset>\n` });
      } catch (e) { this.warn(`Sitemap no generado: ${e.message}`); }
    },
  };
}

// Google Tag Manager (Analytics, píxel de Facebook, etc. se gestionan desde su panel). El ID sale de VITE_GTM_ID
// (Vercel o .env.local), no del repositorio. Solo la tienda lo lleva: el panel /admin no.
function gtm() {
  let id;
  return {
    name: "dogker-gtm",
    apply: "build",
    configResolved(c) { id = loadEnv(c.mode, c.root, "VITE_").VITE_GTM_ID; },
    transformIndexHtml(html, ctx) {
      if (ctx.path !== "/index.html" || !/^GTM-[A-Z0-9]+$/.test(id || "")) return html;
      const head = `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${id}');</script>
`;
      const body = `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${id}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
`;
      return html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n${head}`).replace(/<body([^>]*)>/, `<body$1>\n${body}`);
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
  plugins: [seedCatalog(), gtm(), sitemap(), inlineCss()],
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
