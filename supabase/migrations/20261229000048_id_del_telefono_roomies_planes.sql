-- El teléfono crea el id de anuncios y mensajes de planes: si se corta la red después de guardar, reintentar
-- manda el mismo id y no publica dos veces. Solo INSERT; el id no se puede cambiar después.
grant insert (id) on public.housing_listings to authenticated;
grant insert (id) on public.plan_messages to authenticated;
