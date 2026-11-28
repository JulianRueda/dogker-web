-- Productos del Word que no existen (confirmado por el cliente el 28-nov). Se borran con sus fotos y tallas (on delete cascade).
-- El Collar Corazones Morado tampoco existe, pero nunca se creó en la tienda: no hay nada que borrar.
begin;
delete from public.products where slug in (
  'peluche-importado-tiburon',
  'juguete-dumbbell-l',
  'juguete-dumbbell-m',
  'juguete-deluxe-garrita-gatuna',
  'juguete-deluxe-garrita-felina-catnip',
  'bolsas-biodegradables'
);
commit;
