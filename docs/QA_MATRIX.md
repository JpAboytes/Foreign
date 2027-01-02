# Foreign — matriz de regresión (pruebas en celular)

Actualizada: 2027-01-02.

## Cómo usarla

- Elige una sesión según lo que tengas a la mano y baja en orden: lo primero es lo más importante.
- En «Android» y «iPhone» cambia «Sin probar» por `OK 2027-MM-DD` o `FALLA 2027-MM-DD`. Si falla, anota pasos, qué esperabas, qué salió y el build.
- Builds de Android en EAS: 1.1.0 del commit `af26323` (2026-12-29). APK `prueba-tienda` (versionCode 4, el que se instala en el celular) y AAB `production` (versionCode 5, el de Play).
- **Ese build no trae los PR #220 a #239 ni #241** (#219 sí va). Las filas con **(build nuevo)** no se pueden dar por probadas ahí: genera antes otro `prueba-tienda`.
- iPhone: entre los 5 builds más recientes consultados no hay uno de iOS de este proyecto.
- El 2026-12-29 Jp probó un APK 1.1.0 y lo dio por bueno (L170). Como no dice qué flujos recorrió, ninguna fila se marca como probada por eso.
- Usa cuentas de prueba para lo que borra o bloquea. Los builds de EAS usan la base real.

