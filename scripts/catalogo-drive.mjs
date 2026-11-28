// Sincroniza la tienda con el Word del cliente en Drive (supabase/catalogo-drive.txt, sin las líneas internas de margen).
// Lee lo publicado en Supabase (solo lectura, anon key de .env), compara y genera supabase/actualizar-drive.sql
// únicamente con las diferencias: descripción, medidas, precios por talla y disponibilidad. Imprime el informe.
// Uso: node scripts/catalogo-drive.mjs
import { readFileSync, writeFileSync } from "node:fs";

const DOC = readFileSync(new URL("../supabase/catalogo-drive.txt", import.meta.url), "utf8").split("\n").map((s) => s.trim());
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Título de la ficha en el Word (inicio, sin tildes) -> productos de la tienda (uno por color).
const MAP = [
  ["collar atomic", ["collar-atomic"]], ["collar running", ["collar-running"]],
  ["collar kronox", ["collar-kronox-fucsia", "collar-kronox-azul", "collar-kronox-turquesa"]],
  ["peluche alargado mapache", ["peluche-mapache-alargado"]], ["correa todo mountain", ["correa-todo-mountain-negra", "correa-todo-mountain-gris"]],
  ["juguete interactivo mariposa", ["juguete-interactivo-mariposa"]], ["kit de juego laser", ["kit-de-juego-laser"]],
  ["juguete deluxe para gatos", ["juguete-deluxe-para-gatos"]],
  ["arenera tom", ["arenera-tom-amarillo", "arenera-tom-rojo", "arenera-tom-azul"]],
  ["arenera silvestre", ["arenera-silvestre-azul", "arenera-silvestre-beige", "arenera-silvestre-rojo"]],
  ["arenera capsula", ["arenera-capsula-2-en-1"]], ["comedero 4 paticas", ["comedero-4-paticas"]], ["comedero romance", ["comedero-romance"]],
  ["comedero burbuja", ["comedero-burbuja"]], ["arena ecologica de tofu", ["arena-ecologica-de-tofu"]],
  ["arnes honey", ["arnes-honey-azul", "arnes-honey-rojo", "arnes-honey-durazno", "arnes-honey-negro", "arnes-honey-verde"]],
  ["correa honey", ["correa-honey"]],
  ["arenera doble altura", ["arenera-doble-altura-con-pala-y-portapala-azul", "arenera-doble-altura-con-pala-y-portapala-gris", "arenera-doble-altura-con-pala-y-portapala-rosado-claro", "arenera-doble-altura-con-pala-y-portapala-rosado-oscuro"]],
  ["arenera max", ["arenera-max-2-en-1", "arenera-max-2-en-1-gris"]], ["tt series", ["tt-series-rocket-cat-litter-box-rosa", "tt-series-rocket-cat-litter-box-gris"]],
  ["arenera suprema", ["areneras-suprema"]], ["arenera titanic", ["arenera-titanic-azul", "arenera-titanic-rosado"]],
  ["transportador rel", ["transportador-rel-azul", "transportador-rel-rojo", "transportador-rel-gris", "transportador-rel-negro", "transportador-rel-rosado", "transportador-rel-camuflado", "transportador-rel-morado"]],
  ["peluche monkey", ["peluche-monkey-rosado", "peluche-monkey-amarillo", "peluche-monkey-azul"]], ["peluche ciclope", ["peluche-ciclope-azul", "peluche-ciclope-naranja"]],
  ["peluche yogui", ["peluche-yogui"]], ["peluche minino", ["peluche-minino"]], ["peluche puerquito", ["peluche-puerquito"]],
  ["peluche osito multicolor firme", ["peluche-osito-multicolor-firme"]], ["peluche osito multicolor sentado", ["peluche-osito-multicolor-sentado"]],
  ["peluche conejo multicolor", ["peluche-conejo-multicolor"]], ["peluche conejo alargado", ["peluche-conejo-alargado"]],
  ["peluche mono alargado", ["peluche-mono-alargado"]], ["peluche oveja alargada", ["peluche-oveja-alargada"]], ["peluche leon alargado", ["peluche-leon-alargado"]],
  ["peluche zorro alargado", ["peluche-zorro-alargado"]], ["peluche aguila hunter", ["peluche-aguila-hunter"]], ["peluche gallo hunter", ["peluche-gallo-hunter"]],
  ["peluche paloma hunter", ["peluche-paloma-hunter"]], ["peluche pato hunter", ["peluche-pato-hunter"]], ["peluche coco-pet", ["peluche-coco-pet"]],
  ...["jirafa", "koala", "unicornio", "mono", "perezoso", "lemur", "dinosaurio"].map((a) => [`peluche dispensador ${a}`, [`peluche-dispensador-${a}`]]),
  ["peluche mister alejo", ["peluche-mister-alejo"]], ["peluche mister aguila", ["peluche-mister-aguila"]], ["peluche mister flamenco", ["peluche-mister-flamenco"]],
  ["juguete de vinilo", ["juguete-de-vinilo-racimo-de-bananos"]], ["juguete pina", ["juguete-pina-en-tpr"]], ["juguete sandia", ["juguete-sandia-en-tpr"]],
  ["juguete limon", ["juguete-limon-en-tpr"]], ["lazo con pelota mediana", ["lazo-con-pelota-mediana-azul", "lazo-con-pelota-mediana-rosada"]],
  ["lazo nudo verdugo", ["lazo-nudo-verdugo-azul", "lazo-nudo-verdugo-morado"]],
  ["lazo doble nudo", ["lazo-doble-nudo-con-agarradera-azul-rosado", "lazo-doble-nudo-con-agarradera-rosado-azul"]],
  ["huesos magic bones", ["huesos-magic-bones"]], ["comedero lento huesos", ["comedero-para-perros-ansiosos-huesos"]],
  ["comedero lento espiral", ["comedero-lento-espiral"]], ["comedero para perros ansiosos xl", ["comedero-para-perros-ansiosos-xl"]],
  ["bebedero portatil ciclovia", ["bebedero-portatil-ciclovia"]], ["dispensador de alimentos", ["dispensador-de-alimentos-con-medidor"]],
  ["comedero inteligente", ["comedero-inteligente-interactivo"]], ["cepillo expulsapelo rectangular", ["cepillo-expulsapelo-rectangular"]],
  ["cepillo expulsapelo 360", ["cepillo-expulsapelo-360"]], ["furmipets", ["cepillo-deslanador-furmipets"]],
  ["comedero dinastia", ["comedero-dinastia-verde", "comedero-dinastia-gris", "comedero-dinastia-rosado", "comedero-dinastia-azul"]],
  ["fuente sweet", ["bebedero-fuente-sweet"]], ["pala filtradora", ["pala-filtradora-para-arenera"]], ["bolsas biodegradables", ["bolsas-biodegradables"]],
  ["portabolsas importado", ["portabolsas-soda", "portabolsas-cupcake"]], ["toallas de entrenamiento x 30", ["toallas-de-entrenamiento-x30"]],
  ["toallas de entrenamiento", ["toallas-de-entrenamiento"]], ["panal para mascotas hembra", ["panal-para-mascotas-hembra"]],
  ["panal postquirurgico", ["panal-postquirurgico-y-antimarcas-para-macho"]],
  ["collar para gatos corazones -", ["collar-para-gato-corazones"]], ["collar para gatos coronas", ["collar-para-gatos-coronas"]],
  ["collar para gatos flores -", ["collar-para-gato-flores"]], ["collar para gatos minimalista", ["collar-para-gatos-minimalista"]],
  ["collar para gatos pescaditos", ["collar-para-gatos-pescaditos"]], ["collar para gatos huellitas", ["collar-para-gatos"]],
  ["collar para gatos escarchado", ["collar-para-gatos-escarchado"]], ["collar para gatos happy cats", ["collar-para-gatos-happy-cats"]],
  ["collar para gatos espina tommy", ["collar-para-gatos-espina-tommy"]], ["collar para gatos cachaco", ["collar-para-gatos-cachaco"]],
  ["collar para gatos cool cat", ["collar-para-gatos-cool-cat"]], ["collar para gatos flores delicadas", ["collar-para-gatos-flores-delicadas"]],
  ["collar para gatos corazoncitos azules", ["collar-para-gatos-corazoncitos-azules"]],
  ["correa & collar extreme solido", ["correa-collar-extreme-solida-azul", "correa-collar-extreme-solida-negra", "correa-collar-extreme-solida-rosada", "correa-collar-extreme-rojo"]],
  ["correa & collar extreme dual", ["correa-collar-extreme-dual-rosada", "correa-collar-extreme-dual-azul"]],
  ["pelota maciza volley mediana", ["pelota-maciza-volley-mediana-azul", "pelota-maciza-volley-mediana-roja"]],
  ["pelota maciza futbol gigante", ["pelota-maciza-futbol-gigante-roja", "pelota-maciza-futbol-gigante-verde"]],
  ["pelota maciza basket mediana", ["pelota-maciza-basket-mediana-roja", "pelota-maciza-basket-mediana-verde"]],
  ["pelota maciza basket gigante", ["pelota-maciza-basket-gigante-azul", "pelota-maciza-basket-gigante-verde"]],
  ["pelota dispensadora sensory", ["pelota-dispensadora-sensory-ball"]], ["pelota mediana track", ["pelota-mediana-track-amarillo", "pelota-mediana-track-rosa"]],
  ["pelota grande track", ["pelota-grande-track-azul", "pelota-grande-track-verde"]], ["pelota boom grande", ["pelota-boom-grande-azul", "pelota-boom-grande-verde"]],
  ["pelota boom gigante", ["pelota-boom-gigante-amarillo", "pelota-boom-gigante-rosa"]], ["juguete tripode l", ["juguete-tripode-l"]],
  ["juguete tripode m", ["juguete-tripode-m"]], ["juguete dumbbell l", ["juguete-dumbbell-l"]], ["juguete dumbbell m", ["juguete-dumbbell-m"]],
  ["juguete bowling m", ["juguete-bowling-m-amarillo", "juguete-bowling-m-azul"]], ["juguete bowling l", ["juguete-bowling-l-azul", "juguete-bowling-l-rosa"]],
  ["juguete rugby l", ["juguete-rugby-l-amarillo", "juguete-rugby-l-rosa"]], ["juguete rugby m", ["juguete-rugby-m-azul", "juguete-rugby-m-rosa"]],
  ["peluche importado tiburon", ["peluche-importado-tiburon"]], ["cepillo triple contacto", ["cepillo-dental-triple-contacto"]],
  ["juguete deluxe colita felina", ["juguete-deluxe-colita-felina"]], ["juguete deluxe colita gatuna", ["juguete-deluxe-colita-gatuna"]],
  ["juguete deluxe garrita gatuna", ["juguete-deluxe-garrita-gatuna"]], ["juguete deluxe garrita felina", ["juguete-deluxe-garrita-felina-catnip"]],
];
// Fichas del Word que no se tocan a propósito (variantes por diseño/tamaño ya cargadas, o ficha confusa).
const SKIP = ["comedero importado deluxe",
  // Están en el Word pero no existen (cliente, 28-nov): se borraron de la tienda.
  "peluche importado tiburon", "juguete dumbbell", "juguete deluxe garrita", "bolsas biodegradables",
  "collar para gato corazones-"]; // Corazones Morado: no existe, nunca se creó en la tienda
