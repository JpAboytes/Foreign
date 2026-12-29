# Cuenta demo para revisores (procedimiento)

Estado: cuentas y datos de ejemplo creados el 2026-12-26 (campus UABC Tijuana; todas se llaman "Demo ..."). Faltan los datos de planes (opcionales: el revisor puede armar uno) y los de raites, que solo hacen falta si se envía encendido. Los anuncios de Roomies vencen a los 180 días de creados. No escribir contraseñas, tokens ni correos reales en este archivo ni en git. Las credenciales viven solo en App Store Connect, Play Console y en el gestor de contraseñas del dueño.

## 1. Crear la cuenta
1. Usar un correo dedicado que controle el dueño (hoy, un alias del correo de contacto) y una contraseña larga generada por un gestor.
2. Registrarla desde la app con correo y contraseña (los revisores no pueden depender de Google ni de Apple, así que debe poder entrar con correo). Aceptar los Términos en el registro.
3. Hacerlo contra el entorno que usarán los revisores (hoy el único: proyecto Supabase `zoidnphuqxuvocoelrfj`). Si hay confirmación de correo activa, confirmar el correo.
4. La cuenta debe ser un usuario normal, **no admin**. Existe aparte una cuenta "Demo Admin" (2026-12-26) para enseñar o probar el panel. Tiene permisos reales sobre la base, así que no va en las notas para revisores: solo se comparte si una tienda pide ver la moderación, y después se le cambia la contraseña.
5. Registrar quién creó la cuenta y la fecha en un lugar privado, no en el repositorio.

## 2. Datos semilla (para que no se vea vacía)
Crearlos con cuentas auxiliares ficticias (2 o 3 usuarios "Demo ...") por la app o con SQL de semilla guardado fuera del repositorio. Usar contenido neutral, sin personas ni marcas reales.
- Perfil de la cuenta demo: nombre, universidad, origen, intereses y foto.
- Feed: 4 a 6 publicaciones, con y sin imagen, con algunos comentarios y me gusta.
- Foro: 3 preguntas con al menos 1 respuesta y comentarios.
- Mapa: 6 a 10 lugares de tipos distintos con calificaciones y fotos en una zona fija (la ciudad de la ficha). Aclarar a los revisores que la ubicación del dispositivo puede estar fuera de esa zona.
- Mentores: 2 a 3 mentores demo visibles en la lista de mentores, con un chat con mensajes de ejemplo.
- Amistades y chat: una amistad aceptada con una cuenta auxiliar, una conversación con 3 a 5 mensajes, y una solicitud de amistad pendiente.
- Raites: al menos un amigo para poder abrir el flujo de pedir raite. Para los raites de la uni, la cuenta demo y una auxiliar necesitan el correo ya verificado (con SQL en `university_verifications`, porque el revisor no puede recibir el código) y la auxiliar un raite publicado con salida posterior a la revisión; se publican a máximo 30 días, así que hay que renovarlo.
- Planes: la cuenta demo y dos auxiliares con el mismo campus. Una auxiliar arma un plan con hora posterior a la revisión y la otra confirma y escribe 2 o 3 mensajes; la cuenta demo confirma en ese plan. Dejar otro plan sin confirmar para que el revisor pruebe «Yo jalo». Se publican a máximo 14 días, así que hay que renovarlos.
- Roomies: 2 o 3 anuncios activos en el campus de la cuenta demo y sus «Mis hábitos» contestados. Vencen a los 30 días.
- Notificaciones: generar actividad (un comentario, un mensaje) para que haya notificaciones.
- Contenido para probar la moderación: una cuenta auxiliar "Demo Bloqueable" cuyo contenido el revisor pueda reportar y bloquear.
- Verificar el flujo completo en un build de preview antes de enviar. No usar la cuenta demo para borrar la cuenta (si se borra hay que recrearla): avisar en las notas que el borrado es real y existe una segunda cuenta "Demo Borrar" para probarlo, o dejar que lo prueben con su propio registro.

## 3. Dónde se captura
- **App Store Connect**: App > versión > App Review Information > Sign-in required: activar; Username y Password de la cuenta demo; Notes con el texto de abajo; contacto de revisión (nombre, correo y teléfono, PENDIENTE).
- **Play Console**: Policy and programs > App content > App access > "All or some functionality is restricted" > Add new instructions: usuario, contraseña y las instrucciones de abajo.
- Si se cambia la contraseña por seguridad, actualizarla en ambas consolas antes de cada envío; mantener la cuenta activa durante toda la revisión.

## 4. Notas para revisores (copiar a las consolas)

