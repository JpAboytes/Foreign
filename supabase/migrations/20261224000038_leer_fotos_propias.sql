-- Storage no dejaba subir ni borrar fotos. La app sube con `upsert`, que además de INSERT y UPDATE necesita SELECT, y
-- remove() necesita SELECT y DELETE. `avatars` y `post-images` no tenían política de SELECT: toda subida se rechazaba y
-- borrar no fallaba, pero tampoco borraba nada.
-- Ver las fotos no cambia: los dos buckets son públicos y se leen por su URL. Nadie puede listar la carpeta de otra
-- persona, salvo un admin en post-images, para borrar la foto de lo que elimina.
create policy "avatars_select_own_folder" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "post_images_select_own_or_admin" on storage.objects for select to authenticated
  using (bucket_id = 'post-images' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin())));
