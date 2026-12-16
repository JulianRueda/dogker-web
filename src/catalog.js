// Consulta del catálogo de la tienda, compartida por el navegador (app.js) y la compilación (vite.config.js, que la
// incrusta en index.html). Solo las columnas que usa la tienda y con orden fijo: así la copia incrustada y la consulta
// en vivo se pueden comparar texto contra texto.
// Fotos del hero: [colección, archivo] en este orden. La primera se precarga desde el HTML (LCP).
export const HERO_BANNERS = [["Peluches Dispensador", "/assets/hero-peluches-dispensador.webp"], ["Peluches Alargados", "/assets/hero-peluches-alargados.webp"], ["Areneras", "/assets/hero-areneras.webp"]];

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
