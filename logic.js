/* Lógica pura de Dögker (sin DOM). La usan app.js, scripts/seed.mjs y tests/logic.test.cjs.
   Los parsers de descripción (tallas, presentaciones) solo se usan para migrar catalogo.json a Supabase. */
(function (root) {
  const DEPTS = [
    { slug: "peluches", name: "Peluches", cols: ["Peluches Dispensador", "Peluches Alargados", "Peluches Lisos", "Peluches Coloridos", "Peluches Pequeños", "Peluches Criaturas", "Otros peluches"] },
    { slug: "gatos", name: "Arena y gatos", cols: ["Arena", "Areneras", "Collares para Gato"] },
    { slug: "paseo", name: "Paseo", cols: ["Arneses", "Collares & Correas Perros", "Transportadores", "Portabolsas"] },
    { slug: "juguetes", name: "Juguetes", cols: ["Juguetes", "Juguetes en TPR", "Lazos"] },
    { slug: "cuidado", name: "Cuidado", cols: ["Cuidado del Peludito", "Cepillos"] },
    { slug: "comederos", name: "Comederos", cols: ["Comederos & Bebederos", "Premios & Alimentación"] },
  ];

  // Productos sin colección en el catálogo de WhatsApp: se asignan por palabra clave del id.
  const RULES = [
    [/^arena-/, "Arena"], [/arenera|pala-filtradora|litter-box/, "Areneras"], [/collar-para-gat/, "Collares para Gato"],
    [/alargad/, "Peluches Alargados"], [/hunter/, "Peluches Lisos"], [/^peluche/, "Otros peluches"],
    [/arnes/, "Arneses"], [/transportador/, "Transportadores"], [/portabolsas/, "Portabolsas"], [/correa|collar/, "Collares & Correas Perros"],
    [/comedero|bebedero/, "Comederos & Bebederos"], [/lazo/, "Lazos"], [/tpr/, "Juguetes en TPR"], [/juguete/, "Juguetes"],
    [/cepillo|desenredador/, "Cepillos"], [/panal|toalla/, "Cuidado del Peludito"], [/hueso|dispensador-de-alimentos/, "Premios & Alimentación"],
  ];

  const norm = (s) => (s || "").toString().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const slugify = (s) => norm(s).replace(/&/g, "y").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const cop = (n) => n == null ? null : "$ " + Math.round(n).toLocaleString("es-CO").replace(/,/g, ".");

  function collectionOf(p) {
    if (/^arena-/.test(p.id)) return "Arena";
    if (p.colecciones && p.colecciones.length) return p.colecciones[0];
    for (const [re, c] of RULES) if (re.test(p.id)) return c;
    return "Otros";
  }
  const deptOf = (col) => DEPTS.find((d) => d.cols.includes(col)) || null;

  // "Arnés Honey - Rojo" o "Collar Kronox Azul" -> base + color. Colores compuestos ("Rosado-Azul") y "Rosado claro" incluidos.
  const HUE = "(?:rojo|roja|negro|negra|verde|azul|durazno|rosado|rosada|rosa|gris|amarillo|amarilla|morado|morada|naranja|camuflado|beige|fucsia|turquesa|blanco|blanca)(?: claro| oscuro)?";
  const TRAILING_HUE = new RegExp(`^(.*\\S)\\s+(${HUE}(?:-${HUE})?)$`, "i");
  function splitName(name) {
    const i = name.lastIndexOf(" - ");
    if (i > 0) return { base: name.slice(0, i).trim(), variant: name.slice(i + 3).trim() };
    const m = TRAILING_HUE.exec(name.trim());
    return m ? { base: m[1], variant: m[2] } : { base: name.trim(), variant: null };
  }

  // "Juguete Bowling M" o "Pelota grande Track" -> base sin la talla + talla (letras solo en mayúscula)
  const SIZES = ["XS", "S", "M", "L", "XL", "mediana", "grande", "gigante"]; // en orden de menor a mayor
  const SIZE_WORD = /(^|\s)(XS|S|M|L|XL|[Mm]ediana|[Gg]rande|[Gg]igante)(?=\s|$)/;
  function splitSize(base) {
    const m = SIZE_WORD.exec(base);
    if (!m) return { family: base, size: null };
    const size = m[2].length > 2 ? m[2].toLowerCase() : m[2];
    return { family: (base.slice(0, m.index) + base.slice(m.index + m[0].length)).trim(), size };
  }
  // Une en una sola familia los productos que existen en 2 o más tallas; el resto queda igual
  function mergeSizes(products) {
    const key = (p, f) => p._col + "|" + f.toLowerCase();
    const found = {};
    for (const p of products) { const { family, size } = splitSize(p._base); if (size) (found[key(p, family)] ||= new Set()).add(size); }
    for (const p of products) {
      const { family, size } = splitSize(p._base);
      if (size && found[key(p, family)].size > 1) { p._base = family; p._size = size; }
    }
    return products;
  }
  const sizeRank = (s) => SIZES.indexOf(s);

  // El panel edita nombre, talla y color por separado; se guardan juntos en products.name («Nombre Talla - Color»).
  function parseName(name) {
    const { base, variant } = splitName(name);
    const { family, size } = splitSize(base);
    return { base: family, size: size || "", color: variant || "" };
  }
  const composeName = ({ base, size, color }) => [base.trim(), size].filter(Boolean).join(" ") + (color.trim() ? " - " + color.trim() : "");

  // "Tallas: XS, S, L y XL Precios: XS: $48.200 S: $57.800" -> [{size:'XS',price:48200},...]
  function parseSizes(desc) {
    const m = /Precios?:\s*([\s\S]*)$/.exec(desc || "");
    if (!m) return [];
    const out = []; const re = /([A-Za-zÁÉÍÓÚáéíóúñ0-9]{1,12})\s*:\s*\$\s?([\d.]+)/g; let r;
    while ((r = re.exec(m[1]))) out.push({ size: r[1], price: Number(r[2].replace(/\./g, "")) });
    return out;
  }
  // "Presentaciones: Manzana 🍎 Durazno 🍑 Contenido: 2,4 kg" -> ['Manzana','Durazno']
  function parsePresentations(desc) {
    const m = /Presentaciones?:\s*([\s\S]*?)(?:Contenido|Dimensiones|Color|Tallas|$)/.exec(desc || "");
    return m ? (m[1].match(/[A-ZÁÉÍÓÚ][a-záéíóúñ]+/g) || []) : [];
  }
  function dimensions(desc) { const m = /Dimensiones?:\s*([^\n]+?)(?=\s*$|\s+[A-Z][a-z]+:)/.exec(desc || ""); return m ? m[1].trim() : null; }
  function cleanDesc(desc) { return (desc || "").replace(/\s*(Color|Tallas|Precios?|Dimensiones?|Presentaciones?|Contenido):[\s\S]*$/, "").trim(); }

  const SWATCH = { rojo: "#C62128", negro: "#232323", negra: "#232323", verde: "#3E7F4A", azul: "#2459A8", durazno: "#F2A27C", rosado: "#F08DB4", rosada: "#F08DB4", "rosado claro": "#F7BCD2", "rosado oscuro": "#D94C86", gris: "#9A9A9A", amarillo: "#F2C230", morado: "#7B3FA0", camuflado: "#6B6A3E", beige: "#D9C7A7", fucsia: "#D6247F", turquesa: "#2BB5B0", rosa: "#F08DB4", roja: "#C62128", amarilla: "#F2C230", morada: "#7B3FA0", naranja: "#EE7B22",
    blanco: "#F4F1EA", cafe: "#6F4A2F", crema: "#F3E6C4", dorado: "#D9B13B", plateado: "#BFC3C8", lila: "#B79AD6", vinotinto: "#6E1B2B", "azul claro": "#8CBFE8", "azul oscuro": "#17306B", "verde claro": "#9AD08A", "verde oscuro": "#1F5130", coral: "#F2766B", mostaza: "#BF8F12", menta: "#A6E3C7" };
  // Lista del panel: un nombre por color (SWATCH conserva además roja, negra, rosada… para los productos ya cargados).
  const COLORS = ["Amarillo", "Azul", "Azul claro", "Azul oscuro", "Beige", "Blanco", "Café", "Camuflado", "Coral", "Crema", "Dorado", "Durazno", "Fucsia", "Gris", "Lila", "Menta", "Morado", "Mostaza", "Naranja", "Negro", "Plateado", "Rojo", "Rosado", "Rosado claro", "Rosado oscuro", "Turquesa", "Verde", "Verde claro", "Verde oscuro", "Vinotinto"];
  const swatchOf = (v) => SWATCH[norm(v)] || null;

  const SYN = { gato: ["gato", "arena", "arenera", "minino"], perro: ["perro", "arnes", "correa", "collar"], cama: ["cama"], juguete: ["juguete", "lazo", "peluche", "tpr"], arena: ["arena", "tofu", "arenera"], comida: ["comedero", "bebedero", "premio", "dispensador"], paseo: ["arnes", "correa", "collar", "transportador", "portabolsas"] };
  function matches(p, q) {
    const hay = norm([p.nombre, p._col, p.descripcion].join(" "));
    return norm(q).split(/\s+/).filter(Boolean).every((t) => {
      const stem = t.replace(/(es|s)$/, "");
      const alts = SYN[stem] || [stem];
      return alts.some((a) => hay.includes(a));
    });
  }

  // Estimado de entrega en Bogotá/Soacha si el equipo confirma en el momento `date` (hora America/Bogota).
  function deliveryEstimate(date) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Bogota", weekday: "short", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(date).map((x) => [x.type, x.value]));
    const day = parts.weekday; const mins = (Number(parts.hour) % 24) * 60 + Number(parts.minute);
    if (day === "Sun") return { when: "el lunes", window: "11 a. m. y 1 p. m.", note: "Domingos y festivos coordinamos la entrega contigo por WhatsApp." };
    if (mins < 600) return { when: "hoy", window: "11 a. m. y 1 p. m." };
    if (mins < 780) return { when: "hoy", window: "1 p. m. y 4 p. m." };
    return { when: day === "Sat" ? "el lunes" : "mañana", window: "11 a. m. y 1 p. m." };
  }

  // api.whatsapp.com y no wa.me: la redirección de wa.me cambia los emojis por �
  function waMessage(lines, dest) {
    let sub = 0; const out = ["¡Hola, Dögker! 👋🐾 Quiero hacer este pedido:", ""];
    lines.forEach((l, i) => {
      const t = l.price != null ? l.price * l.qty : null; if (t != null) sub += t;
      out.push(`🛍️ ${i + 1}. ${l.name}${l.variant ? " — " + l.variant : ""}`);
      out.push(`   Ref: ${l.ref} · ${l.qty} × ${l.price != null ? cop(l.price) : "precio por confirmar"}${t != null ? " = " + cop(t) : ""}`);
    });
    out.push("", `💛 Subtotal: ${cop(sub)}`, `📍 Entrega: ${dest}`, "🚚 Envío: por confirmar según la zona", "", "🤝 Entiendo que es una solicitud pendiente de confirmación de disponibilidad y entrega.");
    // api.WA_NUMBER se lee al llamar: la tienda lo reemplaza por el número editado en el panel.
    return { text: out.join("\n"), url: `https://api.whatsapp.com/send?phone=${api.WA_NUMBER}&text=${encodeURIComponent(out.join("\n"))}`, subtotal: sub };
  }

  // Fotos propias del sitio (/imagenes/…) existen en WebP 1080 y miniatura 540; las subidas al bucket se usan tal cual.
  // ?v=: cambia la URL para que los navegadores no reusen un 404 guardado en caché (Vercel cachea /imagenes 30 días, incluso los 404).
  const pic = (url, small) => (/^\/imagenes\/[^?#]+\.(jpe?g|png|webp)$/i.test(url || "") ? url.replace(/\.(jpe?g|png|webp)$/i, small ? "-540.webp" : ".webp") + "?v=2" : url);

  const api = { pic, WA_NUMBER: "573125575932", DEPTS, norm, slugify, cop, collectionOf, deptOf, splitName, splitSize, mergeSizes, sizeRank, SIZES, SWATCH, COLORS, parseName, composeName, parseSizes, parsePresentations, dimensions, cleanDesc, swatchOf, matches, deliveryEstimate, waMessage };
  root.DK = api; // window.DK en el navegador, globalThis.DK en Node (tests y seed)
})(globalThis);
