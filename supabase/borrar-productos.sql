-- Productos del Word que no existen (confirmado por el cliente el 28-nov). Se borran con sus fotos y tallas (on delete cascade).
-- No incluye el Collar Corazones Morado (sí existe; se crea cuando lleguen sus fotos).
begin;
delete from public.products where slug in (
  'peluche-importado-tiburon',
  'juguete-dumbbell-l',
  'juguete-dumbbell-m',
  'juguete-deluxe-garrita-gatuna',
  'juguete-deluxe-garrita-felina-catnip',
  'bolsas-biodegradables',
  'collar-para-gatos-pescaditos'
);
commit;
