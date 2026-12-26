# App Privacy (Apple) y Data Safety (Google): borrador

Estado: borrador derivado del código al 2026-12-26 (`MyApp/app.config.js`, `MyApp/services/`, `supabase/migrations/`, `docs/web/privacidad.html`). No revisado por el dueño ni por asesoría legal. Coordinar con el agente `security-compliance`. Debe coincidir con la política de privacidad publicada; si cambia una, cambian las dos y el manifiesto de privacidad de iOS.

## Hechos del código que sustentan las respuestas
- Backend: Supabase (auth, base de datos, storage, funciones). Todo viaja por HTTPS (cifrado en tránsito).
- Inicio de sesión: correo y contraseña, Google, Sign in with Apple.
- Permisos: ubicación solo en uso (`ACCESS_COARSE/FINE_LOCATION`, `NSLocationWhenInUse`); cámara (`CAMERA`, solo fotos); notificaciones. Sin micrófono (`RECORD_AUDIO` y `NSMicrophoneUsageDescription` desactivados) y sin acceso a toda la galería: las fotos se eligen con el Photo Picker del sistema, por lo que no se declara `READ_MEDIA_IMAGES` ni `READ_EXTERNAL_STORAGE` (bloqueados en `android.blockedPermissions`). iOS conserva `NSPhotoLibraryUsageDescription` porque el selector de fotos lo requiere. Sin ubicación en segundo plano.
- Ubicación: se lee en el dispositivo para centrar el mapa. `saveUserLocation` no persiste nada. Se guardan coordenadas solo si el usuario crea un lugar en el mapa (coordenadas del lugar) o una solicitud de raite (origen opcional y destino), y estas últimas son visibles solo para los amigos destinatarios (RLS). `googlePlacesService.ts` existe, pero ninguna pantalla lo usa (reconfirmado el 2026-12-26), así que no se envía ubicación a Google Places.
- Comunidad (migración `20261223000028`): campus elegido de una lista, ciudad y estado de origen, opcionales, en el perfil. `suggest_people` los usa con los intereses para sugerir personas dentro de la app; se apaga en Configuración («Aparecer en sugerencias», encendido por defecto). No usa ubicación del teléfono ni comparte con terceros. Los lugares del mapa son visibles para la comunidad por defecto o «Solo amigos»; sus fotos están en un bucket público. Se borra con la cuenta.
- Roomies y vivienda (migración `20261223000030`): anuncios con zona escrita a mano (sin coordenadas), precio o presupuesto, fecha, descripción, preferencia de convivencia opcional y fotos en un bucket privado; seis respuestas de hábitos que solo lee su dueño (otros ven el nivel y en qué coinciden, y podrían deducirlas); fecha de la declaración de 18+. Sin pagos dentro de la app. Se borra con la cuenta.
- Raites (migraciones `20261223000029` y `20261223000031`): correo de la universidad verificado con un código (se envía por Resend; solo lo lee su dueño), universidad verificada, raites con origen y destino escritos a mano (sin coordenadas), hora, lugares y notas, solicitudes de lugar con su estado, y fecha de la declaración de 18+. Los raites los ven personas verificadas de la misma universidad y moderación; las solicitudes, quien pide y quien maneja. Sin pagos ni seguimiento en vivo. Se borra con la cuenta, salvo el texto de los avisos ya enviados a otros en `push_queue`, que hoy no se purga. Apagado con `EXPO_PUBLIC_RAITES_ENABLED` hasta configurar Resend y tener la revisión legal.
- Planes (migraciones `20261223000035` y `20261225000043`): plan con foto opcional en un bucket privado, título, categoría, lugar escrito a mano (sin coordenadas), hora, detalles, cupo y campus de quien organiza; quién va, se salió o fue sacado; mensajes del chat grupal y hasta dónde leyó cada quien (nadie más lo ve); y fecha de la declaración de 18+. El plan lo ven su campus o los amigos de quien organiza hasta que empieza; la lista completa y el chat, solo quienes van (sin las personas bloqueadas). Moderación solo ve lo reportado (un mensaje reportado abre también los datos de su plan). Sin pagos ni ubicación del teléfono. Se borra con la cuenta, salvo el texto de los avisos ya enviados a otros: en `push_queue`, que hoy no se purga (título del plan y nombre de quien lo armó o se sumó, nunca los mensajes del chat), y en `notifications` de quien los recibió (solo el título, en cambios, cancelación, recordatorio y mensajes nuevos). Apagado con `EXPO_PUBLIC_PLANES_ENABLED` hasta tener la revisión legal.
- Sentry (`services/monitoring.ts`): `sendDefaultPii: false`, `tracesSampleRate: 0.1`; solo activo si hay DSN. Envía errores y diagnóstico (tipo de dispositivo y SO, versión de la app, trazas), no se establece identidad de usuario en el código revisado.
- Analítica propia (`services/analyticsService.ts`, tabla `analytics_events`, migración 22): eventos de uso (`screen_view` con ruta sin IDs, `post_created`, `forum_question_created`, `forum_search` con la categoría y el número de resultados y `forum_search_open` con la categoría, nunca el texto buscado, `message_sent`, `report_submitted`, `housing_listing_created`, `housing_contact_started`) con plataforma y versión de la app, vinculados al `user_id` de la cuenta. Sin texto del usuario, IDs de contenido, ubicación ni identificadores de dispositivo; solo los admins pueden leerla; no se comparte con terceros ni se usa para tracking. Se borra con la cuenta (`on delete cascade`).
- Sin SDK de analítica de terceros ni de publicidad; sin tracking entre apps (no se usa ATT).
- Borrado de cuenta dentro de la app (Configuración) y por correo; borra perfil, contenido, mensajes, tokens y archivos.
- Moderación: reportar, bloquear, cola de reportes para admin, aceptación de términos (fecha y versión).