// Productos que se ocultan (no se borran): repetidos o fuera del Word. slug -> razón
export const DUPLICATES = {
  "collar-para-gatos-huellitas": "repite «Collar para gatos» (Huellitas), que es el que tiene fotos",
  "juguete-deluxe-garrita-felina": "se llama «Pelota grande Track - Verde y azul» y repite las Pelota grande Track",
  // No están en el Word: la tienda debe coincidir con él (28-nov). Se ocultan, no se borran.
  "juguete-de-vinilo-bananos": "no está en el Word (solo el Racimo de bananos)",
  "desenredador-y-corta-nudos": "no está en el Word",
};
const RENAME = { "collar-para-gatos": "Collar para gatos Huellitas" };
// Presentaciones que el Word deja «fuera del lanzamiento»: se quitan (no se muestran como agotadas).
const DROP_VARIANTS = {};

const isTitle = (l) => /disponi|agotad/i.test(l) && !/^(precio|descrip|colou?res|color|talla|verde|amarillo|rojo|para dise|collar talla|correa:)/i.test(l);
export const BLOCKS = DOC.flatMap((l, i) => (isTitle(l) ? [i] : [])).map((i, k, a) => {
  const body = DOC.slice(i + 1, a[k + 1] ?? DOC.length).filter(Boolean);
  return { line: i + 1, title: DOC[i], body };
});

