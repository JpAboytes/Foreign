-- Una sola amistad o solicitud por pareja, sin importar quién la mandó. La restricción original solo cubre
-- (requester_id, addressee_id): si A y B se agregaban al mismo tiempo quedaban dos filas y, al aceptar o rechazar
-- una, la otra seguía pendiente. La segunda solicitud falla con 23505, que la app ya maneja.
-- Si ya hubiera parejas repetidas, la migración falla y no borra nada: hay que revisarlas a mano.
create unique index friendships_pair_key
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
