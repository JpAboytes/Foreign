# Pruebas de base de datos (pgTAP)

`supabase/tests/database/rls_dos_usuarios.test.sql` prueba RLS con cuatro usuarios: A y B (normales),
D (sin relación con A/B) y C (admin vía `user_roles`). Verifica comportamiento (quién lee o escribe qué),
no nombres de políticas, así que pasa con o sin `20261114000020_merge_permissive_policies.sql`.

`supabase/tests/database/raites_bloqueos.test.sql` prueba `20261224000037_raites_respetan_bloqueos.sql`: con un bloqueo en
cualquier dirección, el destinatario o quien aceptó no lee la solicitud de raite (ni la ubicación) ni puede aceptarla, el
solicitante sigue viendo la suya, pedir raite no da error y al desbloquear vuelve a verse.

`supabase/tests/database/content_filter.test.sql` prueba el filtro de contenido del servidor
(`20261205000023_content_filter_server.sql`): la función `private.contains_objectionable_content` (ofensivos con
acentos, leetspeak, letras repetidas, separadores, plurales y frases; limpios y falsos positivos como «computadora»
o «Culiacán»), los triggers `content_filter_check` de cada tabla y que `authenticated` no pueda leer la lista.

`supabase/tests/database/fotos_storage.test.sql` prueba `20261224000038_leer_fotos_propias.sql`: que cada quien suba, reemplace
y borre fotos solo en su carpeta, que un admin borre las de `post-images` y que nadie más pueda listarlas. No usa la API de
Storage, solo las políticas que esta aplica.

`supabase/tests/database/report_admin_notifications.test.sql` prueba el aviso a administradores al crear un reporte
(`20261208000026_notify_admins_on_report.sql`): cada admin recibe una notificación `report_created` (y su push en
`push_queue`), los usuarios normales no, el admin que reporta no se avisa a sí mismo y el texto no incluye el motivo.

`supabase/tests/database/borrar_reportado.test.sql` prueba que un admin pueda borrar comentarios, preguntas y respuestas ajenas
desde «Reportes», y que nadie más pueda.

`supabase/tests/database/amistad_cruzada.test.sql` prueba `20261224000039_una_solicitud_por_pareja.sql`: que dos personas no
puedan tener dos solicitudes cruzadas, ni otra solicitud si ya son amigas, y que se puedan volver a agregar después.

`supabase/tests/database/avisos_bloqueos_y_remitente.test.sql` prueba `20261223000033_avisos_bloqueos_y_remitente.sql`: que no
haya avisos ni push entre personas con bloqueo (salvo reportes y avisos del sistema), que una solicitud de raite avise una vez
a cada amigo aunque venga repetido, el título y el cuerpo del push de cada tipo, y el nombre de perfil de máximo 60
caracteres en una sola línea.

`supabase/tests/database/comunidad.test.sql` prueba `20261223000028_comunidad_dia_uno.sql`: alta con campus y estado,
quién lee y edita `campuses`, orden, motivos y exclusiones de `suggest_people`, y que un lugar «Solo amigos» (y sus
calificaciones) no llegue a quien no es amigo ni entre usuarios con bloqueo.

`supabase/tests/database/fechas_del_servidor.test.sql` prueba `20261224000040_fechas_del_servidor.sql`: que un cliente no pueda
elegir la fecha de publicaciones, comentarios, mensajes, lugares ni reportes, ni la hora de la última actividad de un chat.

`supabase/tests/database/fechas_foro.test.sql` prueba `20261226000046_fechas_del_servidor_foro.sql`: que un cliente no pueda
elegir la fecha de preguntas, respuestas ni comentarios de respuestas del foro, que publicar sin fecha siga funcionando y que
una pregunta con fecha falsa no quede arriba en `search_forum`.

`supabase/tests/database/vista_previa_chat.test.sql` prueba `20261225000041_vista_previa_del_servidor.sql`: que la vista previa
salga del mensaje enviado, que el `update` de las versiones instaladas no dé error ni cambie nada, que ni un participante, una
persona bloqueada (en cualquier dirección) o un tercero puedan falsearla, que el servidor sí pueda y que un mensaje con fecha
anterior no pise el último.

