import { defineConfig, loadEnv } from "vite";
import { resolve } from "node:path";
import { PostgrestClient } from "@supabase/postgrest-js";
import { fetchCatalog } from "./src/catalog.js";

// Al compilar, incrusta el catálogo en index.html (<script id="seed">): la tienda pinta sin esperar a Supabase y después
// confirma con la consulta en vivo. Si Supabase no responde, la compilación sigue sin la copia (la tienda la consulta como antes).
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
        const json = JSON.stringify(await fetchCatalog(db)).replace(/</g, "\\u003c"); // nada de "</script>" dentro del JSON
        return html.replace("</body>", `<script type="application/json" id="seed">${json}</script>\n</body>`);
      } catch (e) {
        this.warn?.(`Catálogo no incrustado: ${e.message}`);
        return html;
      }
    },
  };
}

// Sitio multipágina: tienda + panel /admin (cada ruta es un index.html real, sirve en cualquier hosting estático).
const page = (p) => resolve(import.meta.dirname, p);
export default defineConfig({
  plugins: [seedCatalog()],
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