## Apple: App Privacy (etiquetas de nutrición)
Tracking: **No**. Ningún dato se usa para rastrear (no hay publicidad ni intercambio con data brokers). No se requiere ATT.

| Tipo de dato (categoría Apple) | Recolectado | Vinculado al usuario | Tracking | Propósito |
|---|---|---|---|---|
| Contact Info: Email Address | Sí | Sí | No | Funcionalidad de la app (cuenta e inicio de sesión; correo de la universidad, opcional, para la insignia del perfil, Raites y solicitar una universidad) |
| Contact Info: Name | Sí | Sí | No | Funcionalidad (perfil visible a otros) |
| Identifiers: User ID | Sí | Sí | No | Funcionalidad (cuenta, relaciones, moderación) |
| Identifiers: Device ID (token push) | Sí | Sí | No | Funcionalidad (notificaciones push). Duda 3 |
| User Content: Photos or Videos | Sí | Sí | No | Funcionalidad (foto de perfil, publicaciones, fotos de lugares, de anuncios de vivienda y de planes) |
| User Content: Other User Content | Sí | Sí | No | Funcionalidad (publicaciones, comentarios, foro, calificaciones, lugares, bio, universidad, campus, ciudad y estado de origen, intereses, anuncios de vivienda con zona y precio, raites y solicitudes de lugar, planes y a cuáles va, universidad verificada, hábitos y declaración de 18+; también para sugerir personas afines). Duda 10 |
| User Content: Customer Support | Sí | Sí | No | Funcionalidad (reportes enviados a moderación). Duda 4 |
| Messages (Other User Content: mensajes) | Sí | Sí | No | Funcionalidad (chat con mentores y amigos, y chat grupal de los planes). Apple lo clasifica como "Messages: Emails or Text Messages"; elegir "Other User Content" o "Messages" según la opción disponible |
| Location: Coarse Location | Sí (solo cuando se publica un lugar o se pide raite a amistades) | Sí | No | Funcionalidad (mapa, recomendaciones cercanas, raites). Duda 1 |
| Location: Precise Location | Sí (mismo caso; coordenadas exactas del GPS en «Pedir raite») | Sí | No | Funcionalidad. Duda 1 |
| Diagnostics: Crash Data / Performance Data / Other Diagnostic Data | Sí (Sentry, si hay DSN) | No, mientras no se asocie identidad. Duda 2 | No | Análisis y funcionalidad de la app (detección y corrección de errores) |
| Usage Data: Product Interaction (Interacciones con la app) | Sí | Sí (ligada al `user_id`) | No | Analítica (uso de pantallas y acciones clave). No se usa para tracking ni se comparte con terceros |
| Sensitive Info, Health, Financial, Contacts, Browsing/Search History, Purchases | No | n/a | n/a | n/a |

Notas: Sign in with Apple y Google pueden aportar correo (posiblemente relay privado), nombre y foto, ya contemplados arriba. El contenido de usuario (fotos, publicaciones) es público para otros usuarios; Apple lo trata como "recolectado" igualmente.

## Google Play: Data Safety
Preguntas generales:
- ¿La app recolecta o comparte datos requeridos? **Sí**.
- ¿Todos los datos se cifran en tránsito? **Sí** (HTTPS).
- ¿Los usuarios pueden pedir que se eliminen sus datos? **Sí**. URL de eliminación: `https://jpaboytes.github.io/Foreign/borrar-cuenta/`; la app también ofrece borrado dentro de Configuración.
- Prácticas de seguridad: cifrado en tránsito; RLS por usuario. Cifrado en reposo lo da Supabase, pero no se declara como casilla de Play salvo que el dueño lo confirme.
- Compartir con terceros: ver notas. Los proveedores que tratan datos por cuenta de Foreign (Supabase, Expo/FCM/APNs, Resend, Sentry) se consideran **proveedores de servicio**, que Google no cuenta como "compartir". No se comparte nada con terceros.