`supabase/tests/database/verificacion_universidad.test.sql` prueba `20261223000029_verificacion_universidad.sql`: qué correos
se aceptan, el código (vencimiento, intentos y límite de envíos), que un correo sirva para una sola cuenta y que nadie
lea la verificación ajena ni escriba la propia. No cubre la Edge Function `send-university-code`, que manda el correo.

`supabase/tests/database/universidades.test.sql` prueba `20261225000044_universidades.sql`: solicitar con y sin correo, el tope
diario, activar, unir y rechazar todas las de un dominio, siglas repetidas, insignia, renombrar, vencimiento a los 12 meses,
retirar un dominio y borrado de correos. pgTAP corre en una sola sesión, así que no cubre a alguien confirmando su correo
mientras un admin resuelve.

`supabase/tests/database/raites_programados.test.sql` prueba `20261223000031_raites_programados.sql`: quién ve y publica
raites, pedir, aceptar, rechazar y cancelar lugares, sus avisos, y qué pasa al bloquear o borrar una cuenta. pgTAP corre en
una sola sesión, así que no cubre dos aceptaciones al mismo tiempo.

`supabase/tests/database/roomies.test.sql` prueba `20261223000030_roomies_vivienda.sql`: 18+ y máximo 3 activas en la
base, quién ve cada anuncio (bloqueos, cuentas anónimas, vencidos, ocultos), privacidad de los hábitos, los niveles de
`roommate_match`, fotos privadas y ocultar al tercer reporte.

`supabase/tests/database/notificaciones_solo_servidor.test.sql` prueba `20261223000032_notificaciones_solo_servidor.sql`: que
ningún cliente (ni un admin) inserte avisos, que likes, comentarios, foro, amistad, chat y solicitudes de raite sigan avisando
y encolando su push, y que cada quien lea, marque y borre solo los suyos.

`supabase/tests/database/foto_en_planes.test.sql` prueba `20261225000043_foto_en_planes.sql`: que la foto sea opcional y de quien
organiza, que solo la abra quien puede ver el plan (y un admin con un reporte abierto), y cambiarla, quitarla o dejarla.

`supabase/tests/database/eventos_y_planes.test.sql` prueba `20261223000035_eventos_y_planes.sql`: qué valida la base al publicar
y editar, quién ve cada plan, su lista y su chat, cupo, expulsión, bloqueos entre asistentes y con quien organiza, avisos y
recordatorio, cierre del chat a las 24 horas, reportes y borrado de cuenta. pgTAP corre en una sola sesión, así que no cubre
dos confirmaciones al mismo tiempo.

`supabase/tests/database/push_solo_produccion.test.sql` prueba que una base local o de CI (con `supabase/seed.sql`) no llame a la
función `send-push` de producción. Es solo para local: contra el proyecto remoto falla, porque ahí la URL sí es la de producción.

`supabase/tests/database/purga_avisos.test.sql` prueba `20261226000045_purga_avisos_enviados.sql`: que se borren los push y el
historial de pg_cron de más de 7 días, que lo reciente y el aviso dentro de la app se queden, y que ningún cliente pueda correrla.

`supabase/tests/database/foro.test.sql` prueba `20261223000034_foro_categorias_busqueda.sql`: quién lee `forum_categories`,
publicar con y sin categoría, qué encuentra `search_forum` (acentos, variantes, palabra incompleta, respuestas, bloqueos), el
orden de los resultados y que las páginas lleguen al final sin repetir.

`supabase/tests/database/raites_cuenta_borrada.test.sql` prueba `20261227000047_raites_sin_cuentas_borradas.sql`: que al borrar
una cuenta salga de las solicitudes de raite ajenas, y que se borre la solicitud si era la única persona a la que se le pidió.

## Seed

`supabase/seed.sql` (solo local/CI) crea los usuarios de Maestro `e2e.usuario@foreign.test` y `e2e.amigo@foreign.test`
(UUID `00000000-0000-4000-8000-0000000e2e0X`) con amistad aceptada. En CLI 2.122.1 `db start` y `db reset` lo aplican. Las pruebas
pgTAP usan otros UUID y correos `@test.invalid`, y el seed no crea admins ni notificaciones, así que no afecta sus conteos.