const field = (b, re) => b.find((l) => re.test(l))?.replace(re, "").trim() || null;
// "S: $29.100; M, L y XL: agotado" -> [{label:"S", price:29100}, {label:"M", out:true}, ...]; "Precio: $X" -> [{label:null, price}]
export function prices(body) {
  const i = body.findIndex((l) => /^precios?\s*:/i.test(l));
  if (i < 0) return [];
  const txt = body.slice(i).join("; ").replace(/^precios?\s*:/i, "").split(/descripci|precio final/i)[0];
  const out = [];
  for (const [, labels, val] of txt.matchAll(/([^;:$]+?)\s*:\s*(\$\s?[\d.]+|agotad[oa])/gi))
    for (const label of labels.split(/,|\by\b/).map((s) => s.trim()).filter(Boolean))
      out.push(/agotad/i.test(val) ? { label, out: true } : { label, price: +val.replace(/[$\s.]/g, "") });
  if (out.length) return out;
  const one = /\$\s?([\d.]+)/.exec(txt);
  return one ? [{ label: null, price: +one[1].replace(/\./g, "") }] : [];
}
// Disponibilidad por el título: null = todo disponible, "out" = agotado, [..] = solo esas tallas.
export function stock(title) {
  if (/no disponi|agotad/i.test(title)) return "out";
  // "SOLO DISPONIBLE TALLA S", "DISPONIBLE SOLO TALLA XS, S Y L", "SOLO DISPONIBLE SOLO TALLA S Y L", "disponible solo S"
  const m = /.*solo\s+(?:disponibles?\s+)?(?:solo\s+)?(?:talla\s+)?(.+)$/i.exec(title) || /disponible\s+talla\s+(.+)$/i.exec(title);
  if (!m) return null;
  const list = m[1].split(/,|&|\by\b/i).map((s) => s.trim()).filter(Boolean);
  return list.some((s) => /rosado/i.test(s)) ? null : list; // "solo rosado" es un color, no talla
}
const ALIAS = { x3: "3 unidades", x8: "8 unidades" };
const base = (label) => label.split(" (")[0].trim();
const same = (a, b) => norm(base(a)) === norm(ALIAS[b] ? ALIAS[b] : b);

