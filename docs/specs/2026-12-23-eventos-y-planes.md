# Spec: Eventos y planes

- **Estado:** aprobado
- **Aprobado por Jp:** 23 de diciembre de 2026 ([aprobación](https://claude.ai/code/project/chan_01BSiVM2oitC2Ekdw7MQriWL?thread=cmsg_01BSiVM2oitC2Ekdw7MQriWLBzBs7SA4SMQFk6pyNiSQdC), [documento](https://claude.ai/artifact/Vq3e98qPMFCWEiCcmgWU9D))
- **Corridas:** en espera de que comunidad termine el flujo

## Resumen y decisiones por aprobar

Publicas un plan (“¿Quién jala por tacos hoy?”) con lugar, hora y cupo. La gente de tu campus lo ve, confirma con “Yo jalo” y entra al chat grupal del plan.

Al aprobar este spec quedan aprobadas estas decisiones:

1. **Un plan lo ve tu campus por defecto.** Puedes cambiarlo a “Solo amigos”. El campus es el que cada quien declara: no se verifica el correo de la uni.
2. **Confirmar es directo.** El organizador no aprueba a nadie, pero puede sacar a alguien, y esa persona ya no puede volver a entrar.
3. **La lista completa de asistentes solo la ven los confirmados.** Los demás ven al organizador, cuántos van y cuáles de sus amigos van. Así nadie usa los planes para saber dónde estará otra persona.
4. **El chat es solo para confirmados.** Quien entra ve lo escrito antes; quien sale pierde el acceso. Se cierra a mensajes nuevos 24 horas después de la hora del plan y no se borra solo.
5. **Al publicar se avisa a tus amigos, no a todo el campus.** Cada persona puede tener hasta 3 planes activos, para evitar spam.
6. **Es para mayores de 18.** Se declara una vez, antes de publicar o confirmar. La app no lo comprueba.
7. **Sin costo nuevo.** Usa Supabase y las notificaciones que ya existen, sin servicios ni librerías nuevas.

## Problema y objetivo

Hoy la app no tiene forma de organizar algo entre varias personas. El feed exige una foto por publicación y no maneja fecha ni confirmación. El chat es solo de dos: cada conversación guarda exactamente dos participantes y cada mensaje un solo “leído”. Un recién llegado puede conocer perfiles, pero no tiene un pretexto para verlos en persona.

**Objetivo:** que alguien sin amigos en la ciudad encuentre un plan de su campus y se sume en menos de un minuto.

**Señal de éxito:** en el primer mes del piloto en CETYS, al menos 40% de los planes publicados junta a 2 personas o más aparte del organizador. La meta es una suposición, porque aún no hay uso real para comparar.

## Alcance

**Entra:**

- Publicar, editar y cancelar un plan: título, categoría (comida, estudio, deporte, fiesta, salida, otro), lugar en texto, día y hora, detalles opcionales, cupo de 2 a 30 personas contando al organizador, y visibilidad.
- Planes para hoy y hasta 14 días adelante.
- Confirmar con “Yo jalo” y salirse.
- Chat grupal de texto en tiempo real, con el nombre de quien escribe.
- Avisos: plan nuevo de un amigo, alguien se sumó, cambio de hora o lugar, cancelación, recordatorio una hora antes y mensajes del chat.
- Reportar planes y mensajes, y bloquear personas.

**Queda fuera:**

- Eventos oficiales de la uni o de negocios, boletos y cobros.
- Planes que se repiten, lista de espera e invitar por enlace.
- Fotos y audios en el chat, y grupos permanentes.
- Planes como pines del mapa y raites ligados a un plan.

## Pantallas

| Pantalla | Qué cambia | Estados propios |
| --- | --- | --- |
| Planes (nueva) | Dos vistas: “Por venir”, ordenada por hora y con filtros Hoy y categoría, y “Mis planes”. Cada tarjeta trae título, hora, lugar, organizador, cuántos van y lugares libres. | Vacío: “Nadie ha armado plan. ¿Empiezas tú?”. Sin campus: solo planes de amigos y botón para elegir campus. |
| Detalle del plan (nueva) | Datos, amigos que van, botón “Yo jalo” o “Salirme”, y entrada al chat. El organizador puede editar, cancelar y sacar gente. Permite reportar y bloquear. | Lleno, cancelado, ya pasó o ya no disponible. |
| Armar plan (nueva) | Formulario con botones de día y selector de hora. Avisa: “Queda en un lugar público, no en tu casa”. | Dice qué falta. Si falla la red, no se pierde lo escrito. |
| Chat del plan (nueva) | Mensajes con nombre y foto. Mantener presionado uno ajeno permite reportar o bloquear, igual que en el chat actual. | Vacío, cerrado y sin acceso. |
| Feed | Franja “Planes de hoy” con hasta 5 tarjetas y “Ver todos”. | Sin planes hoy: una línea que invita a armar uno. |
| Menú lateral | Entrada “Planes”. No hay pestaña nueva, porque ya son 5. | Ninguno. |
| Mensajes | Los chats de tus planes activos, con no leídos. | Los que ya existen. |
| Notificaciones | Textos e iconos de los avisos nuevos; tocar uno abre el plan o su chat. | Plan borrado: “Ya no está disponible”. |
| Reportes (admin) | Resumen del plan o mensaje reportado y opción de borrarlo. | Los que ya existen. |

Todas llevan carga y error con reintento. La primera vez que alguien publica o confirma, ve consejos de seguridad y declara que tiene 18 años o más.

**Diferencias entre Android y iOS:** teclado en el chat, botón atrás con cambios sin guardar y aspecto del selector de hora.

## Datos y permisos

| Elemento | Cambio | Quién lee / quién escribe |
| --- | --- | --- |
| `plans` (tabla nueva) | Organizador, campus, título, categoría, lugar, hora, detalles, cupo, cuántos van, visibilidad y estado | Leen los confirmados y, según la visibilidad, el mismo campus o los amigos del organizador. Escribe el organizador; el admin puede borrar. |
| `plan_attendees` (tabla nueva) | Persona, estado (va, se salió, la sacaron) y hasta dónde leyó el chat | Leen uno mismo, sus amigos y los demás confirmados. Se escribe solo con las funciones de abajo. |
| `plan_messages` (tabla nueva, en tiempo real) | Autor, texto y hora | Leen y escriben los confirmados; se cierra 24 horas después del plan. El admin solo lee mensajes con reporte abierto. |
| `join_plan`, `leave_plan`, `remove_attendee` (funciones nuevas) | Revisan cupo, visibilidad, bloqueo y expulsión en un solo paso | Cuentas registradas; sacar gente, solo el organizador. |
| `adult_confirmations` (tabla nueva) | Fecha en que la persona declaró tener 18 o más | Solo su dueño. |
| `reports` y su aviso al admin | Tipos nuevos `plan` y `plan_message` | Sin cambios de permisos. |
| `notifications` | Avisos creados por la base y recordatorio con el programador que ya usa el push | Sin cambios de permisos. |

- **Límites en la base:** cupo, 3 planes activos, 14 días, declaración de 18+ y filtro de lenguaje ofensivo se cumplen en Supabase, no solo en la pantalla.
- **Bloqueo con el organizador:** en cualquier dirección, no se ven sus planes. Si ya había confirmado, la persona sale del plan.
- **Bloqueo entre asistentes:** ninguno ve el nombre ni los mensajes del otro. A quien bloqueó se le avisa antes de confirmar; al bloqueado no se le dice nada.
- **Avisos del chat:** máximo uno sin leer por plan y persona, para no mandar un push por cada mensaje.
- **Versiones instaladas:** no se rompen, porque las tablas son nuevas. Un aviso que no conozcan lleva a la bandeja de notificaciones.
- **Datos personales nuevos:** a qué planes va cada quien, mensajes de grupo y declaración de edad. Se actualizan privacidad, términos y fichas de tienda.
- **Borrado de cuenta:** borra tus planes con su chat, tus confirmaciones y tus mensajes.

## Dependencias y choques con otros specs

El backend de planes espera al de comunidad, que crea los campus. Con los demás no hay dependencia, pero sí archivos y reglas en común. Solo comunidad está aprobado; roomies, raites y foro siguen en borrador.

| Spec | Dependencia o choque | Propuesta |
| --- | --- | --- |
| [Comunidad](https://claude.ai/artifact/KF93KCGESbbUMDnEyvfvpS) | Planes usa `campuses` y `profiles.campus_id` | Migración de planes después de la suya |
| [Comunidad](https://claude.ai/artifact/KF93KCGESbbUMDnEyvfvpS) | Su carrusel “Foráneos como tú” también va arriba del feed | “Planes de hoy” va debajo, y se programa cuando el carrusel esté en `main` |
| [Roomies](https://claude.ai/artifact/4m5igM4zgizHJsPageLJzV) | Los dos agregan tipos de reporte y cambian el aviso al admin. Si cada migración los reescribe por su cuenta, la segunda borra lo de la primera | Una migración a la vez, y cada una conserva los tipos anteriores |
| [Roomies](https://claude.ai/artifact/4m5igM4zgizHJsPageLJzV) y [raites](https://claude.ai/artifact/Bf7BMzqEdVjBpLEqRmw7B3) | Los tres piden declarar 18+, y cada borrador la guarda por su lado | Una sola declaración para las tres, en `adult_confirmations`; la crea la primera función que llegue a `main` |
| [Raites](https://claude.ai/artifact/Bf7BMzqEdVjBpLEqRmw7B3) | Exige verificar el correo de la uni; planes no | Planes sale sin verificación. Si quieres exigirla, se reutiliza la entrega de raites y planes espera a que esté lista |
| [Raites](https://claude.ai/artifact/Bf7BMzqEdVjBpLEqRmw7B3) | Usa chat de dos personas y también necesita elegir día y hora | El chat grupal vive solo aquí. El selector de día y hora se hace una vez y se comparte |
| [Foro](https://claude.ai/artifact/4e6QZUCZ37zYRieqMhMeYm) | Su categoría “Vida social” se encima con planes | En el foro van recomendaciones; lo que tiene fecha y lugar va en Planes. “Nueva pregunta” enlaza a Planes cuando las dos estén en `main` |
| Todos | Menú lateral, feed, notificaciones y tipos de Supabase | UI/UX define una sola navegación, y esos archivos los cambia un PR a la vez |

## Criterios de aceptación

1. Una cuenta sin amigos ve los planes por venir de su campus, ordenados por hora, y ninguno de otro campus.
2. Un plan “Solo amigos” no le llega a quien no es amigo del organizador ni está confirmado, ni consultando la base directamente.
3. Sin título, lugar u hora, o con una hora pasada o a más de 14 días, no se publica y la app dice qué corregir.
4. El cuarto plan activo se rechaza, también llamando directo a la base.
5. Si dos personas confirman al mismo tiempo el último lugar, entra una y la otra ve “Ya se llenó”.
6. Quien no ha confirmado ve cuántos van y qué amigos suyos van, pero no puede leer el chat ni la lista completa, ni consultando la base directamente.
7. Un mensaje aparece en la pantalla de otro confirmado sin recargar, con el nombre de quien lo escribió.
8. Quien se sale o es sacado deja de poder leer y escribir en el chat. Quien fue sacado no puede volver a confirmar.
9. Pasadas 24 horas de la hora del plan, el chat se puede leer, pero no acepta mensajes.
10. Con un bloqueo entre organizador y asistente, el plan desaparece para el asistente. Con un bloqueo entre dos asistentes, no ven nombre ni mensajes del otro.
11. Al publicar, solo los amigos del organizador que pueden ver el plan reciben aviso. Al cambiar hora o lugar, o al cancelar, lo recibe cada confirmado. Cuando alguien confirma, lo recibe el organizador. Tocar cualquiera abre el plan.
12. El recordatorio llega una sola vez, entre 65 y 55 minutos antes. Si el plan se publicó con menos de una hora, no hay recordatorio.
13. Diez mensajes seguidos generan un solo aviso para quien no ha abierto el chat.
14. Un plan o mensaje reportado llega a la cola del admin con su resumen, y los tipos de reporte anteriores siguen funcionando.
15. Sin declarar 18+, no se puede publicar ni confirmar, tampoco llamando directo a la base.
16. Borrar la cuenta elimina los planes, confirmaciones y mensajes de esa persona.
17. La política de privacidad, los términos y las fichas de tienda incluyen los datos nuevos.
18. Pasan `tsc`, `expo-doctor`, Jest y pgTAP.
19. El recorrido completo, con tres cuentas, funciona en un Android y en un iPhone.

## Reparto y orden

| Entrega | Agente | Depende de | Rama | Criterios |
| --- | --- | --- | --- | --- |
| 1. Diseño | `ui-ux-designer` | Spec aprobado | `feature/planes-diseno` | 1, 3, 6, 9, 10 |
| 2. Datos y permisos | `supabase-architect` | Spec aprobado y backend de comunidad en `main` | `feature/planes-backend` | 1 a 6, 8 a 16, 18 |
| 3. Privacidad y términos | `security-compliance` | 2 | `feature/planes-privacidad` | 17 |
| 4. Planes y confirmación | `app-developer` | 1, 2 y feed de comunidad en `main` | `feature/planes-app` | 1 a 6, 10, 11, 14, 15, 18 |
| 5. Chat grupal | `app-developer` | 4 | `feature/planes-chat` | 6 a 10, 13, 14, 18 |
| 6. Android | `android-developer` | 5 | `feature/planes-android` | 19 |
| 7. iOS | `ios-developer` | 5 | `feature/planes-ios` | 19 |

`spec-reviewer` revisa cada PR antes de que le llegue a Jp. La entrada en el menú y el feed se activa con la entrega 5, para que nadie confirme un plan sin chat.

**Archivos comunes:** ninguna entrega toca `package.json` ni la parte común de `app.config.js`. El día se elige con botones y la hora con el selector que la app ya usa.

**Cuándo empieza:** la guía pide terminar una función completa antes de llevar varias en paralelo. El desarrollo arranca cuando comunidad haya pasado por todo el flujo, salvo que Jp decida adelantarlo.

## Riesgos y pendientes

- **Seguridad en persona:** cualquiera puede declarar que es de CETYS y ver los planes de ese campus. Lo reducen el lugar público, la lista privada, sacar gente, bloquear y reportar, pero no lo evitan. Verificar el correo de la uni lo reduciría más.
- **Moderación:** alguien tiene que revisar los reportes a diario durante el piloto. Lo asigna Jp.
- **Lista vacía:** sin planes reales, la pantalla desanima. Conviene que Jp o alguien del campus arme 3 o 4 planes de verdad la primera semana.
- **Avisos push:** falta validarlos en un teléfono, y salen con hasta un minuto de retraso. El recordatorio y el chat dependen de ellos.
- **Legal:** los términos ya cubren encuentros entre personas, pero falta su revisión legal y definir la edad mínima de la app. Lo decide Jp.
- **iPhone:** la validación necesita la cuenta de Apple Developer.

## Foto del plan

La pidió Jp el 2026-12-25, después de probar la app en su Android.

- Quien organiza puede agregar una foto al armar o editar el plan. Es opcional: sin ella sale la ilustración de la categoría.
- Se ve en la tarjeta (Planes, Mis planes y «Planes de hoy») y en el detalle.
- Se guarda en el bucket privado `plan-photos` y se abre con enlaces temporales. La ve quien puede ver el plan, y un admin solo si el plan tiene un reporte abierto; la cola de reportes la muestra.
- Al cambiarla, quitarla, borrar el plan como admin o borrar la cuenta, se borra el archivo.

Criterios:

20. Un plan se puede publicar con y sin foto; al editarlo se puede cambiar o quitar, y la foto anterior deja de existir.
21. Quien no puede ver el plan no puede abrir su foto, ni consultando la base directamente.
22. Si la foto no se sube, el plan no se publica, no se pierde lo escrito y se puede quitar la foto y seguir.
23. Un plan “Mi campus” usa la hora de la ciudad del campus, aunque el teléfono esté en otra zona; uno “Solo amigos” usa la del teléfono. Si no coinciden, el formulario dice cuál es. Al editarlo se conserva la que ya tenía.

## Diseño

[Maquetas](https://claude.ai/artifact/GTQkkYmTe6Dk4XDWxRmw9E) con el estilo del [rediseño](2026-12-23-rediseno.md). Los datos son de ejemplo.

Lo que cambió al programar la entrega 4:

- «Por venir» y «Mis planes» son dos pestañas de la misma pantalla, como pide la tabla de Pantallas, en lugar de un enlace en el encabezado.
- La tarjeta dice quién organiza.
- «Puede que no veas a todas las personas de la lista» sale siempre a quien va, para no delatar un bloqueo.
- Las pantallas y sus entradas en el menú, Inicio y Mensajes salen solo con `EXPO_PUBLIC_PLANES_ENABLED=true`.

Lo que cambió al programar la entrega 5:

- «Planes de hoy» es la franja de hasta 5 tarjetas con «Ver todos», como pide la tabla de Pantallas, en lugar de una sola tarjeta.
- En Mensajes, la segunda sección se llama «Personas», porque también salen mentores y no solo amigos. Los títulos salen solo si hay chats de planes.
- El chat de un plan cancelado se abre desde el plan; ya no sale en Mensajes.