## Correr en local

```bash
npx supabase@2.122.1 db start   # solo Postgres; aplica supabase/migrations/ en una base nueva
npx supabase@2.122.1 test db    # corre todo supabase/tests/database/*.test.sql (pgTAP)
npx supabase@2.122.1 stop --no-backup
```

Requiere Docker. La configuración local está en `supabase/config.toml` (solo local/CI, sin secretos;
desactiva studio, correo y analytics porque las pruebas no los usan).

## Integración: borrado de cuenta

`supabase/tests/integration/borrado_cuenta.test.mjs` (`node:test`) prueba `delete-account` y `admin-delete-user` contra Auth,
Storage y Edge Functions reales: crea cuentas, sube fotos a los cuatro buckets, siembra filas, borra y busca el id y el correo
en todas las columnas de `public` y `private`. La única excepción es `push_queue.data`, que guarda el aviso enviado a otra
persona hasta 7 días (`20261226000045`). Los reportes contra la cuenta borrada sí conservan su id: sale como `todo` hasta que
el dueño decida si se guardan. Solo corre contra `localhost`/`127.0.0.1`. En CI corre en `integration-tests`.

Requiere Docker, `psql`, Node 22 y `npm ci` en `MyApp/` (de ahí sale `supabase-js`).

```bash
npx supabase@2.122.1 start
set -a; eval "$(npx supabase@2.122.1 status -o env)"; set +a   # API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL
node --test supabase/tests/integration/borrado_cuenta.test.mjs
```

## Edge Functions: revocar el acceso de Apple

`supabase/tests/functions/apple_revocar.test.mjs` prueba `delete-account/apple.ts` con Apple simulado: firma del secreto, código de
otra cuenta y errores. Sí está en CI. No prueba la llave real ni al Apple real: eso necesita un iPhone.

```bash
node --test supabase/tests/functions/*.test.mjs   # Node 22.18 o más nuevo
```

## CI

El job `db-tests` de `.github/workflows/ci.yml` corre en cada PR y en `main`: instala la CLI fijada
(`supabase/setup-cli@v1`, versión 2.122.1), ejecuta `supabase db start` y `supabase test db`. Si una
migración no aplica en una base nueva o una aserción falla, el job falla. Al subir la versión de la CLI,
cámbiala en los dos jobs del workflow y en este archivo. Las migraciones deben aplicar en una base vacía: no asumas objetos
que solo existan en el remoto (p. ej. `20261117000021` revoca solo si las funciones `taller_*` existen).

El job `integration-tests` levanta Supabase completo en el runner y corre el borrado de cuenta y el recorrido web
(`MyApp/e2e-web/`). Si falla, deja el registro de las Edge Functions en la salida y las capturas como artefacto.

## Contra el proyecto remoto (tech lead)

El archivo corre dentro de `begin; ... rollback;`, por lo que no deja datos. Aun así, solo el tech lead lo
ejecuta contra el proyecto remoto (`supabase test db --linked`), nunca contra producción sin aprobación.
Usa UUID fijos y correos `@test.invalid`; las consultas están acotadas a esos IDs para no depender de datos reales.

Con el MCP de Supabase (`execute_sql`), que solo devuelve el resultado de la última consulta: quita
`select * from finish();` (borra las tablas temporales de pgTAP), antepone `insert into __res(r)` a cada
aserción sobre una tabla temporal `__res(n serial, r text)` con `grant all ... to public`, y termina con
`select count(*) ... from __res where r not like 'ok %'; rollback;`.

Última corrida contra `zoidnphuqxuvocoelrfj` (2026-12-03, sin 20261114000020 aplicada): **105/105 ok**; tras el
`rollback` no quedaron usuarios de prueba, ni la extensión `pgtap`, ni la función auxiliar.

## Notas

- Los `UPDATE`/`DELETE` que RLS bloquea no lanzan error (afectan 0 filas); por eso se relee el valor como `postgres`.
- Los bloqueos de escritura con `INSERT` se comprueban con `throws_ok(..., '42501')`.
- Al añadir tablas o políticas, agrega aquí sus casos y actualiza `plan(N)`.
