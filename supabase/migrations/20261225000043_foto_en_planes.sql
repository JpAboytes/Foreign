-- Foto opcional en los planes, en un bucket privado: solo la abre quien puede ver el plan.
-- Spec: docs/specs/2026-12-23-eventos-y-planes.md, «Foto del plan».
alter table public.plans add column photo_path text;
create index plans_photo_path_idx on public.plans (photo_path) where photo_path is not null;

-- ---------------------------------------------------------------------------
-- plan-photos: la app pide enlaces temporales
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('plan-photos', 'plan-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- La subconsulta pasa por plans_select: quien no ve el plan no ve su foto, y un admin solo la de uno reportado.
create policy "plan_photos_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'plan-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (select 1 from public.plans p where p.photo_path = objects.name)
    )
  );
create policy "plan_photos_insert_own_folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'plan-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_registered())
  );
create policy "plan_photos_delete_own_or_admin" on storage.objects for delete to authenticated
  using (
    bucket_id = 'plan-photos'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin()))
  );

-- ¿La ruta es de la carpeta de quien pregunta? Sin foto también está bien.
create function private.is_own_plan_photo(p_path text)
returns boolean language sql stable set search_path = ''
as $$ select p_path is null or p_path ~ ('^' || (select auth.uid())::text || '/[0-9A-Za-z_-]{1,100}\.(jpg|png|webp)$') $$;
revoke all on function private.is_own_plan_photo(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Publicar y editar: igual que en 20261223000035, más la foto y el status invalid_photo
-- ---------------------------------------------------------------------------
-- Se borran primero porque cambia su lista de parámetros. Una app sin el parámetro nuevo sigue funcionando.
drop function public.publish_plan(text, text, text, timestamptz, text, int, text, text);
create function public.publish_plan(
  p_title text, p_category text, p_place text, p_starts_at timestamptz, p_starts_tz text, p_capacity int,
  p_visibility text default 'campus', p_details text default '', p_photo_path text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_title text := private.clean_plan_line(p_title);
  v_place text := private.clean_plan_line(p_place);
  v_details text := private.clean_plan_details(p_details);
  v_campus uuid;
  v_error text;
  v_id uuid;
begin
  if not private.is_registered() then raise exception 'No autenticado' using errcode = '42501'; end if;
  if not exists (select 1 from public.adult_confirmations where user_id = v_uid) then
    return jsonb_build_object('status', 'adult_required');
  end if;
  v_error := private.plan_input_error(v_title, p_category, v_place, p_starts_at, p_starts_tz, v_details, p_capacity, p_visibility);
  if v_error is not null then return jsonb_build_object('status', v_error); end if;
  if not private.is_own_plan_photo(p_photo_path) then return jsonb_build_object('status', 'invalid_photo'); end if;
  v_campus := private.my_campus();
  if p_visibility = 'campus' and v_campus is null then return jsonb_build_object('status', 'campus_required'); end if;

  -- Dos publicaciones a la vez no deben pasar las dos con 2 activos.
  perform private.lock_plan_user(v_uid);
  if (select count(*) from public.plans where organizer_id = v_uid and status = 'active' and starts_at > now()) >= 3 then
    return jsonb_build_object('status', 'too_many_active');
  end if;

  insert into public.plans (organizer_id, campus_id, title, category, place, starts_at, starts_tz, details, capacity, visibility, photo_path)
  values (v_uid, v_campus, v_title, p_category, v_place, p_starts_at, p_starts_tz, v_details, p_capacity, p_visibility, p_photo_path)
  returning id into v_id;
  insert into public.plan_attendees (plan_id, user_id) values (v_id, v_uid);

  -- Solo a los amigos que pueden ver el plan, y máximo 3 al día por amigo: publicar y cancelar muchas veces no es spam.
  perform private.notify_plan(p.id, v_uid, 'plan_created', v_id, private.display_name(v_uid) || ' armó un plan: ' || v_title)
     from public.profiles p
    where p.id in (
            select case when f.requester_id = v_uid then f.addressee_id else f.requester_id end
              from public.friendships f
             where f.status = 'accepted' and v_uid in (f.requester_id, f.addressee_id))
      and (p_visibility = 'friends' or p.campus_id = v_campus)
      and not private.is_blocked_pair(v_uid, p.id)
      and (select count(*) from public.notifications n
            where n.user_id = p.id and n.from_user_id = v_uid and n.type = 'plan_created'
              and n.created_at > now() - interval '24 hours') < 3;
  return jsonb_build_object('status', 'ok', 'id', v_id);
end;
$$;

-- p_photo_path: null la deja como está (así una app anterior no la borra), '' la quita.
drop function public.update_plan(uuid, text, text, text, timestamptz, text, int, text, text);
create function public.update_plan(
  p_plan_id uuid, p_title text, p_category text, p_place text, p_starts_at timestamptz, p_starts_tz text, p_capacity int,
  p_visibility text, p_details text default '', p_photo_path text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_title text := private.clean_plan_line(p_title);
  v_place text := private.clean_plan_line(p_place);
  v_details text := private.clean_plan_details(p_details);
  v_plan public.plans;
  v_campus uuid;
  v_error text;
  v_new_time boolean;
  v_new_place boolean;
begin
  if not private.is_registered() then raise exception 'No autenticado' using errcode = '42501'; end if;
  select * into v_plan from public.plans where id = p_plan_id and organizer_id = v_uid for update;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  if v_plan.status = 'cancelled' then return jsonb_build_object('status', 'cancelled'); end if;
  if v_plan.starts_at <= now() then return jsonb_build_object('status', 'started'); end if;
  v_error := private.plan_input_error(v_title, p_category, v_place, p_starts_at, p_starts_tz, v_details, p_capacity, p_visibility);
  if v_error is not null then return jsonb_build_object('status', v_error); end if;
  if p_photo_path <> '' and p_photo_path is distinct from v_plan.photo_path and not private.is_own_plan_photo(p_photo_path) then
    return jsonb_build_object('status', 'invalid_photo');
  end if;
  if p_capacity < v_plan.attendee_count then return jsonb_build_object('status', 'capacity_too_low'); end if;
  -- El campus solo cambia al abrir al campus un plan que era para amigos.
  v_campus := case when p_visibility = 'campus' and v_plan.visibility = 'friends' then private.my_campus() else v_plan.campus_id end;
  if p_visibility = 'campus' and v_campus is null then return jsonb_build_object('status', 'campus_required'); end if;

  v_new_time := p_starts_at <> v_plan.starts_at;
  v_new_place := v_place <> v_plan.place;
  update public.plans
     set title = v_title, category = p_category, place = v_place, starts_at = p_starts_at, starts_tz = p_starts_tz,
         details = v_details, capacity = p_capacity, visibility = p_visibility, campus_id = v_campus,
         photo_path = case when p_photo_path is null then photo_path else nullif(p_photo_path, '') end,
         time_set_at = case when v_new_time then now() else time_set_at end,
         reminded_at = case when v_new_time then null else reminded_at end
   where id = p_plan_id;
  if v_new_time or v_new_place then
    perform private.notify_plan(a.user_id, null, 'plan_updated', p_plan_id,
        case when v_new_time and v_new_place then 'Cambiaron la hora y el lugar de '
             when v_new_time then 'Cambió la hora de '
             else 'Cambió el lugar de ' end || v_title)
       from public.plan_attendees a where a.plan_id = p_plan_id and a.status = 'going' and a.user_id <> v_uid;
  end if;
  return jsonb_build_object('status', 'ok');
end;
$$;

revoke all on function
  public.publish_plan(text, text, text, timestamptz, text, int, text, text, text),
  public.update_plan(uuid, text, text, text, timestamptz, text, int, text, text, text)
  from public, anon;
grant execute on function
  public.publish_plan(text, text, text, timestamptz, text, int, text, text, text),
  public.update_plan(uuid, text, text, text, timestamptz, text, int, text, text, text)
  to authenticated;
