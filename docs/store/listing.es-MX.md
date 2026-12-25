# Ficha de tienda: es-MX (BORRADOR)

Estado: borrador para revisión del dueño. No se ha enviado nada a App Store Connect ni a Play Console. Las funciones descritas se basan solo en lo que existe en el código al 2026-11-28, más comunidad (2026-12-23) y raites y planes (2026-12-25) (feed, foro, mapa, mentores, chat y amistades, raites, planes, notificaciones, reportar y bloquear, borrado de cuenta). Los conteos de caracteres se calcularon con script (`len()` de Python, caracteres Unicode).

| Campo | Tienda | Límite | Caracteres |
|---|---|---|---|
| Nombre | Apple y Google | 30 | 21 |
| Subtítulo | Apple | 30 | 23 |
| Descripción corta | Google | 80 | 73 |
| Texto promocional | Apple | 170 | 145 |
| Palabras clave | Apple | 100 | 97 |
| Descripción completa | Apple y Google | 4000 | 2710 |

## Nombre
```
Foreign: vida foránea
```
## Subtítulo (iOS)
```
Comunidad para foráneos
```
## Descripción corta (Google Play)
```
Comunidad para estudiantes foráneos: foro, mapa, mentores, chat y raites.
```
## Texto promocional (iOS)
```
¿Llegaste a una ciudad nueva a estudiar? Encuentra lugares recomendados, resuelve dudas en el foro, habla con mentores y pide raite a tus amigos.
```
## Palabras clave (iOS, separadas por coma, sin espacios)
```
estudiantes,foráneos,universidad,mentores,foro,mapa,raites,chat,comunidad,recomendaciones,roomies
```
## Descripción completa
El párrafo «Raites» describe la función encendida. Si se envía con `EXPO_PUBLIC_RAITES_ENABLED` apagado, usar: «Raites entre amigos. Pide raite a las amistades que elijas: eliges el destino en el mapa, les llega una notificación y, cuando alguien acepta, ves su ruta».

El párrafo «Planes» también describe la función encendida. Si se envía con `EXPO_PUBLIC_PLANES_ENABLED` apagado, quitarlo y no mencionar planes en «Una comunidad segura».
```
Foreign es la app para estudiantes foráneos: personas que dejaron su ciudad para estudiar y necesitan conocer su nuevo lugar, resolver dudas y hacer comunidad.

QUÉ PUEDES HACER

Feed de la comunidad
Comparte publicaciones con texto e imágenes, dale me gusta y comenta lo que publican otros estudiantes.

Foro de preguntas y respuestas
Pregunta lo que necesitas saber (dónde rentar, cómo moverte, trámites, la vida en la ciudad) y responde para ayudar a quienes llegan después. Puedes dar me gusta y comentar las respuestas.

Foráneos como tú
Encuentra gente de tu campus, de tu estado o con tus mismos intereses, y ve qué tienen en común antes de agregarla. Si no quieres aparecer en las sugerencias, lo apagas en Configuración.

Mapa de recomendaciones
Descubre lo que la comunidad recomienda cerca de tu campus: comida, vivienda, transporte, diversión y más. Agrega tus lugares con fotos y calificación, y elige si los ve toda la comunidad o solo tus amigos. El mapa usa tu ubicación solo mientras la app está abierta, y puedes usar la app sin darle el permiso.

Mentores
Conoce a mentores que ya pasaron por lo mismo, revisa sus temas y disponibilidad y escríbeles por chat.

Amistades y chat
Envía solicitudes de amistad, conversa en mensajes directos y recibe avisos cuando alguien te escribe.

Raites
En universidades participantes, verifica tu correo escolar y encuentra quién va a tu tierra: pide lugar o publica tu viaje con ciudad, día, hora y lugares. Solo lo ve gente con correo verificado de tu uni. ¿Lo necesitas ahorita? Pide raite a tus amistades desde el mapa. La app no maneja pagos y está prohibido cobrar para ganar dinero con un raite.

Planes
Arma algo para hoy o para los próximos 14 días: unos tacos, una cascarita, una sesión de estudio. Pon lugar, hora y cupo, y elige si lo ve tu campus o solo tus amigos. Quien se anima toca «Yo jalo» y entra al chat del plan. Es para mayores de 18 años y pedimos que queden en lugares públicos.

Notificaciones
Entérate de comentarios, mensajes, solicitudes de amistad y otras actividades, dentro de la app y con notificaciones push (opcionales).

Tu perfil
Agrega tu nombre, campus, estado de origen e intereses y una foto de perfil. Entra con correo, con Google o con Apple.

UNA COMUNIDAD SEGURA

- Reporta publicaciones, comentarios, planes, mensajes o usuarios que incumplan las reglas; el equipo de moderación revisa cada reporte.
- Bloquea a cualquier persona: dejarás de ver su contenido.
- Al crear tu cuenta aceptas los Términos y Condiciones.
- Puedes eliminar tu cuenta y tus datos en cualquier momento desde Configuración.

Foreign es para estudiantes de nivel superior. Descarga la app y haz que tu ciudad nueva se sienta como casa.
```
## Categoría sugerida
- Apple: principal Redes sociales (Social Networking); secundaria Educación (Education).
- Google Play: Social (alternativa: Educación). Tipo: Aplicación.
- Duda para el dueño: si se elige Educación como principal, Apple puede esperar contenido educativo formal; Social encaja mejor con foro, chat y feed.

## URLs
| Campo | URL | Estado |
|---|---|---|
| Soporte (Apple, obligatoria) | PENDIENTE (sugerido: https://DOMINIO/soporte o mailto de soporte) | PENDIENTE |
| Marketing (Apple, opcional) | PENDIENTE (https://DOMINIO/) | PENDIENTE |
| Política de privacidad | PENDIENTE de publicar `docs/web/privacidad.html` en una URL pública (https://DOMINIO/privacidad) | PENDIENTE |
| Eliminación de cuenta (Google Data Safety) | PENDIENTE de publicar `docs/web/borrar-cuenta.html` (https://DOMINIO/borrar-cuenta) | PENDIENTE |
| Términos y Condiciones | PENDIENTE de publicar `docs/web/terminos.html` (https://DOMINIO/terminos) | PENDIENTE |
| Correo de contacto | privacidad@foreign.mx (marcador de posición, debe validarse) | PENDIENTE |

## Notas de versión (primera versión)
```
Primera versión de Foreign.
```
## Copyright
PENDIENTE (nombre del titular y año, ej. 2026 + titular).
