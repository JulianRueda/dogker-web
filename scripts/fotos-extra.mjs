// Agrega fotos extra a productos existentes a partir de un JSON { slug: ["I-12" | "II-40" | "Nombre de archivo.png", ...] }.
// Las fotos se numeran después de las que ya tiene el producto (<slug>-fN.webp) y se generan con el marco de la marca.
// Uso: node scripts/fotos-extra.mjs supabase/fotos-extra-2.json "<carpeta Editadas>"  -> supabase/fotos-extra-2.sql
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { framed, IMG_DIR } from "./fotos.mjs";

const [jsonPath, src] = process.argv.slice(2);
const plan = JSON.parse(readFileSync(jsonPath, "utf8"));
const file = (ref) => (/^II?-\d+$/.test(ref) ? `Dogker-Catalogo_Parte${ref.split("-")[0]}-${ref.split("-")[1]}.jpg` : ref);
const PREV = JSON.parse(readFileSync(new URL("../supabase/fotos-extra.json", import.meta.url), "utf8"));
// Productos ocultos solo por falta de foto: se publican al recibirla.
const ACTIVATE = ["comedero-lento-espiral", "correa-honey", "collar-para-gatos-espina-tommy"];

const q = (s) => `'${s.replace(/'/g, "''")}'`;
const sql = [`-- Fotos adicionales (${jsonPath}). Idempotente.`, "begin;"];
let n = 0;
for (const [slug, refs] of Object.entries(plan)) {
  let k = PREV[slug]?.length ?? 0; // f1..fN ya usadas por la tanda anterior (fotos-extra.json)
  for (const ref of refs) {
    const base = `${slug}-f${++k}`, url = `/imagenes/${base}.webp`, input = join(src, file(ref));
    if (!existsSync(input)) throw new Error(`No existe ${input}`);
    if (!existsSync(`${IMG_DIR}${base}.webp`)) await framed(input, base);
    sql.push(`insert into public.product_images (product_id, image_url, display_order) select id, ${q(url)}, ${k} from public.products pr where slug = ${q(slug)} and not exists (select 1 from public.product_images x where x.product_id = pr.id and x.image_url = ${q(url)});`);
    n++;
  }
}
sql.push(`update public.products set is_active = true where slug in (${ACTIVATE.map(q).join(", ")});`, "commit;", "");
writeFileSync(jsonPath.replace(/\.json$/, ".sql"), sql.join("\n"));
console.log(`${n} fotos para ${Object.keys(plan).length} productos -> ${jsonPath.replace(/\.json$/, ".sql")}`);