### Español (es-MX)
```
Cuenta demo: usuario y contraseña en los campos de acceso. Inicia sesión con correo y contraseña (no necesitas Google ni Apple).
Funciones: Inicio (postales), Mapa, Mentores, Foro y Perfil en la barra de abajo. Mensajes, Planes, Roomies y vivienda, Solicitudes de amistad y Configuración en el menú lateral, que se abre con el botón de menú en Perfil.
Todas las personas que se llaman «Demo ...» son ficticias.
Ubicación: es opcional; la app funciona sin el permiso. Los lugares de ejemplo están en Tijuana, Baja California.
Pedir raite: en el Mapa toca «Pedir raite», elige un destino y selecciona a la amiga Demo Ana.
Roomies: hay anuncios de ejemplo. La declaración de 18 años o más se pide una sola vez por cuenta y la cuenta demo ya la hizo: para verla, crea una cuenta nueva y publica un anuncio o un plan.
Planes: ábrelo en el menú lateral. Puedes armar uno o tocar «Yo jalo» en alguno que esté publicado; quien va entra a su chat. Para reportar un mensaje, mantenlo presionado.
Reportar y bloquear: en el foro y en los perfiles están los iconos de bandera (reportar) y de círculo tachado (bloquear). En una postal, ábrela y usa su menú de opciones. En un chat, mantén presionado un mensaje. Puedes probarlo con la postal de «Demo Bloqueable». El equipo de moderación revisa los reportes en un panel de administración. Para desbloquear: Configuración > Usuarios bloqueados.
Borrar cuenta: Configuración > Eliminar cuenta (pide la contraseña para confirmar). La cuenta y sus datos se eliminan de inmediato. Este paso es real: para probarlo usa la cuenta «Demo Borrar»: [CORREO] / [CONTRASEÑA]. También hay una página pública con instrucciones: https://jpaboytes.github.io/Foreign/borrar-cuenta/
Términos: se aceptan al registrarse. Contacto de soporte: contactoappforeign@gmail.com
```

### English (en-US)
```
Demo account: username and password are in the sign-in fields. Sign in with email and password (Google or Apple are not required). The app is in Spanish.
Features: Home (postcards), Map, Mentors, Forum and Profile in the bottom bar. Mensajes (messages), Planes (plans), Roomies y vivienda (roommates and housing), Solicitudes de amistad (friend requests) and Configuración (settings) are in the side menu, opened with the menu button on the Profile tab.
Everyone named "Demo ..." is fictional.
Location: optional; the app works without the permission. Sample places are in Tijuana, Mexico.
Rides: on the Map tap "Pedir raite" (ask for a ride), pick a destination and choose the friend Demo Ana.
Roommates: there are sample listings. The 18-or-over declaration is asked once per account and the demo account has already made it: to see it, create a new account and publish a listing or a plan.
Plans: open Planes in the side menu. You can create one or tap "Yo jalo" (I'm in) on a published one; whoever is going can open its group chat. To report a message, press and hold it.
Report and block: the forum and people's profiles have a flag icon (report) and a crossed circle icon (block). For a postcard, open it and use its options menu. In a chat, press and hold a message. You can try it on the postcard by "Demo Bloqueable". The moderation team reviews reports in an admin panel. To unblock: Configuración > Usuarios bloqueados.
Delete account: Configuración > Eliminar cuenta (asks for the password to confirm). The account and its data are removed immediately. This is real: to test it use the "Demo Borrar" account: [EMAIL] / [PASSWORD]. There is also a public page with instructions: https://jpaboytes.github.io/Foreign/borrar-cuenta/
Terms: accepted at sign-up. Support contact: contactoappforeign@gmail.com
```

## Si se envía con Raites encendido
Las notas de arriba son para la versión con `EXPO_PUBLIC_PLANES_ENABLED` encendido y `EXPO_PUBLIC_RAITES_ENABLED` apagado. Si se enciende Raites, primero hay que crear sus datos (sección 2) y agregar:
- Raites, es-MX: «Raites: ábrelo en el menú lateral. La cuenta demo ya tiene verificado su correo de la universidad y puede pedir lugar o publicar.»
- Raites, en-US: "University rides: open Raites in the side menu. The demo account already has a verified university email, so it can ask for a seat or post a trip."

## Verificar antes de usar las notas
El 2026-12-26 se entró con la cuenta demo en la versión web y se revisaron Inicio, Foro, Mentores, Roomies, Perfil y Mensajes. El Mapa solo existe en Android y iOS: revisarlo en el build que se envíe.
