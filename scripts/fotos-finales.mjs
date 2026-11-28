// Reemplaza TODAS las fotos de cada producto por las fotos finales del cliente (ya vienen con el marco de la marca, 1080×1080).
// Entrada: supabase/fotos-finales.json { slug: ["z1/Archivo.png", ...] } en el orden en que se muestran (la primera es la principal).
// Uso: node scripts/fotos-finales.mjs <carpeta z1> <carpeta z2> <carpeta z3>
//  -> public/imagenes/<slug>-pN.webp (+ -540) y supabase/fotos-finales.sql (idempotente)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { writePair, IMG_DIR } from "./fotos.mjs";

const dirs = Object.fromEntries(process.argv.slice(2).map((d, i) => [`z${i + 1}`, d]));
const plan = JSON.parse(readFileSync(new URL("../supabase/fotos-finales.json", import.meta.url), "utf8"));
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const sql = ["-- Fotos finales del cliente: reemplaza las fotos de cada producto listado. Idempotente.", "begin;",
  // Correa Todo Mountain: el Word la trae en gris y negro; la tienda agrupa colores por «Nombre - Color».
  "update public.products set name = 'Correa Todo Mountain - Negra' where slug = 'correa-todo-mountain-negra';",
  "insert into public.products (slug, name, description, dimensions, category_id, variant_label, is_active, display_order) select 'correa-todo-mountain-gris', 'Correa Todo Mountain - Gris', description, dimensions, category_id, variant_label, true, display_order + 1 from public.products where slug = 'correa-todo-mountain-negra' on conflict (slug) do nothing;",
  "insert into public.product_variants (product_id, size_label, price, sale_price, in_stock, display_order) select (select id from public.products where slug = 'correa-todo-mountain-gris'), size_label, price, sale_price, in_stock, display_order from public.product_variants where product_id = (select id from public.products where slug = 'correa-todo-mountain-negra') and not exists (select 1 from public.product_variants v where v.product_id = (select id from public.products where slug = 'correa-todo-mountain-gris'));",
  // Kit láser: estaba oculto solo por no tener foto; se muestra como agotado.
  "update public.products set is_active = true where slug = 'kit-de-juego-laser';",
];
let total = 0;
for (const [slug, files] of Object.entries(plan)) {
  const seen = new Set(), urls = [];
  for (const rel of files) {
    const [z, ...rest] = rel.split("/"), file = `${dirs[z]}/${rest.join("/")}`;
    if (!existsSync(file)) throw new Error(`No existe ${file}`);
    const h = createHash("md5").update(readFileSync(file)).digest("hex");
    if (seen.has(h)) continue; // mismo archivo repetido con otro nombre
    seen.add(h);
    const base = `${slug}-p${urls.length + 1}`;
    if (!existsSync(`${IMG_DIR}${base}.webp`)) await writePair(file, base);
    urls.push(`/imagenes/${base}.webp`);
  }
  const pid = `(select id from public.products where slug = ${q(slug)})`;
  sql.push(`delete from public.product_images where product_id = ${pid} and image_url not in (${urls.map(q).join(", ")});`);
  urls.forEach((u, i) => sql.push(`insert into public.product_images (product_id, image_url, display_order) select ${pid}, ${q(u)}, ${i} where not exists (select 1 from public.product_images x where x.product_id = ${pid} and x.image_url = ${q(u)});`,
    `update public.product_images set display_order = ${i} where product_id = ${pid} and image_url = ${q(u)};`));
  total += urls.length;
}
sql.push("commit;", "");
writeFileSync(new URL("../supabase/fotos-finales.sql", import.meta.url), sql.join("\n"));
console.log(`${total} fotos para ${Object.keys(plan).length} productos -> supabase/fotos-finales.sql`);
