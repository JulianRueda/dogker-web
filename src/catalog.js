// Consulta del catálogo de la tienda, compartida por el navegador (app.js) y la compilación (vite.config.js, que la
// incrusta en index.html). Solo las columnas que usa la tienda y con orden fijo: así la copia incrustada y la consulta
// en vivo se pueden comparar texto contra texto.
// Diapositivas del hero: [etiqueta, colección] en este orden.
export const HERO_SLIDES = [["Producto novedoso", "Peluches Dispensador"], ["Producto insignia", "Arena"], ["Peluches alargados", "Peluches Alargados"]];

// Foto grande de la primera diapositiva, para precargarla desde el HTML (LCP). Mismo orden que renderHome en app.js:
// el producto del hero primero, luego los disponibles. Si alguna vez no coincide, solo se pierde la precarga.
export function heroImage({ cats, prods, txt }, defaults) {
  const col = cats.find((c) => c.name === HERO_SLIDES[0][1]);
  const ref = txt.find((r) => r.section_key === "hero_product_ref")?.content_value?.trim() || defaults.hero_product_ref;
  const hero = prods.find((p) => p.slug === ref) || prods.find((p) => p.is_featured) || prods[0];
  const rank = (p) => (p === hero ? 0 : 1) + (p.product_variants.some((v) => v.in_stock) ? 0 : 2);
  const first = prods.filter((p) => p.category_id === col?.id).sort((a, b) => rank(a) - rank(b))[0];
  return first?.product_images[0]?.image_url || null;
}

export async function fetchCatalog(db) {
  const nested = (q) => q.order("display_order", { referencedTable: "product_images" }).order("display_order", { referencedTable: "product_variants" });
  const [cats, prods, txt] = await Promise.all([
    db.from("categories").select("id, name, slug, parent_id, image_url, display_order").order("display_order").order("name"),
    nested(db.from("products").select("slug, name, description, dimensions, category_id, variant_label, is_featured, display_order, product_images(image_url, display_order), product_variants(price, sale_price, size_label, in_stock, display_order)").eq("is_active", true).order("display_order").order("slug")),
    db.from("site_content").select("section_key, content_value").order("section_key"),
  ]);
  // Los textos son opcionales (la tienda usa los de respaldo); categorías y productos no.
  if (cats.error || prods.error) throw cats.error || prods.error;
  return { cats: cats.data, prods: prods.data, txt: txt.error ? [] : txt.data };
}
