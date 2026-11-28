-- Ajustes tras revisar el PDF del Word (28-nov): fotos de Collar Flores y Minimalista, y bolsas sin la presentación x70. Idempotente.
begin;
delete from public.product_images where product_id = (select id from public.products where slug = 'collar-para-gato-flores') and image_url not in ('/imagenes/collar-para-gato-flores-p1.webp');
insert into public.product_images (product_id, image_url, display_order) select (select id from public.products where slug = 'collar-para-gato-flores'), '/imagenes/collar-para-gato-flores-p1.webp', 0 where not exists (select 1 from public.product_images x where x.product_id = (select id from public.products where slug = 'collar-para-gato-flores') and x.image_url = '/imagenes/collar-para-gato-flores-p1.webp');
update public.product_images set display_order = 0 where product_id = (select id from public.products where slug = 'collar-para-gato-flores') and image_url = '/imagenes/collar-para-gato-flores-p1.webp';
delete from public.product_images where product_id = (select id from public.products where slug = 'collar-para-gatos-minimalista') and image_url not in ('/imagenes/collar-para-gatos-minimalista-p1.webp');
insert into public.product_images (product_id, image_url, display_order) select (select id from public.products where slug = 'collar-para-gatos-minimalista'), '/imagenes/collar-para-gatos-minimalista-p1.webp', 0 where not exists (select 1 from public.product_images x where x.product_id = (select id from public.products where slug = 'collar-para-gatos-minimalista') and x.image_url = '/imagenes/collar-para-gatos-minimalista-p1.webp');
update public.product_images set display_order = 0 where product_id = (select id from public.products where slug = 'collar-para-gatos-minimalista') and image_url = '/imagenes/collar-para-gatos-minimalista-p1.webp';
delete from public.product_variants where product_id = (select id from public.products where slug = 'bolsas-biodegradables') and size_label = '70 unidades';
commit;
