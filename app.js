/* Dögker — tienda: catálogo, fichas, Mi pedido y salida a WhatsApp. Datos y textos vienen de Supabase. */
import "./logic.js";
import { db as supabase } from "./src/db.js";
import { fetchCatalog, HERO_BANNERS } from "./src/catalog.js";
import { DEFAULTS } from "./content-defaults.js";
import { revealAll, flyToCart, pop, fade } from "./fx.js";

const DK = window.DK;
const { pic, slugify, cop, splitName, mergeSizes, sizeRank, cleanDesc, swatchOf, matches, deliveryEstimate, waMessage } = DK;

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => (s ?? "").toString().replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icon = (id, cls = "ic") => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const main = $("#main");
let P = [], BY = {}, GROUPS = {}, DEPTS = [];

/* ---------- textos editables (con respaldo al texto original) ---------- */
let TXT = { ...DEFAULTS };
const t = (k) => TXT[k] || DEFAULTS[k] || "";
const lines = (k) => t(k).split("\n").map((s) => s.trim()).filter(Boolean);
function paintStatic() {
  document.querySelectorAll("[data-c]").forEach((el) => (el.textContent = t(el.dataset.c)));
  $("#footWa").href = `https://wa.me/${t("whatsapp_number")}`;
  const ig = $("#footIg"); ig.href = `https://www.instagram.com/${t("instagram_user")}/`; ig.textContent = "@" + t("instagram_user");
  DK.WA_NUMBER = t("whatsapp_number");
  $("#footSocial").innerHTML = socials().map(([href, ic, name]) => `<a href="${esc(href)}" target="_blank" rel="noopener" aria-label="${name}" title="${name}">${icon(ic)}</a>`).join("");
}
// Redes con valor en el panel (TikTok y Facebook aparecen solo si el cliente las llena).
function socials() {
  const tk = t("tiktok_user").replace(/^@/, "").trim(), fb = t("facebook_url").trim();
  return [
    [`https://www.instagram.com/${t("instagram_user")}/`, "ig", "Instagram"],
    [`https://wa.me/${t("whatsapp_number")}`, "wa", "WhatsApp"],
    tk && [`https://www.tiktok.com/@${tk}`, "tiktok", "TikTok"],
    /^https?:\/\//.test(fb) && [fb, "fb", "Facebook"],
  ].filter(Boolean);
}
paintStatic();
if (location.hash.startsWith("#/")) history.replaceState(null, "", location.hash.slice(1)); // enlaces viejos (/#/p/...) pasan a la URL normal
if (location.pathname.startsWith("/c/")) history.replaceState(null, "", "/catalogo/" + location.pathname.slice(3) + location.search); // enlaces viejos /c/... (también los que venían con #)
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado: el pedido vive solo en memoria */ } },
};
let cart = store.get("dogker-pedido", []);
let dest = store.get("dogker-destino", "Bogotá");

const byOrder = (a, b) => (a.display_order ?? 0) - (b.display_order ?? 0);

// Fila de Supabase -> forma que usa la tienda.
function toProduct(row, catById) {
  const col = catById[row.category_id];
  const top = col && col.parent_id ? catById[col.parent_id] : col;
  const variants = [...(row.product_variants || [])].sort(byOrder).map((v) => ({
    size: v.size_label || "", price: v.sale_price ?? v.price, old: v.sale_price != null ? v.price : null, inStock: v.in_stock,
  }));
  const images = [...(row.product_images || [])].sort(byOrder).map((i) => i.image_url);
  const { base, variant } = splitName(row.name);
  return {
    id: row.slug, nombre: row.name, descripcion: row.description || "", dim: row.dimensions || null,
    imagen: images[0] || "/assets/logo-dogker.png", imagenes: images, variants, vLabel: row.variant_label || "Talla", featured: row.is_featured,
    _col: col?.name || "Otros", _dept: top ? DEPTS.find((d) => d.slug === top.slug) : null, _base: base, _variant: variant,
    _estado: variants.some((v) => v.inStock) ? "habilitado" : "agotado",
  };
}

// Pinta primero con la copia del catálogo incrustada al compilar (#seed, sin esperar a Supabase) y después consulta
// Supabase: si algo cambió desde la última publicación, vuelve a pintar con los datos al día.
async function boot() {
  wireChrome(); renderCartCount();
  let shown = "";
  const seed = $("#seed");
  if (seed) try { const data = JSON.parse(seed.textContent); applyCatalog(data); shown = JSON.stringify(data); route(); } catch (e) { console.error(e); }
  try {
    if (!supabase) throw new Error("Falta configurar VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY en .env");
    const fresh = await fetchCatalog(supabase);
    if (JSON.stringify(fresh) === shown) return; // la copia incrustada sigue al día
    applyCatalog(fresh); route(Boolean(shown));
    renderCartCount(); if ($("#drawer").classList.contains("open")) renderDrawer();
  } catch (e) {
    console.error(e);
    if (shown) return; // sin conexión a Supabase la tienda sigue con la copia incrustada
    main.innerHTML = `<div class="wrap section"><div class="empty"><h2>Ups, no pudimos cargar el catálogo</h2><p class="muted">Algo no cargó bien de nuestro lado. Intenta de nuevo en un momento o escríbenos por WhatsApp y te ayudamos.</p><button class="btn btn--primary" onclick="location.reload()">Reintentar</button></div></div>`;
  }
}

function applyCatalog({ cats, prods, txt }) {
  TXT = { ...DEFAULTS }; for (const r of txt) if (r.content_value?.trim()) TXT[r.section_key] = r.content_value;
  paintStatic();
  const catList = [...cats].sort(byOrder); const catById = Object.fromEntries(catList.map((c) => [c.id, c]));
  DEPTS = catList.filter((c) => !c.parent_id).map((d) => ({ slug: d.slug, name: d.name, image: d.image_url, cols: catList.filter((c) => c.parent_id === d.id).map((c) => c.name) }));
  P = mergeSizes(prods.map((r) => toProduct(r, catById))); BY = {}; GROUPS = {};
  P.forEach((p) => { BY[p.id] = p; (GROUPS[groupKey(p)] ||= []).push(p); });
  $("#mainNav").innerHTML = `<a href="/">Inicio</a>
    <div class="dd"><button class="dd__btn" id="prodBtn" aria-expanded="false" aria-controls="prodMenu">Productos<svg class="ic" aria-hidden="true"><use href="#i-chev"/></svg></button>
      <div class="dd__menu" id="prodMenu"><a href="/catalogo/todo"><b>Ver todo</b></a>${DEPTS.map((d) => `<a href="/catalogo/${d.slug}">${esc(d.name)}</a>`).join("")}</div></div>
    <a href="/dogker-en-casa">Dögker en Casa</a>
    <a href="/conocenos">Conócenos</a>
    <a href="/contacto">Contáctanos</a>`;
  const btn = $("#prodBtn"), dd = btn.parentElement;
  const setDd = (o) => { btn.setAttribute("aria-expanded", o); dd.classList.toggle("open", o); };
  const byMouse = (e) => e.pointerType === "mouse" && innerWidth >= 1024; // en móvil y teclado sigue siendo con clic
  dd.onpointerenter = (e) => byMouse(e) && setDd(true);
  dd.onpointerleave = (e) => byMouse(e) && setDd(false);
  btn.onclick = (e) => { e.stopPropagation(); setDd(byMouse(e) || !dd.classList.contains("open")); };
  $("#footCats").innerHTML = DEPTS.map((d) => `<li><a href="/catalogo/${d.slug}">${esc(d.name)}</a></li>`).join("");
}

/* ---------- precios ---------- */
const findVariant = (p, size) => p.variants.find((v) => v.size === size) || null;
const priceFor = (p, size) => (findVariant(p, size) || p.variants.find((v) => v.inStock) || p.variants[0])?.price ?? null;
const showSizes = (p) => p.variants.length > 1 || (p.variants.length === 1 && p.variants[0].size);
function priceLabel(p) {
  const priced = p.variants.filter((v) => v.price != null);
  if (!priced.length) return "Pregúntanos el precio";
  const min = priced.reduce((a, b) => (b.price < a.price ? b : a));
  const desde = new Set(priced.map((v) => v.price)).size > 1;
  return `${min.old && !desde ? `<span class="old">${cop(min.old)}</span>` : ""}${desde ? "Desde " : ""}${cop(min.price)}`;
}