**Marcas:** `[web]` lo recorre `MyApp/e2e-web/` en el navegador (entero o en parte). `[M01]` a `[M06]` hay flujo en `MyApp/.maestro/` (escritos, sin ejecutar). Ninguna sustituye la prueba en el celular.
«L93» es la línea 93 del roadmap [en el commit `152588c`](https://github.com/JpAboytes/Foreign/blob/152588c4ceefd3fb8322ee64f24939b6e32d1c51/docs/PRODUCTION_ROADMAP.md?plain=1), no del actual.

## 1. Un teléfono

| Nº | Flujo y pasos | Qué debe pasar | Android | iPhone | Origen |
|---|---|---|---|---|---|
| 1 | **Registro con correo** `[web]` `[M01]`. Pestaña «Registrarme», llena todo, acepta los términos, «Crear cuenta». Abre también los enlaces de términos y privacidad. Repite una vez en modo avión. | Entra, o pide abrir el enlace del correo y ese enlace abre la app. Los enlaces legales cargan. Si falla, mensaje en español y no se borra lo escrito. | Sin probar | Sin probar | L89, L108, L112-L113 |
| 2 | **Alta y segunda entrada con Google.** «Registrarme con Google», acepta términos, «Cerrar sesión» y «Continuar con Google». | Crea la cuenta una sola vez y vuelve a entrar en ella. | OK 2026-12-26 | Sin probar (fila 40) | L75 |
| 3 | **Entrar y cerrar sesión** `[web]` `[M02]`. «Iniciar sesión», «Entrar». Cierra la app y ábrela. Luego menú → «Cerrar sesión». Prueba también una contraseña mala. | La sesión sigue al reabrir; al cerrar vuelve al acceso; los errores salen en español. | Sin probar | Sin probar | L109, L112 |
| 4 | **Recuperar contraseña.** «¿Olvidaste tu contraseña?» → «Enviar enlace» → abre el correo con la app cerrada y otra vez con la app abierta → «Guardar contraseña». Después, deja una recuperación a medias y entra con tu contraseña. | El enlace abre la app en la pantalla de contraseña nueva y se puede entrar. Requiere que estén dadas de alta las Redirect URLs (L75). | Sin probar | Sin probar | L75, L111, L114 |
| 5 | **Borrar cuenta** `[web]` `[M06]`. Con una cuenta que tenga foto y una postal: menú → «Configuración» → «Eliminar cuenta». Primero con contraseña mala, luego la buena. Repite con una cuenta de Google. | Con la mala dice «Contraseña incorrecta.»; con la buena vuelve al acceso y ya no deja entrar. Con Google no pide contraseña. | Sin probar | Sin probar | L93 |
| 6 | **Completar y editar perfil.** En una cuenta sin campus, «Completa tu perfil» → «Guardar y continuar». Luego «Editar perfil»: cambia solo el nombre y guarda. Cambia la foto. | No se borran estado ni gustos; el campus no regresa al anterior; la foto nueva se ve. | Sin probar (build nuevo) | Sin probar | L95, L116, L138-L139; #222, #229 |
| 7 | **Mandar postal** `[web]` `[M03]`. Botón central → «Tomar foto» y, otra vez, «Elegir de mis fotos» → texto → «Mandar postal». | Pide permisos en español y la postal sale en «Inicio» con su foto. | Sin probar | Sin probar | L77 |
| 8 | **Borrar postal.** Abre una tuya → «Borrar postal». | Desaparece de «Inicio» y de tu perfil, también al reabrir. | Sin probar | Sin probar | L77-L78 |
| 9 | **Foro** `[web]` `[M04]`. «Foro» → categoría → «Preguntar» o «Hacer la primera» → «Publicar pregunta». Búscala sin acentos en «Buscar en el foro». | Sale publicada y el buscador la encuentra. | Sin probar | Sin probar | L157 |
| 10 | **El mapa carga.** Pestaña «Mapa» con el APK. | Se dibuja el mapa (no queda gris). | OK 2026-12-28 | Sin probar | L165 |
| 11 | **Lugares.** «Agregar lugar» → mantén presionado el punto → nombre, fotos, categoría, «¿Quién lo ve?», calificación → «Guardar lugar». Cambia filtros. Niega la ubicación una vez. | El lugar sale con fotos y descripción; sin permiso muestra tu campus y no se queda cargando. | Sin probar | Sin probar | L77, L147 |
| 12 | **Filtro de groserías.** Escribe una grosería en una postal, una pregunta y un mensaje. Escribe «Culiacán» y «computadora». | Las groserías se rechazan con un aviso en español; las palabras normales pasan. | Sin probar | Sin probar | L89 |
| 13 | **Roomies: publicar y administrar.** Menú → «Roomies y vivienda» → «Publicar» con fotos (confirma 18 años). En «Mis anuncios»: editar, pausar, activar, «Ya se ocupó», borrar. | Cada cambio se ve al momento y con las fotos correctas. | Sin probar (build nuevo) | Sin probar | L149-L151; #237 |
| 14 | **Planes: armar y cancelar.** Menú → «Planes» → «Armar plan» con y sin foto → «Publicar plan» → edítalo → «Cancelar plan». | El plan sale con la hora correcta y al cancelar deja de estar activo. | Sin probar | Sin probar | L158 |
| 15 | **Verificar correo universitario.** Perfil → verificar correo → «Enviar código» → escribe el código. | Llega el correo y el perfil muestra «Correo verificado». | OK 2026-12-25 | Sin probar | L152, L160 |
| 16 | **Solicitar universidad** que no está: en el campus, «Solicitar mi universidad», con un correo de dominio nuevo. | Llega el código; queda «Estamos revisando tu universidad». Se resuelve en la fila 35. | Sin probar (build nuevo) | Sin probar | L160-L162; #228, #241 |
| 17 | **Aspecto y fluidez.** Recorre acceso, «Inicio», «Foro», «Mentor», «Mapa» y perfil; desliza las postales (idealmente con 100). Activa TalkBack o VoiceOver un rato. | Nada cortado ni tapado, sin trabones; el lector dice el nombre de cada botón. | Sin probar | Sin probar | L66, L125, L148 |
| 18 | **Buscadores y mentores.** Busca «jose» en «Mensajes» y mentores; «cafe» en los chats de planes. Cambia entre «Todos» y «Mi universidad». | Encuentra «José» y «Café»; la lista corresponde al filtro elegido. | Sin probar (build nuevo) | Sin probar | L121-L122, L135-L136; #224 |

## 2. Dos teléfonos o dos cuentas

A y B son dos cuentas distintas.

| Nº | Flujo y pasos | Qué debe pasar | Android | iPhone | Origen |
|---|---|---|---|---|---|
| 19 | **Amistad** `[web]`. A: «Solicitudes de amistad» → «Agregar» a B. B: «Aceptar». Repite con otras cuentas agregándose los dos a la vez. | Llega el aviso, quedan amigos y no hay dos solicitudes pendientes. | Sin probar | Sin probar | L143-L144 |
| 20 | **Chat en vivo** `[web]` `[M05]`. «Mensajes» → B. A abre el chat vacío y B escribe primero. Contesten. Pon la app de A en segundo plano, escribe desde B y regresa. | Los mensajes llegan sin reabrir y no se repiten ni faltan. | Sin probar | Sin probar | L81-L82, L84 |
| 21 | **Push de mensaje.** Acepta notificaciones. Con la app de A cerrada, B escribe. A toca el aviso. | Llega el push y abre ese chat con el nombre de B. Si en Android no llega ninguno, revisar la configuración de FCM en EAS (`GOOGLE_SERVICES_JSON`). | Sin probar | Sin probar | L79, L85, L123 |
| 22 | **Leído solo si se vio.** A abre el chat con B y luego, tocando un push, el de C. B escribe otra vez. | El mensaje de B queda como pendiente en «Mensajes» de A. | Sin probar (build nuevo) | Sin probar | L83; #239 |
| 23 | **Otros avisos.** B contesta a A en el foro y en una postal, y manda y cancela solicitud varias veces. Con mucho chat de por medio, abre las notificaciones. | Un solo aviso y push por acción, dicen quién fue y abren su pantalla; las solicitudes no quedan tapadas por el chat. | Sin probar | Sin probar | L118-L119, L124, L141 |
| 24 | **Cerrar sesión y push.** A cierra sesión (y otra vez sin red). B le escribe. Luego entra C en ese teléfono. | El teléfono ya no muestra los mensajes de A. | Sin probar (build nuevo) | Sin probar | L85, L109-L110; #236 |
| 25 | **Reportar** `[web]`. A reporta postal, respuesta, pregunta, perfil, lugar y un mensaje de B (mantener presionado). | Cada uno pide motivo y dice «Reporte enviado». Se revisan en la fila 32. | Sin probar | Sin probar | L89 |
| 26 | **Bloquear y desbloquear** `[web]`. A bloquea a B. Revisa inicio, foro, mensajes, mentores y avisos; B intenta escribir. A: «Configuración» → «Usuarios bloqueados» → «Desbloquear». | Desaparece lo de B, B no puede mandar mensajes; al desbloquear vuelve. | Sin probar | Sin probar | L84, L89-L90, L118, L135 |
| 27 | **Comunidad.** Con dos cuentas del mismo campus: «Foráneos como tú» en «Inicio», perfil del otro, apagar «Aparecer en sugerencias», lugar «Solo amigos». | Se sugieren entre sí; apagado ya no aparece; un no amigo no ve el lugar. | Sin probar (build nuevo) | Sin probar | L142, L147; #223 |
| 28 | **Pedir raite a amigos (mapa).** A: «Mapa» → «Pedir raite» → punto → «Elegir amigos». B: toca el aviso y «Aceptar». Prueba también cancelar. | B ve la solicitud y la ruta, y al aceptar pueden platicar. Tocar una cancelada no deja la app trabada. | Sin probar (build nuevo) | Sin probar | L153-L154; #231 |
| 29 | **Chat con mentor.** A: «Mentor» → «Ver mentor» → «Enviar mensaje». El mentor contesta desde «Recibidos» o «Mensajes». Si A no manda nada, el mentor no debe ver chat vacío. | Se entregan en los dos sentidos. | Sin probar | Sin probar | L127, L137 |
| 30 | **Roomies entre dos.** B contesta «Mis hábitos», abre el anuncio de A, «Escribirle a…», y lo reporta. | Muestra compatibilidad, abre el chat con borrador y el reporte llega al panel. | Sin probar | Sin probar | L149 |
| 31 | **Planes entre tres cuentas.** A arma, B y C «Yo jalo», chat del plan, B «Salirme», A saca a C, A cancela. Incluye el aviso de una hora antes. | Lista, cupo, chat y avisos coinciden en los tres; quien sale ya no ve el chat. | Sin probar | Sin probar | L158 |

## 3. Admin real

Usa una cuenta con rol de admin; al entrar cae en el panel. Prepara antes los reportes (filas 25 y 30) y la solicitud (fila 16). Borra solo contenido de prueba.

| Nº | Flujo y pasos | Qué debe pasar | Android | iPhone | Origen |
|---|---|---|---|---|---|
| 32 | **Cola de reportes** `[web]`. Con «Reportes» ya abierto antes, manda otro reporte, toca el push. Revisa texto y fotos; usa «Descartar», «Revisado» y borra cada tipo de contenido. | Llega el aviso, el reporte nuevo aparece, lo borrado no vuelve a salir. | Sin probar | Sin probar | L89, L96-L98, L117 |
| 33 | **Borrar desde el panel.** Elimina una postal, un lugar, una pregunta y una cuenta de prueba (con anuncio y plan con foto). | Desaparecen con sus fotos; si falla, dice el motivo. | Sin probar (build nuevo) | Sin probar | L77-L78, L93, L98, L115, L149; #238 |
| 34 | **Mentores.** «Agregar mentor», editar sus áreas y «Quitar». | La lista se actualiza sola; si no carga, deja reintentar. | Sin probar (build nuevo) | Sin probar | L99, L115, L128; #235 |
| 35 | **Universidades.** Revisa solicitudes: «Activar» una, «Unir» otra, «Rechazar» otra; agrega y retira un dominio. | Quien pidió recibe aviso y ve el resultado; puede verificar su correo si se activó. | Sin probar (build nuevo) | Sin probar | L99, L160; #235 |
| 36 | **Anuncio reportado.** En «Reportes», «Ocultar», «Restaurar» y borrar un anuncio de roomies. | El anuncio deja de verse o vuelve según la acción. | Sin probar | Sin probar | L149 |

## 4. Mala señal o modo avión

Un solo teléfono (con una segunda cuenta para preparar datos). Para simular «se guardó pero no llegó la respuesta», activa modo avión justo después de tocar el botón; no siempre sale a la primera.

| Nº | Flujo y pasos | Qué debe pasar | Android | iPhone | Origen |
|---|---|---|---|---|---|
| 37 | **Reintentar sin duplicar.** Corta la red al mandar: mensaje, respuesta de postal, pregunta y respuesta del foro, lugar, anuncio, plan y mensaje del plan. Vuelve la red y reintenta. | Cada cosa sale una sola vez y no se pierde lo escrito. | Sin probar (plan: build nuevo) | Sin probar | L129, L131, L150, L159; #220 |
| 38 | **Sin errores falsos.** Corta la red al aceptar amistad, dar «me gusta» a una respuesta y confirmar o salir de un plan. | La pantalla muestra lo que de verdad quedó y solo avisa si no se guardó. | Sin probar (build nuevo) | Sin probar | L132, L144, L156; #230, #233, #234 |
| 39 | **Abrir y navegar sin red.** Con modo avión abre «Inicio», «Foro», «Mensajes», notificaciones, perfil, «Usuarios bloqueados» y «Configuración». Toca «Reintentar» al volver la red. Con red lenta, borra una postal y refresca. | Avisa en español, no se queda cargando ni se vacía lo que ya se veía; no reaparece lo borrado. | Sin probar (build nuevo) | Sin probar | L90, L100, L128, L130, L133-L134; #221, #225 |

## 5. iPhone

Requiere primero un build de iOS (cuenta de Apple Developer y credenciales en EAS, L67). Además de estas filas, llena la columna «iPhone» de las secciones 1 a 4.

| Nº | Flujo y pasos | Qué debe pasar | Android | iPhone | Origen |
|---|---|---|---|---|---|
| 40 | **Apple y Google.** «Registrarme» con Apple y con Google; cierra sesión, entra otra vez y borra la cuenta creada con Apple. | Los dos entran (Google abre el navegador y regresa a la app) y el borrado termina. | No aplica | Sin probar | L66, L75 |
| 41 | **Propio de iOS.** Permisos de cámara, fotos, ubicación y notificaciones; hora y batería visibles arriba; teclado en chat y formularios; en iPad, una vuelta general; push con la app cerrada. | Textos de permiso en español, nada tapado y los push llegan. | No aplica | Sin probar | L79, L94, L110 |

## 6. Raites programados (apagados en `production`)

`EXPO_PUBLIC_RAITES_ENABLED` no está en los perfiles `production` ni `prueba-tienda` de `MyApp/eas.json`, así que esos APK/AAB no muestran «Raites». Usa un build del perfil `prueba`. No bloquean la salida con Raites apagado.

| Nº | Flujo y pasos | Qué debe pasar | Android | iPhone | Origen |
|---|---|---|---|---|---|
| R1 | **Publicar y cancelar.** Con correo verificado: «Raites» → «Publicar raite» → cancelar. | Sale en «Mis raites» y al cancelar deja de estar disponible. | OK (el roadmap no da fecha) | Sin probar | L152 |
| R2 | **Pedir y aceptar lugar** (dos cuentas). B «Pedir lugar», A «Aceptar» o «Rechazar», chat, «Compartir mi viaje», cancelar el lugar, bloquear. | Estados, cupo y avisos coinciden; un bloqueado no puede pedir. | Sin probar | Sin probar | L91, L152 |
| R3 | **Sin verificar, en revisión o vencido.** Abre «Raites» con cuentas en esos estados. | Explica qué falta y lleva a verificar o a «Tu solicitud». | Sin probar | Sin probar | L160 |
| R4 | **Mala señal.** Corta la red al publicar, pedir, aceptar y cancelar. | No se duplica el raite ni sale error si sí se guardó. | Sin probar (build nuevo) | Sin probar | L153, L155-L156; #227, #233 |

## Pendientes antes de invitar testers (no son pruebas de pantalla)

- Agregar el SHA-1 de Play App Signing a la clave de Maps (L165) y crear el cliente OAuth de Android con ese SHA-1 (L75). Después, repetir las filas 2 y 10 con la versión bajada de Play.
- La migración `20261227000047` (borrado de cuenta) sigue sin aplicar en la base real, comprobado el 2027-01-02. Falta la confirmación de Jp (L93).
