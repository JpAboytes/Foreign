# Spec: Comunidad desde el día uno

- **Estado:** en desarrollo
- **Aprobado por Jp:** 2026-12-23, en el [hilo del proyecto](https://claude.ai/code/project/chan_01BSiVM2oitC2Ekdw7MQriWL?thread=cmsg_01BSiVM2oitC2Ekdw7MQriWL2CsrrPuDkWEf2rzgQVvnTS)
- **Documento comentable:** https://claude.ai/artifact/KF93KCGESbbUMDnEyvfvpS

## Resumen y decisiones aprobadas
Al registrarte eliges tu campus. Con eso, Foreign te sugiere foráneos como tú, te muestra el mapa de tu ciudad y deja de depender de que ya tengas amigos.

1. **Los lugares nuevos son visibles para la comunidad.** Quien publica puede cambiarlo a «Solo amigos».
2. **Todos aparecen en sugerencias desde el inicio.** Hay un interruptor en Configuración para salirse.
3. **El piloto es en CETYS.** La lista arranca con CETYS y las universidades que ya están en la app; las demás se agregan en la base, sin publicar otra versión.

## Problema y objetivo
- **Mapa:** solo muestra tus lugares y los de tus amigos.
- **Gente:** la pantalla de amistades lista a todos por nombre; origen e intereses no se usan para sugerir.
- **Universidad:** 5 opciones y «Otra», que junta escuelas distintas. Quien entra con Google o Apple no pasa por ese formulario y su feed de universidad queda vacío.
- **Mentores:** a quien no tiene calificación se le muestran 4.5 estrellas inventadas.

**Objetivo:** que una persona nueva, sin amigos en la app, vea gente afín y lugares cerca de su campus en su primera sesión.
**Señal de éxito:** al menos 40% de las cuentas nuevas envía una solicitud de amistad o abre un lugar en su primer día. La meta es una suposición: aún no hay uso real.

## Alcance
**Entra:**
- Campus, estado de origen e intereses, también para Google y Apple.
- «Foráneos como tú», con el motivo de cada sugerencia.
- Mapa con lugares de la comunidad cerca de tu campus, con filtros por alcance y categoría.
- Quitar las estrellas inventadas.
- Dos fallas del mapa: la descripción de un lugar nuevo no se guarda, y sin permiso de ubicación se queda cargando.

**Queda fuera:** calificar mentores, verificar el correo de la universidad, roomies, raites programados, eventos, chat grupal, cambios al foro y sugerencias con IA.

## Pantallas
| Pantalla | Qué cambia |
|---|---|
| Completa tu perfil (nueva) | Una vez, a quien no tenga campus. Campus con buscador, estado de origen e intereses. «Mi universidad no está» permite escribirla. Se puede saltar. |
| Registro y editar perfil | Mismo selector de campus y lista de estados. |
| Feed | Carrusel «Foráneos como tú» con foto, nombre, motivo y Agregar. «Ver todos» abre la lista. |
| Foráneos como tú (nueva) | Lista completa. Tocar a alguien abre su perfil, donde se puede reportar o bloquear. |
| Mapa | Abre en tu ubicación o, sin permiso, en tu campus. Filtros: Comunidad, Mi uni, Amigos y categoría. |
| Agregar lugar | Categoría y visibilidad. Avisa: «No publiques tu casa ni la de alguien más». |
| Detalle de lugar | Promedio y número de calificaciones. |
| Mentores | Sin calificación dice «Nuevo». |
| Configuración | Interruptor «Aparecer en sugerencias». |

Cada pantalla lleva estados de carga, error y vacío. Sin sugerencias, el carrusel invita a completar el perfil.

**Diferencias entre Android y iOS:** permiso de ubicación, botón atrás (Android) y entrada con Apple (iOS).

## Datos y permisos
Migración `20261223000028_comunidad_dia_uno.sql`.

| Elemento | Cambio | Quién lee / quién escribe |
|---|---|---|
| `campuses` | Universidad, siglas, campus, ciudad, estado, coordenadas y activo | Todos leen los activos, también sin sesión / solo admin |
| `profiles.campus_id`, `origin_state`, `discoverable` | Opcionales; `discoverable` es verdadero por defecto | Usuarios con sesión / cada quien el suyo |
| `profiles.university` | Se conserva; con campus son sus siglas, sin campus el texto que escriba la persona | Igual que hoy |
| `map_locations.visibility` | `community` (por defecto) o `friends` | Según visibilidad / el autor |
| `suggest_people(p_limit)` | Sugerencias ordenadas con su motivo | Solo con sesión |

- **Puntos:** mismo campus 3, mismo estado 2, cada interés en común 1 (máximo 3). Mínimo 1 punto. «Extranjero» no suma como mismo estado.
- **Sin nombre:** una cuenta sin nombre no aparece en sugerencias; «Completa tu perfil» lo pide si falta (pasa con algunas altas de Apple).
- **Lugares anteriores a la migración:** se quedan en «Solo amigos», como se veían cuando se guardaron.
- **Amistades:** al responder una solicitud solo se puede cambiar su estado, porque la amistad da acceso a lugares privados.
- **Para la app:** `photo_url`, `university` y `origin_state` de `suggest_people` pueden venir nulos aunque los tipos digan `string`.
- **Cerca de tu campus:** 30 km o menos. Sin campus, desde la ubicación del teléfono.
- **Bloqueos y moderación:** los bloqueos en cualquier dirección ocultan sugerencias y lugares. Un admin ve todos los lugares.
- **`discoverable`** quita a la persona de sugerencias y de la lista de amistades. Su nombre y perfil siguen visibles en lo que publique.
- **Versiones instaladas:** las columnas nuevas son opcionales o tienen valor por defecto, y `university` se conserva.
- **Datos personales nuevos:** campus y estado de origen; actualizan privacidad y fichas de tienda.

## Criterios de aceptación
1. Una cuenta nueva de correo, Google o Apple sin campus ve «Completa tu perfil» una sola vez y puede saltarla.
2. Agregar un campus en la base lo muestra en el selector sin publicar otra versión.
3. Con 5 usuarios de prueba, el orden coincide con los puntos y cada tarjeta muestra un motivo verdadero.
4. Nunca aparecen amigos, solicitudes pendientes, bloqueados ni personas con el interruptor apagado.
5. Un usuario sin amigos ve los lugares de la comunidad a 30 km de su campus.
6. Un lugar «Solo amigos» no llega a quien no es amigo, ni consultando la base directamente.
7. Con el permiso de ubicación negado, el mapa abre en el campus; sin campus, en una vista general de México.
8. La descripción escrita al agregar un lugar aparece en su detalle.
9. Ningún mentor sin calificación muestra estrellas.
10. Pasan `tsc`, `expo-doctor`, Jest y pgTAP para lugares, campus y sugerencias.
11. El recorrido completo funciona en un Android y en un iPhone reales.
12. La política de privacidad y las fichas de tienda mencionan campus, estado de origen y sugerencias.

## Reparto y orden
| Entrega | Agente | Depende de | Rama | Criterios |
|---|---|---|---|---|
| 1. Estrellas | `app-developer` | Nada | `agents/2026-12-23-mentores-sin-estrellas` (#105) | 9 |
| 2. Diseño | `ui-ux-designer` | Spec aprobado | [Maquetas](https://claude.ai/artifact/TV2jZyvv9meEhgVf7xhZBA); Jp las aprueba antes de programar pantallas | |
| 3. Datos y permisos | `supabase-architect` | Spec aprobado | `feature/comunidad-backend` | 2, 3, 4, 5, 6, 10 (parte de datos) |
| 4. Campus y perfil | `app-developer` | 2 y 3 | `feature/comunidad-perfil` | 1, 2 |
| 5. Foráneos como tú | `app-developer` | 4 | `feature/comunidad-sugerencias` | 3, 4 |
| 6. Mapa | `app-developer` | 4 | `feature/comunidad-mapa` | 5, 6, 7, 8 |
| 7. Privacidad | `security-compliance` | 3 | `feature/comunidad-privacidad` | 12 |
| 8. Android | `android-developer` | 4, 5 y 6 | `feature/comunidad-android` | 11 |
| 9. iOS | `ios-developer` | 4, 5 y 6 | `feature/comunidad-ios` | 11 |

**Archivos comunes:** ninguna entrega necesita cambiar `package.json` ni la parte común de `app.config.js`.

## Riesgos y pendientes
- La validación en iOS necesita la cuenta de Apple Developer (Jp).
- Antes de invitar gente al piloto hacen falta lugares y mentores reales cargados.
- Las fotos de un lugar «Solo amigos» viven en un bucket público: quien tenga la URL exacta puede abrirlas, aunque la app y la base no la entreguen.
