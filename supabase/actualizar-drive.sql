-- Generado por scripts/catalogo-drive.mjs desde el Word de Drive. Solo diferencias; idempotente.
begin;
update public.product_variants set in_stock = true where product_id = (select id from public.products where slug = 'collar-atomic') and size_label = 'S';
update public.products set is_active = false where slug = 'collar-para-gatos-huellitas';
update public.products set is_active = false where slug = 'juguete-deluxe-garrita-felina';
update public.products set is_active = false where slug = 'juguete-de-vinilo-bananos';
update public.products set is_active = false where slug = 'desenredador-y-corta-nudos';
commit;
