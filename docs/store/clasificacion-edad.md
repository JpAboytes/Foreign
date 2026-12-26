# Clasificación por edad y declaraciones: respuestas propuestas

Estado: propuesta para revisión del dueño (2026-12-26). Los cuestionarios cambian con frecuencia; reconfirmar cada pregunta en la consola al capturarla.

## Hechos del código relevantes
- Contenido generado por usuarios (UGC): postales, comentarios, foro, lugares del mapa con fotos, anuncios y perfiles. Se publica de inmediato. Un filtro de palabras rechaza textos ofensivos en la app y en la base de datos (`utils/contentFilter.ts`, migración `20261205000023`); las imágenes no se filtran.
- Chat directo entre usuarios (amigos, mentores, y quien maneja con sus pasajeros aceptados en un raite) y chat grupal de hasta 30 personas entre quienes van a un plan. Puede incluir texto libre.
- Ubicación: el mapa lee la ubicación solo en uso. Se comparte con otros usuarios solo (a) el lugar que el usuario publica a propósito (visible a todos) y (b) en una solicitud de raite, el destino y el origen opcional, visibles solo para los amigos elegidos como destinatarios. No hay seguimiento en vivo ni ubicación en segundo plano.
- Raites: viajes publicados entre personas con correo verificado de la misma universidad, con ciudad escrita a mano, sin coordenadas, pagos ni seguimiento en vivo. Pide declarar 18+, sin verificarlo. Facilita encuentros en persona: contestar que sí si el cuestionario lo pregunta.
- Planes: reuniones que arma una persona para su campus (elegido en el perfil, sin verificar) o para sus amigos, con lugar escrito a mano, sin coordenadas, pagos ni seguimiento en vivo. Pide declarar 18+, sin verificarlo. Facilita encuentros en persona entre desconocidos: contestar que sí si el cuestionario lo pregunta. La categoría «Fiesta» es contenido de usuarios; la app no promueve alcohol.
- Roomies y vivienda: anuncios de usuarios con zona escrita a mano, sin coordenadas ni pagos. La sección pide declarar 18+, sin verificarlo; no cambia por sí sola la edad mínima de la app.
- Moderación existente: reportar contenido o usuario (motivos: spam, acoso o discurso de odio, contenido sexual o violento, información falsa, otro), bloquear usuarios (con lista en la app), cola de reportes para admin, aceptación de Términos al registrarse (fecha y versión guardadas), borrado de cuenta in-app.
- Sin compras, sin publicidad, sin apuestas, sin acceso web abierto, sin contenido propio con violencia, sexo o drogas (el contenido de ese tipo solo podría venir de usuarios).