| Categoría y tipo (Google) | Recolectado | Compartido | Opcional | Propósito |
|---|---|---|---|---|
| Personal info: Email address | Sí | No | No (necesario para la cuenta) | Funcionalidad de la app, Administración de cuentas (el correo de la universidad es opcional: se pide para la insignia del perfil, para Raites y para solicitar que agreguemos una universidad) |
| Personal info: Name | Sí | No | No | Funcionalidad, Administración de cuentas |
| Personal info: User IDs | Sí | No | No | Funcionalidad, Administración de cuentas |
| Personal info: Other info (universidad, universidad verificada, campus, ciudad y estado de origen, intereses, bio, hábitos para roomies, preferencia de convivencia y declaración de 18+; Duda 10) | Sí | No | Sí | Funcionalidad |
| Location: Approximate location | Sí | No (Duda 5) | Sí (permiso opcional) | Funcionalidad |
| Location: Precise location | Sí | No | Sí | Funcionalidad |
| Photos and videos: Photos | Sí | No | Sí | Funcionalidad |
| Messages: Other in-app messages | Sí | No | No | Funcionalidad |
| App activity: Other user-generated content (publicaciones, foro, calificaciones, lugares, anuncios de vivienda, raites y solicitudes de lugar, planes y confirmaciones, reportes) | Sí | No | Sí | Funcionalidad, Seguridad y prevención de fraude (moderación) |
| App info and performance: Crash logs, Diagnostics | Sí (Sentry, si hay DSN) | No (proveedor de servicio) | No | Análisis |
| App activity: App interactions (Interacciones con la app) | Sí | No | No | Análisis (analítica propia, vinculada a la cuenta; no se comparte con terceros ni se usa para publicidad) |
| Device or other IDs (token push) | Sí | No (Expo/FCM/APNs como proveedores de servicio) | Sí (si se aceptan notificaciones) | Funcionalidad |
| Financial info, Health, Contacts, Calendar, Audio, Files, Web browsing | No | n/a | n/a | n/a |

Funciones declaradas de la app: contenido generado por usuarios (UGC), con enlace a la política y mecanismos de reporte y bloqueo (política de UGC de Google).

## Manifiesto de privacidad de iOS
`app.config.js` declara `NSPrivacyAccessedAPITypes` (UserDefaults CA92.1, FileTimestamp C617.1, DiskSpace E174.1, SystemBootTime 35F9.1). Falta verificar en un build real que el `PrivacyInfo.xcprivacy` agregado coincida con los de las dependencias (Sentry incluye el suyo) y que `NSPrivacyTracking` sea false.

## Dudas para el dueño
1. Ubicación: ¿se declara como precisa y gruesa? Propuesta: ambas, porque el GPS exacto se guarda al pedir raite a amistades (punto de recogida opcional).
2. Sentry: ¿se asocia algún identificador de usuario (`Sentry.setUser`)? En el código revisado no. Si se agrega, pasar diagnóstico a "vinculado al usuario". Confirmar también que DSN estará activo en producción.
3. Token push: Apple lo trata como Device ID; confirmar si se declara así.
4. Reportes: se guardan con el ID del autor; confirmar la retención (la política dice "por definir").
5. Resuelta (2026-12-26): Google Places no se usa, así que no se declara ubicación compartida. Si una pantalla empieza a usarlo, cambiar la respuesta antes de publicar esa versión.
6. Edad mínima y menores: la política dice "no dirigida a menores de 13" pero falta fijar la edad mínima (ver `clasificacion-edad.md`). Si la app se dirige a menores, cambian las reglas de Families y de Data Safety.
7. Copias de seguridad de Supabase y su plazo de retención.
8. Verificar que ninguna librería nueva agregue analítica o publicidad antes de publicar (la política lo dice "por reconfirmar").
9. Sugerencias de personas: se declaran como «Funcionalidad», no como «Personalización del producto» (Apple: Product Personalization; Google: Personalization). Si prefieren la opción conservadora, marcar también personalización en universidad, campus, origen e intereses.
10. Roomies: el precio de un anuncio o el presupuesto de quien busca no se declara como «Financial info», porque es contenido que la persona publica. Tampoco se declaran los hábitos (fumar incluido) como salud ni «prefiero compartir con mujeres/hombres» como dato sensible, porque no preguntamos salud ni género. Confirmar las tres con asesoría legal.
11. Raites: origen y destino los escribe la persona, así que se declaran como contenido y no como ubicación. Confirmar que Resend cuenta como proveedor de servicio y su plazo de conservación de correos. Confirmar con asesoría legal si la universidad verificada y el historial de viajes piden algún aviso extra.
12. Planes: el lugar lo escribe la persona, así que se declara como contenido y no como ubicación. Confirmar con asesoría legal si guardar a qué reuniones fue cada quien pide un aviso extra y si conviene un plazo para borrar los chats de planes pasados, que hoy se conservan.