export function plan(live) {
  const sql = [], report = [], seen = new Set();
  const q = (s) => (s == null ? "null" : `'${String(s).replace(/'/g, "''")}'`);
  const bySlug = Object.fromEntries(live.map((p) => [p.slug, p]));
  for (const b of BLOCKS) {
    const t = norm(b.title);
    if (SKIP.some((s) => t.startsWith(s))) { report.push(`· sin cambios a propósito: «${b.title}»`); continue; }
    const hit = MAP.filter(([k]) => t.startsWith(k)).sort((x, y) => y[0].length - x[0].length)[0];
    if (!hit) { report.push(`! ficha del Word sin producto en la tienda: «${b.title}» (línea ${b.line})`); continue; }
    const desc = field(b.body, /^Descripción comercial\s*:\s*/i), dims = field(b.body, /^(Dimensiones|Talla y medidas|tamaño)\s*:\s*/i)?.replace(/\.$/, "");
    const pr = prices(b.body), st = stock(b.title);
    for (const slug of hit[1]) {
      seen.add(slug);
      const p = bySlug[slug];
      if (!p) { report.push(`! «${b.title}»: no existe ${slug} en la tienda`); continue; }
      const ch = [], w = `slug = ${q(slug)}`;
      if (desc && desc !== p.description.trim()) { sql.push(`update public.products set description = ${q(desc)} where ${w};`); ch.push("descripción"); }
      if (dims && dims !== p.dimensions) { sql.push(`update public.products set dimensions = ${q(dims)} where ${w};`); ch.push(`medidas «${dims}»`); }
      const vs = p.product_variants;
      for (const v of vs) {
        const lab = v.size_label || "única";
        const d = pr.find((x) => x.label == null || same(v.size_label, x.label));
        const price = d?.price ?? v.price;
        const inStock = st === "out" ? false : d?.out ? false : Array.isArray(st) ? st.some((s) => same(v.size_label, s)) : pr.some((x) => x.label) && !d ? false : true;
        const set = [];
        if (price !== v.price) { set.push(`price = ${price}`); ch.push(`${lab}: $${v.price ?? "—"} → $${price}`); }
        if (inStock !== v.in_stock) { set.push(`in_stock = ${inStock}`); ch.push(`${lab}: ${inStock ? "agotado → disponible" : "disponible → agotado"}`); }
        if (v.sale_price != null && price != null && v.sale_price >= price) set.push("sale_price = null");
        if (set.length) sql.push(`update public.product_variants set ${set.join(", ")} where product_id = (select id from public.products where ${w}) and size_label = ${q(v.size_label)};`);
      }
      // tallas del Word que la tienda no tiene (ej. Collar Atomic S)
      for (const x of pr.filter((x) => x.label && !x.out && !vs.some((v) => same(v.size_label, x.label)))) {
        const avail = st !== "out" && (!Array.isArray(st) || st.some((s) => norm(s) === norm(x.label)));
        sql.push(`insert into public.product_variants (product_id, size_label, price, in_stock, display_order) select id, ${q(x.label)}, ${x.price}, ${avail}, -1 from public.products pr where ${w} and not exists (select 1 from public.product_variants v where v.product_id = pr.id and v.size_label = ${q(x.label)});`);
        ch.push(`nueva talla ${x.label} $${x.price}`);
      }
      if (ch.length) report.push(`${slug}: ${ch.join(" · ")}`);
    }
  }
  for (const [slug, why] of Object.entries(DUPLICATES)) if (bySlug[slug]?.is_active) {
    sql.push(`update public.products set is_active = false where slug = ${q(slug)};`); report.push(`${slug}: OCULTO (${why})`); seen.add(slug);
  }
  for (const [slug, name] of Object.entries(RENAME)) if (bySlug[slug] && bySlug[slug].name !== name) { sql.push(`update public.products set name = ${q(name)} where slug = ${q(slug)};`); report.push(`${slug}: nombre → «${name}»`); }
  for (const [slug, labels] of Object.entries(DROP_VARIANTS)) for (const l of labels) if (bySlug[slug]?.product_variants.some((v) => v.size_label === l)) { sql.push(`delete from public.product_variants where product_id = (select id from public.products where slug = ${q(slug)}) and size_label = ${q(l)};`); report.push(`${slug}: se quita «${l}» (fuera del lanzamiento)`); }
  for (const p of live) if (!seen.has(p.slug) && !p.slug.startsWith("comedero-importado-deluxe")) report.push(`? en la tienda pero no en el Word: ${p.slug} (${p.is_active ? "visible" : "oculto"})`);
  return { sql, report };
}

if (process.argv[1]?.endsWith("catalogo-drive.mjs")) {
  const env = Object.fromEntries(readFileSync(new URL("../.env", import.meta.url), "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => l.split(/=(.*)/s).slice(0, 2)));
  const url = `${env.VITE_SUPABASE_URL}/rest/v1/products?select=slug,name,description,dimensions,is_active,product_variants(size_label,price,sale_price,in_stock)`;
  const live = await (await fetch(url, { headers: { apikey: env.VITE_SUPABASE_ANON_KEY } })).json();
  if (!Array.isArray(live)) throw new Error(JSON.stringify(live));
  const { sql, report } = plan(live);
  writeFileSync(new URL("../supabase/actualizar-drive.sql", import.meta.url),
    ["-- Generado por scripts/catalogo-drive.mjs desde el Word de Drive. Solo diferencias; idempotente.", "begin;", ...sql, "commit;", ""].join("\n"));
  console.log(report.join("\n"));
  console.log(`\n${sql.length} cambios -> supabase/actualizar-drive.sql`);
}