## Apple: cuestionario de clasificación (App Store Connect)
Preguntas según [la ayuda de Apple](https://developer.apple.com/help/app-store-connect/reference/age-ratings). Las de redes sociales son [obligatorias desde septiembre de 2026](https://developer.apple.com/news?id=tlur8uvi).

| Pregunta | Respuesta propuesta | Motivo |
|---|---|---|
| Controles parentales | No | |
| Verificación de edad (Age Assurance) | No | Solo se pide declarar 18+ en algunas secciones |
| Acceso web sin restricciones | No | |
| Contenido generado por usuarios | **Sí** | Postales, foro, mapa, anuncios, perfiles |
| Redes sociales | **Sí** | Inicio reparte postales de otras personas y se pueden contestar |
| Redes sociales apagadas para menores de 13 | No | La app no consulta el rango de edad |
| Mensajes y chat | **Sí** | Chat directo; chat grupal si se enciende Planes |
| Ubicación compartida | **Sí** | «Pedir raite» comparte recogida y destino con las amistades elegidas |
| Publicidad | No | |
| Citas y relaciones | No | Las sugerencias son para hacer amistades, por campus, estado e intereses |
| Lenguaje, terror, alcohol o drogas, violencia, armas, contenido sexual, temas maduros | Ninguna | La app no trae contenido propio de estos tipos |
| Información médica, salud o bienestar | Ninguna | El foro tiene la categoría «Salud», pero es contenido de usuarios |
| Apuestas, apuestas simuladas, concursos, cajas de botín | No | |

Resultado esperado: **13+**, porque Apple pone ahí a las apps con funciones de redes sociales. Si se decide que la app es solo para mayores de 18, se puede elegir una clasificación más alta que la calculada.

Requisitos de la guía 1.2 (UGC):
- Filtro de contenido objetable: sí para textos, no para imágenes.
- Reportar y bloquear: sí.
- Términos que prohíben contenido objetable, aceptados al registrarse: sí.
- Respuesta a reportes en 24 h: hay cola de moderación; falta decidir quién la revisa a diario (Duda 3).
- Contacto visible: página de soporte publicada; falta un correo real.

## Google Play: cuestionario IARC
Categoría: **Redes sociales, comunicación, o mensajería** (no "Juego"). Respuestas propuestas:

| Pregunta | Respuesta propuesta |
|---|---|
| Violencia, sexualidad/desnudez, lenguaje vulgar, sustancias controladas, miedo | No (contenido propio) |
| ¿Los usuarios pueden interactuar o intercambiar contenido? | **Sí** |
| ¿Se comparte la ubicación del usuario con otros usuarios? | **Sí, limitado**: raite a amigos elegidos y lugares publicados por el usuario (Duda 2) |
| ¿Se pueden hacer compras digitales? | No |
| ¿Contiene publicidad? | No |
| Apuestas / juegos de azar | No |
| Moderación del contenido de usuarios | Filtro de palabras antes de publicar, reportes, bloqueo y revisión del equipo |

Resultado esperado: IARC suele dar **Teen / PEGI 12 / ESRB Teen / "Interacción de usuarios" y "Comparte ubicación"** como descriptores. Aceptar el resultado de la calculadora.

## Google Play: otras declaraciones (Contenido de la app)
| Declaración | Respuesta propuesta |
|---|---|
| Política de privacidad | `https://jpaboytes.github.io/Foreign/privacidad/` |
| Anuncios | No contiene |
| Acceso a la app | Restringido: requiere cuenta. Usuario demo e instrucciones en `cuenta-demo.md` |
| Público objetivo | **18 años o más** (Duda 1). Evita las reglas de Familias |
| Seguridad de los datos | `privacidad-tiendas.md` |
| Eliminación de cuenta | `https://jpaboytes.github.io/Foreign/borrar-cuenta/` |
| ID de publicidad | No se usa. Confirmar en el build que ninguna librería agregue el permiso `AD_ID` |
| App de noticias, gubernamental, financiera o de salud | No |
| Permisos sensibles | Ninguno pide formulario: ubicación solo en uso y fotos con el selector del sistema |

### Estándares de seguridad infantil
[Google los exige](https://support.google.com/googleplay/android-developer/answer/14747720) a toda app de la categoría Social:

| Requisito | Estado |
|---|---|
| Página pública que prohíba el abuso y la explotación sexual infantil y nombre a la app | `https://jpaboytes.github.io/Foreign/seguridad-infantil/` (borrador, sin revisión legal) |
| Forma de reportar dentro de la app | Sí |
| Actuar al confirmar material de abuso | Sí: un admin puede borrar el contenido y la cuenta |
| Reportar casos confirmados a NCMEC o a la autoridad | Compromiso del dueño: lo certifica al llenar el formulario |
| Persona de contacto, con nombre y correo | PENDIENTE del dueño |

## Dudas para el dueño
1. Edad mínima y público objetivo. La app apunta a estudiantes de nivel superior, así que se propone público objetivo **18+** (y clasificación de contenido 13+ por UGC) o, si se acepta preparatoria, 13+/16+. Falta decidirlo con asesoría legal y reflejarlo en términos y política.
2. Compartir ubicación: confirmar la descripción propuesta (solo lugares publicados y raites a amigos) al responder ambos cuestionarios.
3. ¿Quién revisa la cola de reportes todos los días? Los términos ofrecen actuar en 24 horas.
4. Si algún revisor pide más restricción (por ejemplo, ocultar chat a menores), ¿se acepta subir la clasificación?
