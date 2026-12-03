(function (root) {
  'use strict';
  const DAY = 86400000;
  const SERVICES = [
    { id: 'visit60', label: 'Visita de 60 minutos', minutes: 60, price: 65000, recurring: 59000 },
    { id: 'visit90', label: 'Visita de 90 minutos', minutes: 90, price: 79000 },
    ...Array.from({ length: 7 }, (_, i) => ({ id: 'hours' + (i + 2), label: 'Compañía de ' + (i + 2) + ' horas', minutes: (i + 2) * 60, price: 95000 + i * 30000 })),
    { id: 'night', label: 'Noche de 12 horas', minutes: 720, price: 189000, recurring: 179000 }
  ];
  function dateValue(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date.getTime() : NaN;
  }
  function timeValue(value) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value || '')) return NaN;
    return (Number(value.slice(0, 2)) * 60 + Number(value.slice(3))) * 60000;
  }
  function calculate(blocks) {
    if (!Array.isArray(blocks) || !blocks.length) return { valid: false, errors: ['Añade al menos un horario a tu plan.'], total: 0, lines: [] };
    const errors = [], lines = [], intervals = [];
    blocks.forEach((block, index) => {
      const service = SERVICES.find(s => s.id === block.service);
      const start = dateValue(block.start), end = dateValue(block.end);
      const at = timeValue(block.service === 'night' ? '19:00' : block.time);
      if (!service || !Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(at)) { errors.push('Completa las fechas y el horario del bloque ' + (index + 1) + '.'); return; }
      const count = (end - start) / DAY + (service.id === 'night' ? 0 : 1);
      if (count < 1) { errors.push(service.id === 'night' ? 'La salida de la noche debe ser posterior al día de entrada.' : 'La última fecha no puede ser anterior a la primera.'); return; }
      if (count > 366) { errors.push('Para este simulador, divide los planes de más de un año en períodos menores.'); return; }
      lines.push({ ...block, service, count, index });
      for (let i = 0; i < count; i++) intervals.push({ start: start + i * DAY + at, end: start + i * DAY + at + service.minutes * 60000, block: index });
    });
    intervals.sort((a, b) => a.start - b.start);
    let overlapFound = false;
    for (let i = 1; i < intervals.length; i++) {
      if (intervals[i].start < intervals[i - 1].end) { overlapFound = true; break; }
    }
    if (overlapFound) errors.push('Hay horarios que se cruzan. Ajusta las horas o las fechas para no contar dos veces el mismo acompañamiento.');
    const counts = {};
    lines.forEach(line => { counts[line.service.id] = (counts[line.service.id] || 0) + line.count; });
    let total = 0;
    const priced = lines.map(line => {
      const discounted = Boolean(line.service.recurring && counts[line.service.id] >= 7);
      const rate = discounted ? line.service.recurring : line.service.price;
      const subtotal = rate * line.count;
      total += subtotal;
      return { ...line, rate, subtotal, discounted };
    });
    return { valid: errors.length === 0, errors, total: errors.length ? 0 : total, lines: priced, counts };
  }
  const api = { SERVICES, calculate, dateValue };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DogkerPlan = api;
})(typeof window !== 'undefined' ? window : globalThis);