/* ---------- helpers ---------- */
const hrefOf = (k) => esc(t(k).replace(/^#?\/c\//, "/catalogo/").replace(/^#\//, "/")); // enlaces editables guardados con el formato viejo (#/c/...)
const srcset = (u) => (pic(u, 1) !== u ? `srcset="${esc(pic(u, 1))} 540w, ${esc(pic(u))} 1080w"` : ""); // solo fotos propias tienen miniatura
const groupKey = (p) => p._col + "|" + p._base.toLowerCase(); // el panel mezcla "Doble Altura" y "doble altura"
const groupOf = (p) => GROUPS[groupKey(p)] || [p];
function card(p) {
  const g = groupOf(p); const agot = p._estado === "agotado";
  const opts = g.length > 1
    ? `<span class="swatches">${[...new Set(g.map((x) => x._variant).filter(Boolean))].slice(0, 5).map((v) => `<i style="background:${swatchOf(v) || "#ddd"}"></i>`).join("")}</span> ${g.length} opciones`
    : esc(p.dim || (p.variants.length > 1 ? `Varias opciones de ${p.vLabel.toLowerCase()}` : "Talla única"));
  const quick = p.variants.length > 1 || g.length > 1;
  return `<article class="card">
    <a class="card__media" href="/p/${p.id}" tabindex="-1" aria-hidden="true"><img loading="lazy" decoding="async" src="${esc(pic(p.imagen, 1))}" ${srcset(p.imagen)} sizes="(min-width:1200px) 25vw, (min-width:768px) 33vw, 50vw" alt="" width="540" height="600" ${agot ? 'style="opacity:.5"' : ""}>
      ${agot ? '<span class="badge badge--ink">Agotado temporalmente</span>' : p.variants.some((v) => !v.inStock) ? '<span class="badge badge--ivory">Algunas tallas agotadas</span>' : ""}</a>
    <div><div class="card__cat">${esc(p._col)}</div>
      <a class="card__name" href="/p/${p.id}">${esc(g.length > 1 ? p._base : p.nombre)}</a>
      <div class="card__meta">${opts}</div></div>
    <div class="card__row"><span class="price">${priceLabel({ variants: g.flatMap((x) => x.variants) })}</span>
      ${agot ? `<a class="chip" style="position:relative;z-index:1" href="${consultUrl(p)}" target="_blank" rel="noopener">${icon("wa")}Pregúntanos</a>`
        : `<button class="add" data-add="${p.id}" ${quick ? 'data-pick="1"' : ""} aria-label="${quick ? "Elegir opciones de" : "Agregar a Mi pedido"} ${esc(p.nombre)}">${icon(quick ? "arrow" : "plus")}</button>`}</div>
  </article>`;
}
const consultUrl = (p) => `https://api.whatsapp.com/send?phone=${DK.WA_NUMBER}&text=${encodeURIComponent("¡Hola, Dögker! 👋🐾 ¿Me cuentan cuándo vuelve a estar disponible este producto?\n\n🛍️ " + p.nombre)}`;
const groupsFirst = (list) => { const seen = new Set(); return list.filter((p) => { const k = groupKey(p); if (seen.has(k)) return false; seen.add(k); return true; }); };

/* ---------- router ---------- */
function route(keepScroll) { // keepScroll: repintado con datos nuevos, sin mover al visitante
  const params = new URLSearchParams(location.search);
  const seg = location.pathname.split("/").filter(Boolean);
  const here = "/" + seg.slice(0, 2).join("/");
  document.querySelectorAll(".nav a").forEach((a) => { if (a.getAttribute("href") === here) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  $("#prodBtn")?.classList.toggle("on", seg[0] === "catalogo" || seg[0] === "p");
  closeMenus();
  if (seg[0] === "catalogo") renderCatalog(seg[1] || "todo", params);
  else if (seg[0] === "p" && BY[seg[1]]) renderProduct(BY[seg[1]]);
  else if (seg[0] === "buscar") renderCatalog("todo", params);
  else if (seg[0] === "info") renderInfo(seg[1]);
  else if (seg[0] === "contacto") renderContact();
  else if (seg[0] === "dogker-en-casa") renderEnCasa();
  else if (seg[0] === "conocenos") renderConocenos();
  else renderHome();
  revealAll(main);
  const y = store.get("dogker-scroll", {})[where()] || 0;
  if (!keepScroll) requestAnimationFrame(() => window.scrollTo(0, seg[0] === "p" ? 0 : y));
  document.documentElement.style.setProperty("--hh", $(".header").offsetHeight + "px");
}
// Transición suave entre páginas donde el navegador la soporta.
const where = () => location.pathname + location.search;
const render = () => P.length && (document.startViewTransition ? document.startViewTransition(route).ready.catch(() => {}) : route()); // navegar rápido salta la transición anterior: no es error
function nav(url) { if (url !== where()) { history.pushState(null, "", url); render(); } }
addEventListener("popstate", render);
history.scrollRestoration = "manual"; // route() devuelve cada página a su posición
let scrollT; addEventListener("scroll", () => { clearTimeout(scrollT); scrollT = setTimeout(() => { const s = store.get("dogker-scroll", {}); s[where()] = scrollY; store.set("dogker-scroll", s); }, 150); }, { passive: true });

/* ---------- pages ---------- */
function renderHome() {
  document.title = "Dögker · Productos premium para tu mascota";
  const feat = P.filter((p) => p.featured);
  // Hero: una foto grupal por colección, enlazada a su categoría, y el texto fijo debajo.
  // El "Desde" ignora las palas sueltas de Areneras: es un accesorio, no una arenera.
  const banners = HERO_BANNERS.map(([col, src], i) => {
    const d = DEPTS.find((x) => x.cols.includes(col));
    const price = priceLabel({ variants: P.filter((p) => p._col === col && !p.nombre.startsWith("Pala ")).flatMap((p) => p.variants) });
    return { label: col, html: `<a class="hero__banner" href="/catalogo/${d ? `${d.slug}?col=${slugify(col)}` : "todo"}"><img src="${src}" alt="${esc(col)}" width="1672" height="941" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}><span class="hero__tag"><small>Categoría</small><span>${esc(col)}</span><b>${price}</b></span></a>` };
  });
  const arena = BY[t("arena_product_ref")];
  const paseo = groupsFirst(P.filter((p) => p._dept?.slug === "paseo")).slice(0, 4);
  const d = deliveryEstimate(new Date());
  main.innerHTML = `
  <section class="hero${homeShown ? " hero--enter" : ""}"><div class="hero__in">
    <figure class="reveal hero__fig" style="margin:0" aria-roledescription="carrusel" aria-label="Categorías destacadas">
      <div class="hero__art">${banners.map(({ html }, i) => `<div class="hero__slide" ${i ? 'aria-hidden="true" inert' : 'aria-current="true"'}>${html}</div>`).join("")}</div>
      <div class="hero__dots" role="group" aria-label="Elegir colección">${banners.map(({ label }, i) => `<button data-slide="${i}" aria-label="${esc(label)}" aria-pressed="${!i}"></button>`).join("")}</div></figure>
    <div class="reveal hero__text">
      <span class="eyebrow">${esc(t("hero_eyebrow"))}</span>
      <h1>${esc(t("hero_title")).split(" ").map((w, i) => `<span class="w" style="--i:${i}">${w}</span>`).join(" ")}</h1>
      <p>${esc(t("hero_subtitle"))}</p>
      <div class="hero__cta"><a class="btn btn--primary" href="${hrefOf("hero_cta_primary_link")}">${esc(t("hero_cta_primary_text"))}</a><a class="btn btn--secondary" href="${esc(t("hero_cta_secondary_link"))}">${esc(t("hero_cta_secondary_text"))}</a></div>
    </div>
    </div></section>

  <section class="section section--tight wrap"><div class="section__head"><h2>${esc(t("categories_title"))}</h2><a class="more" href="/catalogo/todo">Ver todo${icon("arrow")}</a></div>
    ${catSlider()}</section>

  ${feat.length ? `<section class="section wrap" style="padding-top:40px"><div class="section__head"><div><div class="eyebrow">${esc(t("featured_eyebrow"))}</div><h2>${esc(t("featured_title"))}</h2></div>
    <a class="btn btn--secondary" href="${hrefOf("featured_button_link")}">${esc(t("featured_button_text"))}</a></div>
    <div class="grid">${groupsFirst(feat).map(card).join("")}</div></section>` : ""}

  ${arena ? `<section class="arena"><div class="wrap arena__in">
    <a class="arena__img" href="/p/${arena.id}"><img loading="lazy" decoding="async" src="${esc(pic(arena.imagen))}" ${srcset(arena.imagen)} sizes="(min-width:1024px) 50vw, 100vw" alt="${esc(arena.nombre)}" width="1080" height="1080"></a>
    <div><span class="badge badge--ivory">${esc(t("arena_badge"))}</span>
      <h2 style="margin-top:16px">${esc(arena.nombre)}</h2>
      <ul>${lines("arena_bullets").map((b) => `<li>${icon("check")}${esc(b)}</li>`).join("")}</ul>
      <div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap"><span class="price">${priceLabel(arena)}</span><a class="btn btn--ivory" href="/p/${arena.id}">${esc(t("arena_cta"))}</a></div>
      <p class="small" style="opacity:.85;margin-top:16px">${esc(t("arena_note"))}</p></div></div></section>` : ""}

  ${paseo.length ? `<section class="section wrap"><div class="section__head"><h2>${esc(t("paseo_title"))}</h2><a class="more" href="/catalogo/paseo">Ver paseo${icon("arrow")}</a></div>
    <div class="grid">${paseo.map(card).join("")}</div></section>` : ""}

  <section class="section wrap" id="como-pedir"><div class="section__head"><h2>${esc(t("steps_title"))}</h2></div>
    ${stepsBlock()}
    ${deliveryBlock(d)}
  </section>`;
  startCatSlider();
  startHeroSlider();
  homeShown = true;
}
// En la primera carga el hero aparece de una vez (Speed Index); la entrada animada queda para cuando se vuelve al inicio.
let homeShown = false;

// Todas las categorías (menú + colecciones con productos) en una cinta infinita: la lista va dos veces y se desplaza -50%.
function catSlider() {
  const items = DEPTS.flatMap((d) => [{ name: d.name, href: `/catalogo/${d.slug}`, img: d.image },
    ...d.cols.map((c) => { const p = P.find((x) => x._col === c); return p && c !== d.name && { name: c.replace(/^Peluches /, ""), href: `/catalogo/${d.slug}?col=${slugify(c)}`, img: p.imagen }; }).filter(Boolean)]);
  const html = (hidden) => items.map((x) => `<a href="${x.href}" ${hidden ? 'aria-hidden="true" tabindex="-1"' : ""}><div class="disc">${x.img ? `<img loading="lazy" decoding="async" src="${esc(pic(x.img, 1))}" alt="" width="96" height="96">` : ""}</div>${esc(x.name)}</a>`).join("");
  return `<div class="cats-wrap"><button class="cats-nav cats-nav--prev" data-cats="-1" aria-label="Categorías anteriores">${icon("chev")}</button>
    <div class="cats-slider" id="catsSlider" role="region" aria-label="Categorías"><div class="cats">${html(false)}${html(true)}</div></div>
    <button class="cats-nav" data-cats="1" aria-label="Más categorías">${icon("chev")}</button></div>`;
}

// Carrusel del hero: cambia de foto cada 4 s con un fundido; se pausa con el mouse encima o con la pestaña oculta.
let heroTimer = 0;
function startHeroSlider() {
  clearInterval(heroTimer);
  const slides = [...document.querySelectorAll(".hero__slide")], dots = [...document.querySelectorAll("[data-slide]")];
  if (slides.length < 2) return;
  let cur = 0, hover = false;
  const show = (i) => {
    cur = (i + slides.length) % slides.length;
    slides.forEach((s, k) => { const on = k === cur; s.toggleAttribute("aria-current", on); s.setAttribute("aria-hidden", !on); s.inert = !on; });
    dots.forEach((d, k) => d.setAttribute("aria-pressed", k === cur));
  };
  dots.forEach((d) => (d.onclick = () => show(+d.dataset.slide)));
  const fig = $(".hero__fig");
  fig.addEventListener("pointerenter", () => (hover = true)); fig.addEventListener("pointerleave", () => (hover = false));
  fig.addEventListener("focusin", () => (hover = true)); fig.addEventListener("focusout", () => (hover = false));
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; // sin cambio automático, solo con los puntos
  const start = () => {
    clearInterval(heroTimer);
    heroTimer = setInterval(() => {
      if (!fig.isConnected) return clearInterval(heroTimer);
      if (!hover && !document.hidden) show(cur + 1);
    }, 4000);
  };
  heroStart = start;
  if (heroStarted) start();
}
// El carrusel no cambia solo hasta que el visitante interactúa (o pasan 10 s): la pantalla inicial queda quieta mientras carga (Speed Index).
let heroStarted = false, heroStart = null;
const HERO_EVENTS = ["pointermove", "pointerdown", "scroll", "keydown", "touchstart"];
function heroGo() { if (heroStarted) return; heroStarted = true; HERO_EVENTS.forEach((e) => removeEventListener(e, heroGo)); heroStart?.(); }
HERO_EVENTS.forEach((e) => addEventListener(e, heroGo, { passive: true }));
setTimeout(heroGo, 10000);

// Cinta con scroll real (así cargan las fotos diferidas y se puede deslizar con el dedo). Bucle: al pasar la mitad, vuelve -mitad.
let catsRAF = 0;
function startCatSlider() {
  cancelAnimationFrame(catsRAF);
  const el = $("#catsSlider"); if (!el) return;
  const half = () => el.scrollWidth / 2;
  // Salto de bucle solo en los bordes reales: cualquier posición intermedia se ve igual porque el contenido va duplicado.
  const wrap = () => { if (el.scrollLeft >= el.scrollWidth - el.clientWidth - 1) el.scrollLeft -= half(); else if (el.scrollLeft <= 0) el.scrollLeft += half(); };
  let pausedUntil = 0, hover = false, pos = el.scrollLeft = 1, visible = false;
  // solo se mueve mientras se ve: fuera de pantalla no genera trabajo de layout (Speed Index, batería)
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(el);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pause = (ms) => (pausedUntil = performance.now() + ms);
  el.addEventListener("pointerenter", () => (hover = true)); el.addEventListener("pointerleave", () => (hover = false));
  el.addEventListener("focusin", () => pause(8000));
  el.addEventListener("touchstart", () => pause(4000), { passive: true });
  el.addEventListener("scroll", () => { wrap(); if (performance.now() < pausedUntil || hover) pos = el.scrollLeft; }, { passive: true });
  document.querySelectorAll("[data-cats]").forEach((b) => (b.onclick = () => {
    pause(4000);
    const step = el.clientWidth * 0.8 * +b.dataset.cats;
    if (step < 0 && el.scrollLeft + step <= 0) el.scrollLeft += half(); // hay "espacio" atrás antes del salto suave
    el.scrollBy({ left: step, behavior: still ? "auto" : "smooth" });
  }));
  const tick = () => {
    if (!el.isConnected) return;
    // pos lleva decimales: el navegador redondea scrollLeft y leerlo de vuelta dejaría la cinta quieta
    if (visible && !still && !hover && performance.now() > pausedUntil) { pos += 0.4; if (pos >= el.scrollWidth - el.clientWidth - 1) pos -= half(); el.scrollLeft = pos; }
    catsRAF = requestAnimationFrame(tick);
  };
  catsRAF = requestAnimationFrame(tick);
}

// Los 3 pasos de "Así de fácil es pedir" (home y página Cómo pedir).
const stepsBlock = () => `<div class="steps">
  ${[1, 2, 3].map((n) => `<div class="step"><b>${n}</b><h3>${esc(t(`step${n}_title`))}</h3><p class="muted">${esc(t(`step${n}_text`))}</p></div>`).join("")}
</div>`;

// Franjas de entrega local; la que aplica en este momento se marca con "Ahora" (domingo: ninguna).
// "11 a. m." nunca se parte en dos líneas (espacios duros)
const SLOTS = [["Confirmado hasta las 10 a. m.", "11 a. m. – 1 p. m.", "El mismo día"], ["Entre 10 a. m. y 1 p. m.", "1 p. m. – 4 p. m.", "El mismo día"], ["Desde la 1 p. m.", "11 a. m. – 1 p. m.", "Siguiente día de reparto"]]
  .map((s) => s.map((x) => x.replace(/(\d+) ([ap])\. m\./g, "$1 $2. m.")));
function deliveryBlock(d) {
  const now = d.note ? -1 : d.when === "hoy" ? (d.window.startsWith("11") ? 0 : 1) : 2;
  return `<div class="delivery">
    <div class="d1"><div class="dl__head"><span class="dl__ic">${icon("clock")}</span><div><h3>Bogotá y Soacha</h3><span>Lunes a sábado</span></div></div>
      <div class="slots">${SLOTS.map(([when, win, day], i) => `<div class="slot${i === now ? " slot--now" : ""}">
        ${i === now ? '<span class="badge">Ahora</span>' : ""}<span class="slot__if">${when}</span><b class="slot__win">${win}</b><span class="slot__day">${day}</span></div>`).join("")}</div>
      <p class="eta">${icon("check")}<span>Si confirmamos tu pedido ahora, llegaría <b>${d.when}</b> entre ${d.window}</span></p>
      <p class="small muted" style="margin:0">Los horarios cuentan desde la confirmación por WhatsApp (hora de Bogotá). ${d.note || "Domingos y festivos coordinamos contigo."}</p></div>
    <div class="d2"><div class="dl__head"><span class="dl__ic">${icon("truck")}</span><div><h3>Envíos nacionales</h3><span>Todo el país</span></div></div>
      <div class="stat"><b>2–3</b><span><strong>días calendario</strong><br>Ciudades principales</span></div>
      <div class="stat"><b>4–6</b><span><strong>días calendario</strong><br>Ciudades aledañas</span></div>
      <p class="small muted" style="margin:auto 0 0">Coordinamos la entrega contigo.</p></div></div>`;
}

function renderCatalog(slug, params) {
  const dept = DEPTS.find((d) => d.slug === slug);
  const q = params.get("q") || ""; const col = params.get("col") || ""; const orden = params.get("orden") || "destacados";
  let list = P.filter((p) => !dept || p._dept?.slug === slug);
  const cols = dept ? dept.cols.filter((c) => list.some((p) => p._col === c)) : [...new Set(P.map((p) => p._col))];
  if (col) list = list.filter((p) => slugify(p._col) === col);
  if (q) list = list.filter((p) => matches(p, q));
  const price = (p) => Math.min(...p.variants.map((v) => v.price ?? Infinity));
  if (orden === "menor") list = [...list].sort((a, b) => price(a) - price(b));
  if (orden === "mayor") list = [...list].sort((a, b) => (price(b) === Infinity ? -1 : price(b)) - (price(a) === Infinity ? -1 : price(a)));
  const items = groupsFirst(list);
  const title = q ? `Resultados para “${esc(q)}”` : dept ? esc(dept.name) : "Todo el catálogo";
  document.title = `${q ? "Buscar" : dept ? dept.name : "Catálogo"} · Dögker`;
  const link = (o) => { const p = new URLSearchParams({ ...(q && { q }), ...(o.col ?? col ? { col: o.col ?? col } : {}), ...((o.orden ?? orden) !== "destacados" && { orden: o.orden ?? orden }) }); return `/${q && !dept ? "buscar" : "catalogo/" + slug}${p.toString() ? "?" + p : ""}`; };
  main.innerHTML = `
  <div class="wrap"><nav class="crumbs" aria-label="Ruta"><a href="/">Inicio</a>${icon("chev")}<span>${title}</span></nav>
    <div class="section__head" style="margin-bottom:20px"><div><h1 style="font-size:clamp(2.4rem,5vw,4rem)">${title}</h1>
      <p class="muted" style="margin:6px 0 0">${items.length} ${items.length === 1 ? "producto" : "productos"}</p></div>
      <button class="chip" data-share="${location.href}">${icon("share")}Compartir</button></div></div>
  <div class="toolbar"><div class="wrap">
    <form class="search" id="searchForm" role="search"><svg class="ic" aria-hidden="true"><use href="#i-search"/></svg>
      <label class="sr" for="q">Buscar productos</label><input id="q" type="search" placeholder="Buscar productos" autocomplete="off"></form>
    <div class="scroller" role="group" aria-label="Filtrar por colección">
      <a class="chip" href="${link({ col: "" })}" aria-current="${!col}">Todos</a>
      ${cols.map((c) => `<a class="chip" href="${link({ col: slugify(c) })}" aria-current="${col === slugify(c)}">${esc(c.replace(/^Peluches /, ""))}</a>`).join("")}
    </div>
    <label class="sr" for="orden">Ordenar</label>
    <select class="select" id="orden"><option value="destacados">Destacados</option><option value="menor">Menor precio</option><option value="mayor">Mayor precio</option></select>
  </div></div>
  <div class="wrap">${items.length ? `<div class="grid">${items.map(card).join("")}</div>`
    : `<div class="empty"><h2>No encontramos productos</h2><p class="muted">Prueba con otra palabra o escríbenos y te ayudamos a encontrarlo.</p><a class="btn btn--primary" href="https://wa.me/${DK.WA_NUMBER}" target="_blank" rel="noopener">${icon("wa")}Preguntar por WhatsApp</a></div>`}</div>`;
  const sel = $("#orden"); sel.value = orden; sel.onchange = () => nav(link({ orden: sel.value }));
  $("#q").value = q || "";
  $("#searchForm").onsubmit = (e) => { e.preventDefault(); const v = $("#q").value.trim(); nav(v ? "/buscar?q=" + encodeURIComponent(v) : "/catalogo/todo"); };
}

// Galería de la ficha: flechas, teclado (← →) y deslizar con el dedo, también con la foto ampliada.
let galleryStep = null;
function swipe(el) {
  let x0 = null;
  el.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
  el.addEventListener("touchend", (e) => { const dx = e.changedTouches[0].clientX - x0; if (x0 != null && Math.abs(dx) > 40) galleryStep?.(dx < 0 ? 1 : -1); x0 = null; });
}

function renderProduct(p) {
  const g = groupOf(p); const agot = p._estado === "agotado";
  let size = (p.variants.find((v) => v.inStock) || p.variants[0])?.size ?? ""; let qty = 1;
  const sizes = [...new Set(g.map((x) => x._size).filter(Boolean))].sort((a, b) => sizeRank(a) - sizeRank(b));
  const colors = p._size ? g.filter((x) => x._size === p._size) : g;
  // al cambiar de talla se conserva el color si existe; si no, el primero disponible
  const ofSize = (s) => { const list = g.filter((x) => x._size === s); return list.find((x) => x._variant === p._variant) || list.find((x) => x._estado !== "agotado") || list[0]; };
  document.title = `${p.nombre} · Dögker`;
  const d = deliveryEstimate(new Date());
  main.innerHTML = `
  <div class="wrap"><nav class="crumbs" aria-label="Ruta"><a href="/">Inicio</a>${icon("chev")}${p._dept ? `<a href="/catalogo/${p._dept.slug}">${esc(p._dept.name)}</a>${icon("chev")}` : ""}<a href="/catalogo/${p._dept?.slug || "todo"}?col=${slugify(p._col)}">${esc(p._col)}</a></nav>
  <div class="pdp">
    <div class="pdp__gallery">
      <div class="pdp__main"><img id="mainImg" src="${esc(pic(p.imagen))}" ${srcset(p.imagen)} sizes="(min-width:1024px) 55vw, 100vw" alt="${esc(p.nombre)}" width="1080" height="1080">
        <button class="pdp__zoom" id="zoomBtn">${icon("zoom")}Ampliar</button>
        ${p.imagenes.length > 1 ? `<button class="cats-nav pdp__nav cats-nav--prev" data-step="-1" aria-label="Foto anterior">${icon("chev")}</button><button class="cats-nav pdp__nav" data-step="1" aria-label="Foto siguiente">${icon("chev")}</button><span class="pdp__count" id="imgCount" aria-live="polite">1 / ${p.imagenes.length}</span>` : ""}</div>
      ${p.imagenes.length > 1 ? `<div class="thumbs" role="group" aria-label="Fotos">${p.imagenes.map((src, i) => `<button aria-pressed="${i === 0}" data-img="${i}" aria-label="Foto ${i + 1}"><img src="${esc(pic(src, 1))}" alt="" loading="lazy" width="76" height="76"></button>`).join("")}</div>` : ""}
    </div>
    <div>
      <span class="badge ${agot ? "badge--ink" : "badge--ivory"}">${agot ? "Agotado temporalmente" : esc(p._col)}</span>${!agot && p.variants.some((v) => !v.inStock) ? ' <span class="badge badge--ivory">Algunas tallas agotadas</span>' : ""}
      <h1 style="margin:12px 0 10px">${esc(g.length > 1 ? p._base : p.nombre)}</h1>
      <div class="pdp__price" id="price"></div>
      <p class="small muted" style="margin:4px 0 0">Ref. ${esc(p.id)}${p.dim ? " · " + esc(p.dim) : ""}</p>
      <p class="desc" style="margin-top:18px">${esc(cleanDesc(p.descripcion))}</p>
      ${sizes.length > 1 ? `<div class="opt"><div class="opt__label">Talla: <b>${esc(p._size)}</b></div><div class="opt__choices">${sizes.map((s) => { const x = ofSize(s); const price = priceFor(x, ""); return `<a class="chip" href="/p/${x.id}" aria-current="${s === p._size}">${esc(s)}${price != null ? " · " + cop(price) : ""}</a>`; }).join("")}</div></div>` : ""}
      ${colors.length > 1 ? `<div class="opt"><div class="opt__label">${colors.every((x) => !x._variant || x._variant.split("-").every(swatchOf)) ? "Color" : "Diseño"}: <b>${esc(p._variant || "Original")}</b></div><div class="opt__choices">${colors.map((x) => `<a class="chip" href="/p/${x.id}" aria-current="${x.id === p.id}">${swatchOf(x._variant) ? `<i style="width:14px;height:14px;border-radius:99px;background:${swatchOf(x._variant)}"></i>` : ""}${esc(x._variant || "Original")}</a>`).join("")}</div></div>` : ""}
      ${showSizes(p) ? `<div class="opt"><div class="opt__label">${esc(p.vLabel)}: <b id="sizeLbl">${esc(size)}</b></div><div class="opt__choices">${p.variants.map((s) => `<button class="chip" data-size="${esc(s.size)}" aria-pressed="${s.size === size}" ${s.inStock ? "" : 'disabled title="Agotado"'}>${esc(s.size)}${s.inStock ? (s.price != null ? " · " + cop(s.price) : "") : " · Agotada"}</button>`).join("")}</div></div>` : ""}
      ${agot ? `<a class="btn btn--primary btn--block" href="${consultUrl(p)}" target="_blank" rel="noopener">${icon("wa")}Pregúntanos cuándo llega</a>`
        : `<div class="buy"><div class="stepper" aria-label="Cantidad"><button id="qMinus" aria-label="Quitar uno">${icon("minus")}</button><span id="qty" aria-live="polite">1</span><button id="qPlus" aria-label="Agregar uno">${icon("plus")}</button></div>
        <button class="btn btn--primary" id="addBtn">Agregar a Mi pedido</button></div>`}
      <div class="note">${icon("wa")}Confirmaremos disponibilidad y entrega contigo por WhatsApp.</div>
      <div class="box"><div class="row">${icon("clock")}<div><b>Bogotá y Soacha</b><br><span class="muted">Si confirmamos tu pedido ahora, llegaría ${d.when} entre ${d.window}.</span></div></div>
        <div class="row">${icon("truck")}<div><b>Resto del país</b><br><span class="muted">2–3 días calendario a ciudades principales · 4–6 a ciudades aledañas.</span></div></div>
        <span class="muted">Estimado: depende de la hora en que confirmemos tu pedido (hora de Bogotá).</span></div>
      <details style="margin-top:20px"><summary>Entregas y envíos</summary><p class="muted small">Coordinamos cada entrega por WhatsApp. El costo del envío depende de la zona y te lo confirmamos antes del pago.</p></details>
      <div class="share">Compartir:
        <a target="_blank" rel="noopener" href="https://api.whatsapp.com/send?text=${encodeURIComponent("🐾 " + p.nombre + " en Dögker 👉 " + location.href)}">${icon("wa")}WhatsApp</a>
        <button data-share="${location.href}">${icon("share")}Copiar enlace</button></div>
    </div></div></div>
  <section class="section" style="background:var(--ivory-soft)"><div class="wrap"><div class="section__head"><h2>También te puede gustar</h2></div>
    <div class="grid">${groupsFirst(P.filter((x) => x._col === p._col && groupKey(x) !== groupKey(p)).concat(P.filter((x) => x._dept === p._dept && x._col !== p._col))).slice(0, 4).map(card).join("")}</div></div></section>`;

  let img = 0;
  const paint = () => {
    const v = findVariant(p, size) || p.variants[0]; const pr = v?.price ?? null;
    $("#price").innerHTML = pr != null ? `${cop(pr)}${v.old ? `<span class="old">${cop(v.old)}</span>` : ""}` : "Precio por confirmar";
    const b = $("#addBtn"); if (b) { b.textContent = `Agregar a Mi pedido${pr != null ? " · " + cop(pr * qty) : ""}`; b.disabled = v ? !v.inStock : false; }
  };
  paint();
  main.querySelectorAll("[data-size]").forEach((b) => b.onclick = () => { size = b.dataset.size; main.querySelectorAll("[data-size]").forEach((x) => x.setAttribute("aria-pressed", x === b)); $("#sizeLbl").textContent = size; paint(); });
  const n = p.imagenes.length;
  const show = (i) => {
    if (n < 2) return;
    img = (i + n) % n; const m = $("#mainImg"); m.removeAttribute("srcset"); m.src = pic(p.imagenes[img]); fade(m);
    main.querySelectorAll("[data-img]").forEach((x) => x.setAttribute("aria-pressed", +x.dataset.img === img));
    main.querySelector(`[data-img="${img}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    $("#imgCount").textContent = `${img + 1} / ${n}`;
    if ($("#zoom").open) $("#zoomImg").src = pic(p.imagenes[img]);
  };
  main.querySelectorAll("[data-img]").forEach((b) => b.onclick = () => show(+b.dataset.img));
  main.querySelectorAll("[data-step]").forEach((b) => b.onclick = () => show(img + +b.dataset.step));
  document.querySelectorAll("[data-zstep]").forEach((b) => { b.hidden = n < 2; b.onclick = () => show(img + +b.dataset.zstep); });
  galleryStep = (d) => show(img + d);
  swipe($(".pdp__main"));
  if ($("#qPlus")) { $("#qPlus").onclick = () => { qty = Math.min(99, qty + 1); $("#qty").textContent = qty; pop($("#qty")); paint(); }; $("#qMinus").onclick = () => { qty = Math.max(1, qty - 1); $("#qty").textContent = qty; pop($("#qty")); paint(); }; $("#addBtn").onclick = () => addToCart(p, size, qty, $("#mainImg")); }
  $("#zoomBtn").onclick = () => { $("#zoomImg").src = pic(p.imagenes[img] || p.imagen); $("#zoomImg").alt = p.nombre; $("#zoom").showModal(); };
}

// Texto editable con formato mínimo: "## " título, "- " viñeta, cualquier otra línea = párrafo.
function rich(k) {
  let html = "", list = false;
  for (const l of lines(k)) {
    const item = l.startsWith("- ");
    if (list && !item) { html += "</ul>"; list = false; }
    if (item) { if (!list) { html += "<ul>"; list = true; } html += `<li>${esc(l.slice(2))}</li>`; }
    else if (l.startsWith("## ")) html += `<h2>${esc(l.slice(3))}</h2>`;
    else html += `<p>${esc(l)}</p>`;
  }
  return html + (list ? "</ul>" : "");
}

const LEGAL_PAGES = [["terminos", "Términos y condiciones"], ["pqrs", "PQRS, garantías y devoluciones"], ["envios", "Políticas de envío"], ["privacidad", "Privacidad de datos"]];
function renderInfo(page) {
  // Los textos legales por defecto (~40 KB) se descargan solo al abrir una página legal.
  if (["terminos", "pqrs", "envios", "privacidad", "politicas"].includes(page) && !("page_terminos" in DEFAULTS)) {
    main.innerHTML = `<div class="wrap section"><p class="muted">Cargando…</p></div>`;
    import("./legal-texts.js").then(({ LEGAL }) => { Object.assign(DEFAULTS, LEGAL); if (location.pathname.includes(page)) renderInfo(page); });
    return;
  }
  const pages = {
    "como-pedir": ["Cómo pedir", stepsBlock() + deliveryBlock(deliveryEstimate(new Date()))],
    entregas: ["Entregas y envíos", deliveryBlock(deliveryEstimate(new Date()))],
    envios: ["Políticas de envío", deliveryBlock(deliveryEstimate(new Date())) + rich("page_envios")],
    terminos: ["Términos y condiciones", rich("page_terminos")],
    pqrs: ["PQRS, garantías y devoluciones", rich("page_pqrs") + `<p><a class="btn btn--primary" href="/contacto">${icon("wa")}Envíanos tu PQRS</a></p>`],
    privacidad: ["Privacidad de datos", rich("page_privacidad")],
  };
  pages.politicas = pages.terminos; // enlace antiguo
  const [title, html] = pages[page] || pages["como-pedir"];
  const legal = LEGAL_PAGES.some(([s]) => s === page);
  document.title = title + " · Dögker";
  main.innerHTML = `<div class="wrap section"><nav class="crumbs" aria-label="Ruta"><a href="/">Inicio</a>${icon("chev")}<span>${title}</span></nav>
    <h1 style="font-size:clamp(2.4rem,5vw,4rem);margin-bottom:24px">${title}</h1>
    ${legal ? `<div class="scroller" style="margin-bottom:28px">${LEGAL_PAGES.map(([s, n]) => `<a class="chip" href="/info/${s}" aria-current="${s === page}">${n}</a>`).join("")}</div>` : ""}
    <div class="${legal ? "legal" : ""}">${html}</div></div>`; // Cómo pedir y Entregas usan el ancho completo, como en el home
}

// Página propia; sus estilos y código se descargan al abrirla.
function renderEnCasa() {
  document.title = "Dögker en Casa · Dögker";
  if ($("#enCasa")) return; // repintado con datos nuevos: no borrar lo que la persona ya escribió
  main.innerHTML = `<div id="enCasa"></div>`;
  const host = $("#enCasa");
  import("./src/en-casa/page.js").then(({ default: mount }) => { if (host.isConnected) mount(host); });
}

// Conócenos: texto de marca (Dogker_Conocenos_contenido_para_web); los destinos de los botones son rutas internas.
function renderConocenos() {
  document.title = "Conócenos · Dögker";
  const how = [["Con calidad en los detalles", "Damos protagonismo a lo que hace útil cada producto: sus materiales, acabados, medidas y funciones. Compartimos información clara para ayudarte a elegir de acuerdo con las necesidades de tu mascota."], ["Con atención cercana", "Escuchamos lo que buscas y te acompañamos durante tu solicitud. Desde la elección de un producto hasta la coordinación de un servicio, buscamos que tengas claridad sobre lo que recibirás y cómo continuar."], ["Con respeto por su rutina", "Cada peludito tiene su forma de jugar, descansar y relacionarse. En Dögker en casa acordamos el acompañamiento con su familia para cuidar esos hábitos en un entorno que le resulta familiar."], ["Con comunicación clara", "Revisamos contigo la disponibilidad y los detalles antes de confirmar un pedido o una reserva. Queremos construir confianza a través de una atención amable, información comprensible y acuerdos claros."]];
  const values = [["Cercanía", "Escuchar a cada familia y hablar con claridad, calidez y respeto. Queremos que sientas que hay personas dispuestas a acompañarte detrás de cada conversación."], ["Calidad y funcionalidad", "Dar importancia a los detalles que aportan valor al día a día de las mascotas. Buscamos que nuestros productos y servicios respondan a necesidades concretas de cuidado."], ["Confianza", "Construir relaciones a través de información clara, atención responsable y acuerdos que nos permitan cuidar cada pedido y cada servicio."], ["Respeto por los peluditos", "Reconocer que cada mascota tiene necesidades y hábitos propios. Su bienestar orienta la forma en que nos comunicamos y acompañamos a sus familias."]];
  main.innerHTML = `
  <section class="cn-hero"><div class="wrap cn-hero__in">
    <div class="cn-hero__text"><span class="eyebrow-pill">Conócenos</span>
      <h1>¿Y si tu mascota pudiera escoger?</h1>
      <p>Productos premium para el juego, el paseo y el cuidado de tu mascota. Calidad en cada detalle y atención cercana en cada pedido.</p></div>
    <div class="cn-art" aria-hidden="true"><span class="cn-arch"></span><img class="cn-art__dog" src="/en-casa/personajes/dogki.webp" alt="" width="600" height="900"><img class="cn-art__cat" src="/en-casa/personajes/gatito.webp" alt="" width="600" height="900"></div>
  </div></section>

  <section class="section wrap cn-split"><h2>Quiénes somos</h2>
    <div class="cn-big"><p>Somos Dögker, una marca colombiana dedicada al bienestar de las mascotas y a la tranquilidad de quienes las cuidan. Ofrecemos productos y accesorios funcionales, confiables y de calidad, junto con servicios de cuidado en el hogar que acompañan las necesidades de cada familia.</p>
    <p class="muted">Creemos que los peluditos son una parte esencial de la vida en casa. Por eso, construimos una marca cercana, alegre y respetuosa, que combina el cariño por los animales con la seriedad que merece su cuidado.</p></div></section>

  <section class="wrap cn-do"><h2 class="cn-h2">Qué hacemos</h2>
    <div class="cn-do__grid">
      <article class="cn-card"><img src="/assets/conocenos-productos.webp" alt="" width="1672" height="941" loading="lazy"><div><h3>Productos para su día a día</h3><p>Reunimos productos y accesorios para el juego, el paseo y el cuidado de las mascotas. Queremos que cada elección responda a una necesidad real y que puedas conocer sus materiales, detalles y características antes de decidir.</p></div></article>
      <article class="cn-card cn-card--red"><img src="/en-casa/dog-at-home.jpg" alt="" width="1600" height="2133" loading="lazy"><div><h3>Dögker en casa</h3><p>Acompañamos a tu peludito en su propio hogar con visitas, compañía por horas y noches programadas. Coordinamos el cuidado según su rutina y el servicio acordado, y confirmamos contigo la cobertura, la disponibilidad y los detalles de la reserva por WhatsApp.</p></div></article>
    </div></section>

  <section class="cn-how"><div class="wrap section"><h2 class="cn-h2">Cómo lo hacemos</h2>
    <div class="cn-how__grid">${how.map(([h, p], i) => `<article class="cn-tile"><b>0${i + 1}</b><h3>${h}</h3><p>${p}</p></article>`).join("")}</div></div></section>

  <section class="cn-vm"><div class="wrap cn-vm__in">
    <article><span class="cn-kicker">Nuestra misión</span><p>Mejorar la calidad de vida de las mascotas y la tranquilidad de sus cuidadores, ofreciendo productos funcionales, confiables y de calidad, junto con servicios de cuidado en el hogar que respondan a las necesidades de cada familia.</p></article>
    <article><span class="cn-kicker">Nuestra visión</span><p>Convertirnos en una marca referente a nivel nacional en el cuidado integral de las mascotas, reconocida por su cercanía, innovación y compromiso con su bienestar. Queremos consolidarnos como un aliado confiable para las familias que consideran a sus peluditos una parte esencial de su hogar.</p></article>
  </div></section>

  <section class="section wrap cn-values"><h2 class="cn-h2">Lo que nos mueve</h2>
    <ul>${values.map(([h, p]) => `<li><h3>${h}</h3><p>${p}</p></li>`).join("")}</ul></section>

  <section class="cn-essence"><div class="wrap cn-essence__in">
    <div class="cn-logo"><img src="/assets/logo-dogker.png" alt="Logotipo de Dögker" width="1600" height="670" loading="lazy"></div>
    <div><h2>Nuestra esencia</h2>
      <p>Nuestra identidad nace de una forma cálida y alegre de entender el cuidado. El logotipo de Dögker, ilustrado a mano e inspirado en la silueta y la personalidad de un perro salchicha, expresa cercanía, autenticidad y cariño por los peluditos.</p>
      <p class="muted">Esa personalidad también está en nuestra forma de acompañarte: una marca amigable y juguetona, con la claridad y el respeto que merece el bienestar animal.</p></div></div></section>

  <section class="section wrap cn-close"><h2>Conoce lo que tenemos para tu peludito</h2>
    <p class="muted">Explora nuestros productos o descubre cómo podemos acompañarlo en casa. Estamos para ayudarte a encontrar una opción que se ajuste a sus necesidades.</p>
    <div class="cn-close__cta"><a class="btn btn--primary" href="/catalogo/todo">Ver productos</a><a class="btn btn--secondary" href="/dogker-en-casa">Conocer Dögker en casa</a></div>
    <img class="cn-close__img" src="/assets/conocenos-juguetes.webp" alt="" width="1672" height="941" loading="lazy"></section>`;
  revealAll(main, ".cn-split>*, .cn-h2, .cn-card, .cn-tile, .cn-vm article, .cn-values li, .cn-essence__in>*, .cn-close>*");
}

function renderContact() {
  document.title = "Contáctanos · Dögker";
  const email = t("contact_email").trim();
  main.innerHTML = `<div class="wrap section"><nav class="crumbs" aria-label="Ruta"><a href="/">Inicio</a>${icon("chev")}<span>Contáctanos</span></nav>
    <div class="contact">
      <div><h1 style="font-size:clamp(2.4rem,5vw,4rem)">${esc(t("contact_title"))}</h1>
        <p class="muted" style="font-size:18px;max-width:520px">${esc(t("contact_text"))}</p>
        <ul class="contact__list">
          <li>${icon("wa")}<div><b>WhatsApp</b><br><a href="https://wa.me/${esc(t("whatsapp_number"))}" target="_blank" rel="noopener">${esc(t("whatsapp_display"))}</a></div></li>
          <li>${icon("ig")}<div><b>Instagram</b><br><a href="https://www.instagram.com/${esc(t("instagram_user"))}/" target="_blank" rel="noopener">@${esc(t("instagram_user"))}</a></div></li>
          ${socials().filter(([, ic]) => ic === "tiktok" || ic === "fb").map(([href, ic, name]) => `<li>${icon(ic)}<div><b>${name}</b><br><a href="${esc(href)}" target="_blank" rel="noopener">${name === "TikTok" ? "@" + esc(t("tiktok_user").replace(/^@/, "")) : "Síguenos"}</a></div></li>`).join("")}
          ${email ? `<li>${icon("mail")}<div><b>Correo</b><br><a href="mailto:${esc(email)}">${esc(email)}</a></div></li>` : ""}
          <li>${icon("clock")}<div><b>Horario</b><br>${esc(t("contact_hours"))}<br><span class="muted">${esc(t("contact_city"))}</span></div></li>
        </ul></div>
      <form class="contact__form" id="cform">
        <h2 style="font-size:28px">Escríbenos</h2>
        <p class="muted small" style="margin:0">Tu mensaje se abre en WhatsApp listo para enviar. No guardamos tus datos en este formulario.</p>
        <label class="cf"><span>Tu nombre</span><input id="cname" required maxlength="80" autocomplete="name"></label>
        <label class="cf"><span>Motivo</span><select id="ctype"><option>Consulta sobre un producto</option><option>Mi pedido</option><option>Petición</option><option>Queja</option><option>Reclamo o garantía</option><option>Sugerencia</option></select></label>
        <label class="cf"><span>Mensaje</span><textarea id="cmsg" required rows="5" maxlength="1000"></textarea></label>
        <button class="btn btn--primary btn--block">${icon("wa")}Enviar por WhatsApp</button>
        <p class="small muted" style="margin:0">Consulta nuestras <a href="/info/pqrs">PQRS</a> y la <a href="/info/privacidad">política de privacidad</a>.</p>
      </form>
    </div></div>`;
  $("#cform").onsubmit = (e) => {
    e.preventDefault();
    const text = `¡Hola, Dögker! 👋🐾 Soy ${$("#cname").value.trim()}.\n📌 Motivo: ${$("#ctype").value}\n\n💬 ${$("#cmsg").value.trim()}`;
    window.open(`https://api.whatsapp.com/send?phone=${DK.WA_NUMBER}&text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };
}

/* ---------- Mi pedido ---------- */
const keyOf = (id, size) => [id, size || ""].join("|");
function addToCart(p, size, qty, fromImg) {
  const k = keyOf(p.id, size); const ex = cart.find((l) => l.key === k);
  const price = priceFor(p, size);
  if (ex) ex.qty = Math.min(99, ex.qty + qty); else cart.push({ key: k, id: p.id, size: size || null, qty, price });
  saveCart(); showToast(p, qty); flyToCart(fromImg, $("#cartBtn"), $("#cartCount"));
}
function saveCart() { store.set("dogker-pedido", cart); renderCartCount(); if ($("#drawer").classList.contains("open")) renderDrawer(); }
function renderCartCount() { $("#cartCount").textContent = cart.reduce((s, l) => s + l.qty, 0); }
let toastT;
function showToast(p, qty) {
  const el = $("#toast");
  el.innerHTML = `<img src="${esc(pic(p.imagen, 1))}" alt=""><div><b style="display:flex;gap:6px;align-items:center">${icon("check")}Agregado a Mi pedido</b><span class="small" style="color:var(--ivory)">${esc(p.nombre)} · ${qty} u.</span></div><button id="toastOpen">Ver pedido</button>`;
  el.classList.add("show"); $("#toastOpen").onclick = openDrawer;
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), 4000);
}
function openDrawer() { renderDrawer(); const body = $("#drawerBody"); body.classList.add("enter"); setTimeout(() => body.classList.remove("enter"), 900); $("#backdrop").hidden = false; const d = $("#drawer"); d.classList.add("open"); d.setAttribute("aria-hidden", "false"); $("#closeDrawer").focus(); $("#toast").classList.remove("show"); }
function closeDrawer() { $("#backdrop").hidden = true; const d = $("#drawer"); d.classList.remove("open"); d.setAttribute("aria-hidden", "true"); $("#cartBtn").focus(); }

// Una línea está agotada si el producto o la talla elegida ya no están disponibles.
const lineAgot = (p, l) => p._estado === "agotado" || (l.size ? findVariant(p, l.size)?.inStock === false : false);
function renderDrawer() {
  const rows = cart.map((l) => { const p = BY[l.id]; const now = p ? priceFor(p, l.size) : null; return { ...l, p, now, changed: p && now !== l.price, gone: !p || (l.size && !findVariant(p, l.size)), agot: p && lineAgot(p, l) }; });
  const issues = rows.filter((l) => l.changed || l.gone || l.agot);
  const valid = rows.filter((l) => !l.gone && !l.agot);
  $("#drawerCount").textContent = `${valid.reduce((s, l) => s + l.qty, 0)} u.`;
  if (!rows.length) { $("#drawerBody").innerHTML = `<div class="empty" style="margin-top:24px"><h3>Tu pedido está vacío</h3><p class="muted">Agrega productos y continúa por WhatsApp cuando estés listo.</p><button class="btn btn--primary" onclick="document.getElementById('closeDrawer').click();history.pushState(null,'','/c/todo');dispatchEvent(new PopStateEvent('popstate'))">Ver productos</button></div>`; $("#drawerFoot").innerHTML = ""; return; }
  $("#drawerBody").innerHTML = (issues.length ? `<div class="alert">${icon("alert")}<div><b>Actualizamos tu pedido</b><br>${issues.map((l) => l.gone ? `${esc(l.p?.nombre || l.id)}${l.size ? " (" + esc(l.size) + ")" : ""} ya no está disponible en la tienda.` : l.agot ? `${esc(l.p.nombre)} está agotado temporalmente y no se incluirá.` : `${esc(l.p.nombre)}: el precio cambió de ${cop(l.price) || "—"} a ${cop(l.now) || "por confirmar"}.`).join("<br>")}<br><button class="chip" id="ackBtn" style="margin-top:8px">Revisé los cambios</button></div></div>` : "")
    + rows.map((l, i) => `<div class="line ${l.gone || l.agot ? "na" : ""}" style="--i:${i}">
      <img src="${esc(pic(l.p?.imagen || "", 1))}" alt="" loading="lazy">
      <div><div class="line__top"><span>${esc(l.p?.nombre || l.id)}</span><button class="icon-btn" style="width:36px;height:36px" data-del="${i}" aria-label="Quitar ${esc(l.p?.nombre || "")}">${icon("trash")}</button></div>
        <div class="line__var">${[l.size && `${esc(l.p?.vLabel || "Talla")}: ${esc(l.size)}`, "Ref. " + esc(l.id)].filter(Boolean).join(" · ")}</div>
        <div class="line__bot">${l.gone || l.agot ? `<span class="badge badge--ink">${l.gone ? "No disponible" : "Agotado temporalmente"}</span>` : `<div class="stepper"><button data-dec="${i}" aria-label="Quitar uno">${icon("minus")}</button><span>${l.qty}</span><button data-inc="${i}" aria-label="Agregar uno">${icon("plus")}</button></div>`}
          <div style="text-align:right"><b>${l.now != null ? cop(l.now * l.qty) : "Por confirmar"}</b><br><span class="small muted">${l.changed && l.price != null ? `<span class="old">${cop(l.price)}</span>` : ""}${l.now != null ? cop(l.now) + " c/u" : ""}</span></div></div></div></div>`).join("");
  const msg = waMessage(valid.map((l) => ({ name: l.p.nombre, variant: l.size ? `${l.p.vLabel} ${l.size}` : "", ref: l.id, qty: l.qty, price: l.now })), dest);
  const blocked = rows.some((l) => l.changed);
  $("#drawerFoot").innerHTML = `
    <div class="dest" role="group" aria-label="Destino">Entrega en: ${["Bogotá", "Soacha", "Otra ciudad"].map((x) => `<button class="chip" data-dest="${x}" aria-pressed="${dest === x}">${x}</button>`).join("")}</div>
    <div class="sum"><span>Subtotal</span><span>${cop(msg.subtotal)}</span></div>
    <div class="sum muted"><span>Envío ${dest === "Otra ciudad" ? "nacional" : dest}</span><span>${dest === "Otra ciudad" ? "Se cotiza por WhatsApp" : "Según tarifa de zona"}</span></div>
    <div class="sum total"><span>Total estimado</span><span>${cop(msg.subtotal)} + envío</span></div>
    <div class="note small">${icon("wa")}Confirmaremos disponibilidad y entrega contigo por WhatsApp.</div>
    <a class="btn btn--primary btn--block" id="waBtn" href="${msg.url}" target="_blank" rel="noopener" ${blocked || !valid.length ? 'aria-disabled="true" style="opacity:.45;pointer-events:none"' : ""}>${icon("wa")}Continuar por WhatsApp</a>
    <p class="small muted" style="margin:0">${blocked ? "Revisa los cambios de precio para continuar." : `Se abrirá WhatsApp con tu pedido listo para enviar al ${esc(t("whatsapp_display"))}.`}</p>`;
  $("#drawerBody").querySelectorAll("[data-del]").forEach((b) => b.onclick = () => { cart.splice(+b.dataset.del, 1); saveCart(); });
  $("#drawerBody").querySelectorAll("[data-inc]").forEach((b) => b.onclick = () => { cart[+b.dataset.inc].qty = Math.min(99, cart[+b.dataset.inc].qty + 1); saveCart(); });
  $("#drawerBody").querySelectorAll("[data-dec]").forEach((b) => b.onclick = () => { const l = cart[+b.dataset.dec]; l.qty > 1 ? l.qty-- : cart.splice(+b.dataset.dec, 1); saveCart(); });
  $("#drawerFoot").querySelectorAll("[data-dest]").forEach((b) => b.onclick = () => { dest = b.dataset.dest; store.set("dogker-destino", dest); renderDrawer(); });
  const ack = $("#ackBtn"); if (ack) ack.onclick = () => {
    cart = cart.filter((l) => { const p = BY[l.id]; return p && (!l.size || findVariant(p, l.size)) && !lineAgot(p, l); }).map((l) => ({ ...l, price: priceFor(BY[l.id], l.size) }));
    saveCart();
  };
}

/* ---------- chrome ---------- */
function closeMenus() {
  $("#mainNav").classList.remove("open"); $("#menuBtn").setAttribute("aria-expanded", "false");
  const b = $("#prodBtn"); if (b) { b.setAttribute("aria-expanded", "false"); b.parentElement.classList.remove("open"); }
}
function wireChrome() {
  document.addEventListener("click", (e) => { if (!e.target.closest(".dd")) { const b = $("#prodBtn"); if (b && innerWidth >= 1024) { b.setAttribute("aria-expanded", "false"); b.parentElement.classList.remove("open"); } } });
  addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenus(); });
  matchMedia("(min-width:1024px)").addEventListener("change", closeMenus); // menú móvil abierto al pasar a escritorio
  $("#cartBtn").onclick = openDrawer; $("#closeDrawer").onclick = closeDrawer; $("#backdrop").onclick = closeDrawer;
  addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#drawer").classList.contains("open")) closeDrawer(); });
  $("#menuBtn").onclick = () => { const n = $("#mainNav"); const o = n.classList.toggle("open"); $("#menuBtn").setAttribute("aria-expanded", o); };
  $("#zoomClose").onclick = () => $("#zoom").close();
  swipe($("#zoom"));
  addEventListener("keydown", (e) => { if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && $("#mainImg") && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) galleryStep?.(e.key === "ArrowRight" ? 1 : -1); });
  document.addEventListener("click", (e) => {
    const l = e.target.closest('a[href^="/"]'); // enlace interno: cambia de página sin recargar (Ctrl/clic central abre pestaña normal)
    if (l && !l.target && l.origin === location.origin && !/^\/(admin|assets|imagenes|fonts)/.test(l.pathname) && e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) { e.preventDefault(); nav(l.pathname + l.search); return; }
    const a = e.target.closest("[data-add]");
    if (a) { e.preventDefault(); const p = BY[a.dataset.add]; if (a.dataset.pick) nav("/p/" + p.id); else addToCart(p, p.variants[0]?.size || "", 1, a.closest(".card")?.querySelector(".card__media img")); return; }
    const s = e.target.closest("[data-share]");
    if (s) { const url = s.dataset.share; (navigator.share ? navigator.share({ title: document.title, url }) : navigator.clipboard?.writeText(url))?.catch?.(() => {}); }
  });
  addEventListener("storage", (e) => { if (e.key === "dogker-pedido") { cart = store.get("dogker-pedido", []); renderCartCount(); } });
}

boot();
