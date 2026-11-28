-- Generado por scripts/catalogo-drive.mjs desde el Word de Drive. Solo diferencias; idempotente.
begin;
delete from public.product_variants where product_id = (select id from public.products where slug = 'bolsas-biodegradables') and size_label = '70 unidades';
commit;
