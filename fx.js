/* Dögker — micro interacciones: aparición al hacer scroll, hero que sigue al mouse, botones magnéticos y foto que vuela a Mi pedido.
   Todo respeta prefers-reduced-motion y los efectos de mouse solo corren con puntero fino (no en táctil). */
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine = matchMedia("(hover: hover) and (pointer: fine)");

// Reinicia una animación CSS de un solo disparo (contador del pedido, cantidad).
export function pop(el) {
  if (!el) return;
  el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
}

// Lo nuevo del <main> entra al hacer scroll; los hermanos de una misma grilla entran escalonados.
const io = "IntersectionObserver" in window && new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
}), { rootMargin: "0px 0px -8% 0px" });
const REVEAL = ".section__head, .grid > *, .step, .delivery > div, .arena__in > *, .cats-wrap, .contact__form, .contact__list li";
export function revealAll(root, selector = REVEAL) {
  if (!io) return;
  root.querySelectorAll(selector).forEach((el) => {
    el.classList.add("rv");
    el.style.setProperty("--d", ([...el.parentNode.children].indexOf(el) % 4) * 70 + "ms");
    io.observe(el);
  });
}

// Inclinación suave del hero siguiendo el mouse (las fotos pequeñas y la etiqueta se mueven en paralaje vía --px/--py).
export function tilt(el) {
  if (!el || !fine.matches || still()) return;
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--px", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    el.style.setProperty("--py", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  });
  el.addEventListener("pointerleave", () => { el.style.removeProperty("--px"); el.style.removeProperty("--py"); });
}

// Botones magnéticos: el botón se acerca un poco al cursor y vuelve al salir.
// scope: document, o el shadow root de una página (desde fuera sus botones no se ven)
export function magnetic(scope, selector) {
  let mag = null;
  const release = () => { if (mag) mag.style.translate = ""; mag = null; };
  scope.addEventListener("pointermove", (e) => {
    const b = fine.matches && !still() ? e.target.closest?.(selector) : null;
    if (mag !== b) release();
    mag = b; if (!b) return;
    const r = b.getBoundingClientRect();
    b.style.translate = `${((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * 0.3).toFixed(1)}px`;
  }, { passive: true });
  scope.addEventListener("pointerleave", release);
}
magnetic(document, ".btn:not(.btn--block), .cart-btn");

// Sombra del header solo cuando hay scroll.
const header = document.querySelector(".header");
addEventListener("scroll", () => header.classList.toggle("scrolled", scrollY > 8), { passive: true });

// La foto del producto vuela en arco hasta Mi pedido y el contador rebota al llegar.
export function flyToCart(img, target, count) {
  const a = img?.getBoundingClientRect();
  if (!a?.width || still() || !img.animate) return pop(count);
  const b = target.getBoundingClientRect();
  // caja recortada con la foto adentro, para que conserve el zoom/recorte que tiene en la tarjeta
  const ghost = document.createElement("div"), pic = img.cloneNode();
  ghost.className = "fly"; pic.removeAttribute("style"); pic.alt = ""; pic.style.transform = getComputedStyle(img).transform;
  ghost.append(pic);
  Object.assign(ghost.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px" });
  document.body.append(ghost);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  ghost.animate([
    { transform: "none", opacity: 1, borderRadius: "20px" },
    { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 80}px) scale(.45)`, opacity: 1, borderRadius: "40%", offset: 0.45 },
    { transform: `translate(${dx}px, ${dy}px) scale(.06)`, opacity: 0.4, borderRadius: "50%" },
  ], { duration: 750, easing: "cubic-bezier(.65,0,.35,1)" }).onfinish = () => { ghost.remove(); pop(count); pop(target); };
}

// Fundido corto al cambiar la foto de la galería.
export function fade(el) {
  if (!still()) el?.animate?.([{ opacity: 0.25, transform: "scale(1.02)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: "cubic-bezier(.16,1,.3,1)" });
}
