-- Las solicitudes de raite respetan los bloqueos. Bloquear no borra la amistad ni la solicitud, así que un destinatario
-- bloqueado (en cualquier dirección) seguía leyendo la ubicación de quien la pidió y podía aceptarla.
-- El insert no se rechaza, para no revelar el bloqueo (ver 20261223000033); solo se oculta la fila a la otra persona.

alter policy "raite_requests_select_involved" on public.raite_requests
  using (
    requester_id = (select auth.uid())
    or (
      ((select auth.uid()) = any (recipients) or accepted_by = (select auth.uid()))
      and not private.is_blocked_pair((select auth.uid()), requester_id)
    )
  );

-- security definer se salta la RLS, así que el bloqueo se revisa también aquí. Mismo error que una solicitud que ya no
-- existe, para no revelar el bloqueo.
create or replace function public.accept_raite(p_requester_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.raite_requests
     set status = 'accepted', accepted_by = (select auth.uid())
   where requester_id = p_requester_id
     and status = 'pending'
     and (select auth.uid()) = any (recipients)
     and not private.is_blocked_pair((select auth.uid()), requester_id);
  if not found then
    raise exception 'La solicitud ya no está disponible' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.accept_raite(uuid) from public, anon;
grant execute on function public.accept_raite(uuid) to authenticated;
