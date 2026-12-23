# Spec: Raites programados

- **Estado:** aprobado
- **Aprobado por Jp:** 2026-12-23, en el [hilo del proyecto](https://claude.ai/code/project/chan_01BSiVM2oitC2Ekdw7MQriWL?thread=cmsg_01BSiVM2oitC2Ekdw7MQriWLVQyQWvrR6GuDrEhPYqQbcE)
- **Documento comentable:** https://claude.ai/artifact/Bf7BMzqEdVjBpLEqRmw7B3

## Resumen y decisiones aprobadas
Un estudiante publica «voy a Hermosillo el viernes a las 4, 3 lugares». Otros de su universidad piden lugar, el conductor acepta y se ponen de acuerdo por chat.

1. **Solo entra quien verifique su correo de la universidad.** Se confirma con un código. Sin verificar no se ven, publican ni piden raites. El correo no se muestra a nadie.
2. **Cada raite lo ven solo los verificados de la misma universidad.** Limita la oferta, pero es lo más seguro para el piloto en CETYS.
3. **La app no maneja dinero ni muestra precios.** Cobrar puede verse como transporte sin permiso: en Querétaro multaron a una conductora con $4,526 por usar BlaBlaCar ([Grupo Animal, julio de 2026](https://grupoanimal.mx/explicaciones/blablacar-es-legal-queretaro)). Los términos prohibirán lucrar con un raite.
4. **Solo mayores de 18.** Conductor y pasajero lo declaran una vez; la app no lo comprueba.
5. **No se guardan ubicaciones exactas.** Se publica ciudad o zona, y el punto de encuentro se acuerda por chat.
6. **Se usa un servicio de correo externo para mandar los códigos.** Se propone Resend: su plan gratis da 3,000 correos al mes, con tope de 100 al día; el siguiente cuesta 20 dólares al mes ([precios](https://resend.com/pricing.md)). El plan de paga no se contrata sin permiso de Jp.

## Problema y objetivo
Hoy «Pedir Raite» solo sirve para el momento y solo con amigos: marcas un destino en el mapa y eliges a quién avisar. No se puede ofrecer un viaje con fecha, y quien no tiene amigos en la app no puede pedir nada.

La tabla `raites` ya existe, con origen, destino, salida, lugares y notas, pero ninguna pantalla la usa y está vacía. Sus permisos actuales dejan que cualquier cuenta lea y publique, así que hay que cerrarlos antes de usarla.

**Objetivo:** que un foráneo encuentre u ofrezca un viaje a su ciudad con gente verificada de su universidad.
**Señal de éxito:** en las primeras 4 semanas del piloto, 10 raites publicados y al menos 3 con un pasajero aceptado. Es una meta supuesta, porque aún no hay uso real.

## Alcance
**Entra:**
- Verificar el correo de la universidad, como pieza que otras funciones puedan reutilizar.
- Publicar, buscar y cancelar raites; pedir, aceptar, rechazar y cancelar lugares.
- Avisos dentro de la app y push, y chat entre conductor y pasajero aceptado.
- Reportar un raite y compartir los datos del viaje con alguien de confianza.

**Queda fuera:**
- Pagos, precios y cooperación para gasolina.
- Seguimiento en vivo, rutas en el mapa y paradas intermedias.
- Viajes recurrentes, chat grupal, calificaciones y publicaciones de «busco raite».
- Revisar licencia, placas o seguro, y filtrar por género.
- Cambios a cómo funciona «Pedir raite»: sigue solo entre amigos y en su propia tabla. Solo cambia de lugar, del mapa a la pantalla Raites.

## Pantallas
| Pantalla | Qué cambia | Estados especiales |
|---|---|---|
| Menú lateral | Nueva opción «Raites». | Oculta para invitados. |
| Mapa | Se quita el botón «Pedir raite» en la misma versión en que aparece en Raites. | |
| Inicio | Parada «Hay raite a tu tierra», del rediseño. | Solo para quien verificó su correo; sin raites, no aparece. |
| Verifica tu correo (nueva) | Pide el correo de la universidad y el código de 6 dígitos. | Dominio no reconocido, código incorrecto o vencido, reenviar. |
| Raites (nueva) | Pestañas «Disponibles» y «Mis raites». Busca por ciudad y fecha; ordena por salida. Incluye «Pedir raite» entre amigos, que abre el mapa para marcar el destino, como hoy. | Sin verificar: invita a hacerlo, y «Pedir raite» entre amigos sigue disponible. Vacío: invita a publicar. |
| Publicar raite (nueva) | Origen, destino, día, hora, lugares (1 a 8) y notas. Salida dentro de los próximos 30 días. | Datos inválidos, contenido no permitido, límite de raites activos. |
| Detalle del raite (nueva) | Pasajero: datos, conductor, lugares libres y «Pedir lugar». Conductor: solicitudes y «Cancelar raite». | Lleno, cancelado, ya salió, solicitud pendiente. |
| Chat | Se abre el chat que ya existe, desde un lugar aceptado. | Los actuales. |
| Notificaciones | Avisos de solicitud, aceptación, rechazo y cancelación; al tocarlos abren el detalle. | El raite ya no existe. |
| Reportes (admin) | Muestra origen, destino y notas del raite reportado; hoy sale sin resumen. | Raite ya borrado. |

Todas llevan además carga, error con reintento y vacío. Antes de la primera publicación o solicitud se muestran la declaración de 18+ y consejos: revisa el perfil, comparte tu viaje y reúnanse en un lugar público.

Un raite publicado no se edita: se cancela y se publica otro. Así nadie acepta un viaje que luego cambia.

**Diferencias entre Android y iOS:** el botón atrás y el teclado al publicar. No se piden permisos nuevos del teléfono. Día y hora se eligen con el selector que ya está instalado, sin agregar dependencias.

## Datos y permisos
| Elemento | Cambio | Quién lee / quién escribe |
|---|---|---|
| `university_domains` (nueva) | Dominio de correo y universidad a la que pertenece. | Leen usuarios con sesión / solo admin. |
| `university_verifications` (nueva) | Usuario, universidad, correo y fecha. Un correo sirve para una sola cuenta. | Cada quien ve la suya / solo el servidor. |
| Códigos de verificación (nueva, privada) | Código cifrado, vence en 10 minutos, máximo 5 intentos y 3 envíos por hora. | Nadie desde la app / solo el servidor. |
| Función de envío de código (nueva) | Manda el correo. La clave del servicio vive en los secretos de Supabase. | Usuarios con sesión. |
| `raites` | Se agregan universidad, estado (activo o cancelado) y zona horaria de salida. | Verificados de la misma universidad, conductor, pasajeros y admin / el conductor publica. |
| `raite_seats` (nueva) | Una solicitud por persona y raite: pendiente, aceptada, rechazada o cancelada. | Quien pide y el conductor / solo mediante funciones. |
| Declaración 18+ | Fecha en que se aceptó, una por usuario y compartida con roomies. | Cada quien la suya / cada quien la suya. |

Cancelar un raite y pedir, responder o cancelar un lugar pasan por funciones del servidor. Aceptar bloquea el raite mientras cuenta los lugares, para no aceptar gente de más.

- **Límites:** máximo 5 raites activos por conductor.
- **Bloqueos:** si hay bloqueo en cualquier dirección, no se ven los raites del otro. Bloquear a alguien cancela los lugares futuros entre los dos.
- **Moderación:** el filtro de contenido ya cubre origen, destino y notas. Un admin puede borrar un raite reportado, y sus pasajeros reciben aviso.
- **Versiones instaladas:** la app actual no usa `raites`, y «Pedir Raite» vive en otra tabla que no se toca.
- **Datos personales nuevos:** correo de la universidad, declaración de edad e historial de lugares. Se borran con la cuenta. Hay que actualizar privacidad, fichas de tienda y la cláusula 7 de los términos, que hoy dice que no verificamos a las personas.

## Criterios de aceptación
1. Con un correo de un dominio registrado y el código correcto, la cuenta queda verificada. Con otro dominio, un código vencido o 5 intentos fallidos, no.
2. Un correo ya usado no puede verificar otra cuenta, y ningún usuario puede leer el correo de otro.
3. Una cuenta sin verificar o de otra universidad no obtiene raites ni puede publicar, ni consultando la base directamente.
4. Un raite publicado aparece en «Disponibles» para otra cuenta verificada de la misma universidad.
5. No se puede publicar con salida pasada, a más de 30 días, con lugares fuera de 1 a 8 o con 5 raites activos.
6. La hora mostrada es la del lugar de salida, aunque el teléfono esté en otra zona horaria.
7. Con un lugar libre y dos aceptaciones al mismo tiempo, solo una queda aceptada.
8. Nadie puede pedir lugar en su propio raite, dos veces en el mismo, ni en uno lleno, cancelado o que ya salió.
9. Conductor y pasajero reciben los avisos que les tocan, y al tocarlos se abre el detalle.
10. Si el conductor cancela o borra su cuenta, o un admin borra el raite, todos los pasajeros aceptados reciben aviso.
11. Si un pasajero aceptado cancela, su lugar vuelve a estar libre y el conductor recibe aviso.
12. Tras un bloqueo, ninguno ve los raites del otro y se cancelan sus lugares futuros.
13. El conductor solo ve «Abrir chat» con pasajeros aceptados, y el pasajero solo si fue aceptado.
14. Sin la declaración de 18+ no se puede publicar ni pedir lugar.
15. Un raite reportado muestra su contenido en la cola de admin.
16. «Pedir raite» entre amigos funciona igual que antes, ahora desde Raites, también para quien no ha verificado su correo. En ninguna versión falta el botón.
17. Privacidad, términos y fichas de tienda describen los datos nuevos antes de activar la función.
18. Pasan `tsc`, `expo-doctor`, Jest y pgTAP.
19. El recorrido completo, de verificar el correo a cancelar, funciona en un Android y en un iPhone.

## Dependencias y choques con otros specs
| Spec | Qué se cruza | Cómo se resuelve |
|---|---|---|
| [Comunidad desde el día uno](https://claude.ai/artifact/KF93KCGESbbUMDnEyvfvpS) (aprobado) | Su tabla `campuses` trae la universidad que cada quien declara; aquí cuenta la verificada. Los dos cambian permisos, tipos de Supabase, Configuración y textos de privacidad. | El backend de raites parte de `main` ya con el de comunidad. Los nombres de universidad salen de `campuses`. No se toca el mapa ni el feed. |
| [Roomies y vivienda](https://claude.ai/artifact/4m5igM4zgizHJsPageLJzV) (en borrador) | Los dos piden declarar 18+. Su primera versión no exige verificar el correo; después podría usarlo como insignia. | La declaración 18+ se guarda una sola vez por usuario; la crea el backend que entre primero. La verificación se construye solo aquí. |
| Eventos y planes (en borrador) | Un evento podría querer raites, y ahí se define el chat grupal. | Esta versión usa chat de dos personas y no enlaza eventos. |
| [Rediseño](https://claude.ai/artifact/QjXsDYsRabY4knNddKSy65) (aprobado el 2026-12-23) | Muda «Pedir raite» del mapa a Raites, agrega la parada de raites al inicio y trae las piezas compartidas. | La entrega 4 espera a la entrega 2 del rediseño y usa sus piezas; las maquetas de raites se ajustan antes a ese estilo. |
| Foro con búsqueda (en borrador) | [Su borrador](https://claude.ai/artifact/4e6QZUCZ37zYRieqMhMeYm) propone una categoría Transporte, donde alguien podría publicar viajes. | Transporte es para dudas de camiones y rutas; los viajes con lugares van en Raites. Mandar de «Nueva pregunta» a Raites queda para después, fuera de este spec. |

Los cuatro pueden querer entrada en el menú, tipos nuevos de notificación y cambios en los tipos de Supabase. Esos archivos los cambia un solo PR a la vez.

## Reparto y orden
| Entrega | Agente | Depende de | Rama | Criterios |
|---|---|---|---|---|
| 1. Diseño | `ui-ux-designer` | Spec aprobado | `feature/raites-diseno` | |
| 2. Verificación, backend | `supabase-architect` | Backend de comunidad en `main` | `feature/raites-verificacion` | 1, 2, 18 |
| 3. Raites, backend | `supabase-architect` | 2 | `feature/raites-backend` | 3, 5, 7, 8, 10 a 12, 14, 18 |
| 4. Código compartido | `app-developer` | 1, 3 y la entrega 2 del rediseño | `feature/raites-app` | 1, 4 a 16, 18 |
| 5. Privacidad y términos | `security-compliance` | 3 | `feature/raites-privacidad` | 17 |
| 6. Android | `android-developer` | 4 | `feature/raites-android` | 19 |
| 7. iOS | `ios-developer` | 4 | `feature/raites-ios` | 19 |

`spec-reviewer` revisa cada PR antes de que le llegue a Jp. La opción del menú se publica hasta que estén las entregas 1 a 5.

**Archivos comunes:** ninguna entrega necesita tocar `package.json` ni la parte común de `app.config.js`.

## Riesgos y pendientes
- **Correo (Jp):** hace falta una cuenta en el servicio de correo y un dominio propio para enviar. El correo incluido en Supabase [solo llega a miembros del equipo](https://supabase.com/docs/guides/auth/auth-smtp).
- **Dominio de CETYS (Jp):** confirmar qué dominios usan alumnos y personal, y si los egresados conservan el correo. Verificar prueba acceso a ese correo, no que la persona sea alumno actual ni buen conductor.
- **Legal (Jp):** un abogado debe revisar la responsabilidad en accidentes, las reglas de Baja California y Sonora, y los términos antes de abrir la función. El desarrollo no espera esto; el lanzamiento sí.
- **Poca oferta:** con un solo campus puede haber días sin raites. Conviene arrancar con conductores invitados antes de un puente o vacaciones.

## Diseño
Maquetas: [Raites programados](https://claude.ai/artifact/LF28Wcr4MeU5b9yE3YDFnW) y [copia en imagen](2026-12-23-raites-programados/maquetas.png). Son la referencia para la entrega 4; no detienen el backend.

**Navegación**
- Menú lateral → Raites → Detalle del raite → perfil del conductor, chat o compartir.
- Sin verificar, Raites muestra la invitación → Verifica tu correo → código → regresa a Raites.
- La primera vez que alguien publica o pide lugar aparece «Antes de viajar» con la casilla de 18+ sin marcar; al continuar se retoma lo que estaba haciendo.
- Los avisos abren el detalle del raite. Atrás regresa a Notificaciones.

**Textos de los estados que no tienen maqueta propia**

| Estado | Texto |
|---|---|
| Código vencido | «Ese código ya venció. Pide uno nuevo.» |
| Sin intentos | «Ya no te quedan intentos con este código. Pide uno nuevo.» |
| Límite de envíos | «Ya pediste 3 códigos. Inténtalo otra vez en una hora.» |
| Correo ya usado | «Ese correo ya verificó otra cuenta.» |
| Raite lleno | «Ya no hay lugares en este raite.», con el botón «Pedir lugar» desactivado |
| Ya salió | «Este raite ya salió.» |
| Solicitud rechazada | «Diego no pudo darte lugar. Busca otro raite.» |
| 5 raites activos | «Ya tienes 5 raites activos. Cancela uno o espera a que salga.» |
| Raite borrado | «Este raite ya no está disponible.» |
| Sin raites propios | «Todavía no publicas ni pides ningún raite.» |
| Contenido no permitido | El mensaje que ya usa el filtro de la app |

**Componentes:** se reutilizan `ErrorState`, `EmptyState` (con el botón «Publicar raite» debajo), `ModerationActions` para reportar y bloquear, y el encabezado de `extra/_layout.tsx`. Solo son nuevos la tarjeta de raite, usada en las dos pestañas, y la entrada de código, porque hoy no existe ninguna parecida.

**Accesibilidad**
- Botones y campos de al menos 48 de alto, con etiqueta para lector de pantalla en los que solo llevan icono.
- La tarjeta se lee como un solo elemento: «Mexicali a Hermosillo, viernes 15 de enero, 4:00 p.m., 3 lugares, conduce Diego R.».
- El código es un solo campo para el lector de pantalla, con autocompletado de código de un solo uso.
- Los estados llevan texto e icono, no solo color. Las pantallas se desplazan cuando la letra es grande.

**Android y iOS**
- Día y hora: rueda en una hoja inferior en iOS; lista desplegable en Android.
- En Android, el botón atrás cierra primero la confirmación abierta. Publicar pide confirmar si ya hay datos escritos y se sale.
- El teclado no debe tapar «Publicar raite» ni «Verificar».
