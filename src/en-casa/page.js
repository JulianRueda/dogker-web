// Portado de la propuesta "Dogker en Casa": mismo comportamiento, dentro de un shadow root para no mezclar estilos con la tienda.
import "./plan.js";
import { revealAll, tilt, magnetic } from "../../fx.js";
import html from "./page.html?raw";
import css from "./styles.css?inline";

export default function mount(host) {
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${css}</style>${html}`;
  // las anclas internas no pueden tocar location.hash: es el router de la tienda
  root.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a) { e.preventDefault(); root.getElementById(a.getAttribute("href").slice(1))?.scrollIntoView({ behavior: "smooth" }); }
  });
  planner(root);
  characters(root);
  // mismas micro interacciones del home
  revealAll(root, ".section-head, .service-card, .how-steps li, .steps article, .team-person, .faq-list details");
  tilt(root.querySelector(".hero-image"));
  magnetic(root, ".button:not(.full)");
}

// AAAA-MM-DD de hoy + n días
const isoDay = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); };

function planner(root) {
  const $ = id => root.getElementById(id);
  const money = value => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(value);
  const dateLabel = value => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value + 'T12:00:00Z'));
  const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const first = isoDay(1);
  const block = (service = 'visit60', start = first, end = start, time = '10:00') => ({ service, start, end, time });
  let blocks = [block()];
  let latest = null;
  function rangeText(line) {
    if (line.service.id === 'night') return dateLabel(line.start) + ', 7:00 p. m. — ' + dateLabel(line.end) + ', 7:00 a. m.';
    const range = line.start === line.end ? dateLabel(line.start) : dateLabel(line.start) + ' — ' + dateLabel(line.end) + ' (cada día)';
    return range + ' · ' + line.time;
  }
  function renderBlocks() {
    $('blocks').innerHTML = blocks.map((entry, index) => {
      const isNight = entry.service === 'night';
      return `<section class="block" aria-labelledby="block-title-${index}"><div class="block-head"><h3 id="block-title-${index}">Acompañamiento ${index + 1}</h3>${blocks.length > 1 ? `<button type="button" class="remove-block" data-remove="${index}" aria-label="Quitar acompañamiento ${index + 1}">Quitar</button>` : ''}</div><div class="block-fields"><label class="service-field" for="service-${index}">Modalidad<select id="service-${index}" data-index="${index}" data-field="service">${DogkerPlan.SERVICES.map(service => `<option value="${service.id}"${service.id === entry.service ? ' selected' : ''}>${service.label}</option>`).join('')}</select></label><label for="start-${index}">${isNight ? 'Fecha de entrada' : 'Primera fecha'}<input id="start-${index}" type="date" min="${isoDay(0)}" max="2030-12-31" value="${escape(entry.start)}" data-index="${index}" data-field="start"></label><label for="end-${index}">${isNight ? 'Fecha de salida (7 a. m.)' : 'Última fecha, incluida'}<input id="end-${index}" type="date" min="${isoDay(0)}" max="2030-12-31" value="${escape(entry.end)}" data-index="${index}" data-field="end"></label>${isNight ? '' : `<label for="time-${index}">Hora de inicio<input id="time-${index}" type="time" value="${escape(entry.time)}" data-index="${index}" data-field="time"></label>`}</div><p class="block-note">${isNight ? 'Cada noche va de 7:00 p. m. a 7:00 a. m. La fecha de salida no añade otra noche. Incluye descanso del cuidador.' : 'El tiempo incluye el ingreso y comienza con el aviso en tiempo real desde portería o el punto acordado. Máximo 2 visitas al día. Puedes pedir una videollamada durante la visita.'}</p></section>`;
    }).join('');
    updateQuote();
  }
  function updateQuote() {
    latest = DogkerPlan.calculate(blocks);
    if (blocks.some(b => b.start && b.start < isoDay(0))) latest = { ...latest, valid: false, errors: [...latest.errors, 'Elige fechas a partir de hoy.'] };
    $('plan-error').hidden = latest.valid;
    $('plan-error').textContent = latest.errors.join(' ');
    $('review-button').disabled = !latest.valid;
    $('quote-lines').replaceChildren();
    latest.lines.forEach(line => {
      const row = document.createElement('div'); row.className = 'quote-line';
      const name = document.createElement('span');
      name.textContent = line.count + ' × ' + line.service.label.toLowerCase();
      const detail = document.createElement('small');
      detail.textContent = money(line.rate) + ' cada una';
      name.append(detail);
      const value = document.createElement('strong'); value.textContent = money(line.subtotal);
      row.append(name, value); $('quote-lines').append(row);
    });
    $('total').textContent = latest.valid ? money(latest.total) : 'Por revisar';
    const custom = $('pets').value === 'custom';
    $('total-label').textContent = custom ? 'Base orientativa por ajustar' : 'Total orientativo';
    $('quote-notice').textContent = custom ? 'Para varios peluditos revisamos tiempo, manejo y tareas por WhatsApp. Este total base no es una cotización para todos tus peluditos.' : 'Incluye el transporte dentro del sector confirmado. El valor final, las fechas especiales y las necesidades adicionales se acuerdan por WhatsApp.';
  }
  function selectTemplate(template) {
    if (template === 'visit') blocks = [block()];
    if (template === 'afternoon') blocks = [block('visit120', first, first, '14:00')];
    if (template === 'twice') blocks = [block('visit60', first, isoDay(7), '09:00'), block('visit60', first, isoDay(7), '16:00')];
    if (template === 'nights') blocks = [block('night', first, isoDay(26), '19:00')];
    if (template === 'combined') blocks = [block('night', first, isoDay(8), '19:00'), block('visit60', first, isoDay(7), '12:00')];
    renderBlocks();
    $('tu-plan').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  root.querySelectorAll('[data-template]').forEach(button => button.addEventListener('click', () => selectTemplate(button.dataset.template)));
  $('blocks').addEventListener('change', event => {
    const target = event.target;
    if (!target.dataset.field) return;
    const entry = blocks[Number(target.dataset.index)];
    const was = entry.service;
    entry[target.dataset.field] = target.value;
    if (target.dataset.field === 'service') {
      if (entry.service === 'night' && DogkerPlan.dateValue(entry.end) <= DogkerPlan.dateValue(entry.start)) {
        const next = new Date(DogkerPlan.dateValue(entry.start) + 86400000);
        entry.end = next.toISOString().slice(0, 10);
      }
      // al dejar de ser noche, la fecha de salida no cuenta como un día más
      if (was === 'night' && entry.service !== 'night' && entry.end > entry.start) entry.end = new Date(DogkerPlan.dateValue(entry.end) - 86400000).toISOString().slice(0, 10);
      renderBlocks();
    } else updateQuote();
  });
  $('blocks').addEventListener('click', event => {
    const remove = event.target.closest('[data-remove]');
    if (remove) { blocks.splice(Number(remove.dataset.remove), 1); renderBlocks(); }
  });
  $('add-block').addEventListener('click', () => {
    if (blocks.length >= 10) { $('plan-error').hidden = false; $('plan-error').textContent = 'Puedes añadir hasta 10 bloques. Podemos revisar calendarios más complejos por WhatsApp.'; return; }
    // primer hueco libre desde la primera fecha: mañana o tarde, sin cruces ni más de 2 visitas al día
    let next = block('visit60', blocks[0].start || first);
    for (let day = DogkerPlan.dateValue(next.start), i = 0; i < 732; i++) {
      const date = new Date(day + Math.floor(i / 2) * 86400000).toISOString().slice(0, 10);
      next = block('visit60', date, date, i % 2 ? '16:00' : '10:00');
      if (DogkerPlan.calculate([...blocks, next]).valid) break;
    }
    blocks.push(next);
    renderBlocks();
    $('service-' + (blocks.length - 1)).focus({ preventScroll: true });
  });
  $('pets').addEventListener('change', updateQuote);
  $('city').addEventListener('change', () => {
    const bogota = $('city').value === 'bogota';
    $('coverage-note').textContent = 'Coordinamos los sectores desde ' + (bogota ? 'Rosales' : 'Cabecera') + '. Confirmamos cobertura y disponibilidad contigo por WhatsApp.';
    $('neighborhood').placeholder = bogota ? 'Ej. Rosales' : 'Ej. Cabecera';
    $('neighborhood').value = '';
  });
  $('plan-form').addEventListener('submit', event => {
    event.preventDefault();
    updateQuote();
    if (!latest.valid) return;
    if (!$('neighborhood').value.trim()) {
      $('plan-error').hidden = false; $('plan-error').textContent = 'Cuéntanos el barrio o sector. No necesitamos la dirección exacta en este paso.';
      $('neighborhood').focus(); return;
    }
    const city = $('city').value === 'bogota' ? 'Bogotá' : 'Bucaramanga';
    const pet = $('pets').selectedOptions[0].textContent.toLowerCase();
    const many = ['cats', 'custom'].includes($('pets').value);
    const lines = ['Dogker en Casa', '', '¡Hola, Dogker! 👋🐾 Quiero consultar disponibilidad para acompañar a ' + (many ? 'mis peluditos.' : 'mi peludito.'), '', '📍 Ciudad: ' + city, '🏡 Barrio o sector: ' + $('neighborhood').value.trim(), '🐾 Para: ' + pet, '', '🗓️ Este es el cuidado que necesito:'];
    latest.lines.forEach((line, i) => { const icon = line.service.id === 'night' ? '🌙' : '🐾'; lines.push('', icon + ' ' + (i + 1) + '. ' + line.service.label, '📅 ' + rangeText(line), line.count + (line.count === 1 ? ' servicio × ' : ' servicios × ') + money(line.rate) + ' = ' + money(line.subtotal)); });
    lines.push('', '💛 ' + ($('pets').value === 'custom' ? 'Base orientativa por ajustar: ' : 'Total orientativo: ') + money(latest.total) + ' COP', 'Entiendo que la cobertura, la disponibilidad y el valor final se confirman por WhatsApp, igual que las fechas especiales y los cuidados adicionales.', '', '📲 Me gustaría recibir avisos, fotos y reportes en tiempo real, y poder pedir una videollamada.', '', '🤝 ¿Tienen disponibilidad? Me gustaría coordinar el encuentro presencial gratuito y sin compromiso.');
    const message = lines.join('\n');
    $('review-summary').textContent = message;
    $('whatsapp-plan').href = 'https://api.whatsapp.com/send?phone=573125575932&text=' + encodeURIComponent(message) /* wa.me daña los emojis */;
    $('copy-status').textContent = '';
    $('review-dialog').showModal();
  });
  root.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => $(button.dataset.close).close()));
  root.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  }));
  $('copy-summary').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('review-summary').textContent); $('copy-status').textContent = 'Resumen copiado. No se ha enviado a nadie.'; }
    catch { $('copy-status').textContent = 'Este navegador no permitió copiar automáticamente. Puedes seleccionar y copiar el texto del resumen.'; }
  });
  renderBlocks();
}

function characters(root) {
  const pets = root.querySelector('#pets');
  const choices = [...root.querySelectorAll('[data-peludito]')];
  const companion = root.querySelector('.plan-companion');
  const copy = root.querySelector('#companion-copy');
  const brand = root.querySelector('.brand-cast');
  const personality = root.querySelector('#pet-personality');
  if (!pets || !companion) return;
  let greetingTimer;
  function greet(className = 'is-greeting') {
    if (!brand) return;
    brand.classList.remove('is-greeting', 'is-selected');
    clearTimeout(greetingTimer);
    requestAnimationFrame(() => {
      brand.classList.add(className);
      greetingTimer = setTimeout(() => brand.classList.remove(className), 1300);
    });
  }
  function sync() {
    const kind = pets.value === 'cats' ? 'cat' : pets.value;
    choices.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.peludito === kind)));
    companion.dataset.kind = kind;
    if (brand) brand.dataset.pet = kind;
    if (personality) personality.textContent = kind === 'cat' ? 'Su arenero, su comida y sus espacios de calma.' : kind === 'custom' ? 'Cada peludito tiene su ritmo. Los conocemos uno a uno.' : 'Juego, compañía y sus tiempos de descanso.';
    copy.textContent = kind === 'custom' ? 'Un plan para sus distintas rutinas.' : 'Un cuidado pensado para su rutina.';
  }
  choices.forEach(button => button.addEventListener('click', () => {
    pets.value = button.dataset.peludito;
    pets.dispatchEvent(new Event('change', {bubbles:true}));
  }));
  pets.addEventListener('change', sync);
  brand?.addEventListener('pointerenter', () => greet());
  brand?.addEventListener('focus', () => greet());
  const planner = root.querySelector('#tu-plan');
  if (planner && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      root.host.classList.toggle('planner-in-view', entries[0].isIntersecting);
    }, {rootMargin:'-100px 0px 0px 0px', threshold:0});
    observer.observe(planner);
  }
  sync();
  greet();
}
