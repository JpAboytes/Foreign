-- Al borrar una cuenta, su id se quedaba en `raite_requests.recipients` de quienes le habían pedido raite: es un arreglo
-- y no lo alcanzan las llaves foráneas. La política de privacidad dice que las solicitudes de raite se borran con la cuenta.
-- Ahora se quita de la lista; si era la única persona a la que se le pidió, se borra la solicitud (la lista no puede quedar vacía).

create function private.forget_raite_recipient()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.raite_requests
   where recipients @> array[old.id]
     and cardinality(array_remove(recipients, old.id)) = 0;
  update public.raite_requests
     set recipients = array_remove(recipients, old.id)
   where recipients @> array[old.id]
     -- Si quien pidió también se está borrando, su solicitud se va en cascada; tocarla rompería la llave foránea.
     and exists (select 1 from public.profiles p where p.id = requester_id);
  return null;
end;
$$;
revoke all on function private.forget_raite_recipient() from public, anon, authenticated;

create trigger forget_raite_recipient after delete on public.profiles
  for each row execute function private.forget_raite_recipient();

-- Cuentas borradas antes de este cambio.
delete from public.raite_requests r
 where not exists (select 1 from public.profiles p where p.id = any (r.recipients));
update public.raite_requests r
   set recipients = array(
         select u.id from unnest(r.recipients) with ordinality as u(id, n)
          where exists (select 1 from public.profiles p where p.id = u.id) order by u.n)
 where exists (select 1 from unnest(r.recipients) as u(id)
                where not exists (select 1 from public.profiles p where p.id = u.id));
