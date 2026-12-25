# Spec: alta y verificación de universidades

- **Estado:** aprobado
- **Aprobado por Jp:** 2026-12-25, en el [hilo del proyecto](https://claude.ai/code/project/chan_01BSiVM2oitC2Ekdw7MQriWL?thread=cmsg_01BSiVM2oitC2Ekdw7MQriWLS2DS7cK1XPP1DoCTh3Yip5)
- **Documento comentable:** https://claude.ai/artifact/X7b1MPJST2MHtK6uqsDhAn
- **Propuesta de origen:** https://claude.ai/artifact/6M8KvVy4u68GgSmFRwEbWC (incluye las preguntas para el abogado)

## Resumen y decisiones aprobadas

Quien no encuentre su universidad la solicita desde la app y confirma su correo institucional. Jp la activa desde su panel, y desde ese momento aparece para todos.

La propuesta ya fijó que nadie administra su universidad, que Jp activa cada una, que la insignia dice «Correo verificado» y que dura 12 meses. Este spec agrega:

1. **Las siglas no se repiten.** Si llegan dos «UP», la segunda se registra con un nombre distinto, como «UP Colima». Así no se mezclan ni en Raites.
2. **Se mandan códigos a dominios que aún no están en la lista,** con un tope de 30 al día en toda la app y 3 por hora por cuenta y por buzón. El tope evita que alguien use la app para mandar correo a desconocidos y cuida los [100 correos diarios del plan gratis de Resend](https://resend.com/pricing.md).
3. **También se puede pedir una universidad sin correo institucional.** Se activa si es real, pero esa persona no queda verificada.
4. **El correo de una solicitud rechazada se borra a los 30 días.**
5. **Al vencer los 12 meses se conservan los raites ya publicados y los lugares aceptados,** pero no se puede ver, publicar ni pedir otros hasta renovar.

## Problema y objetivo

Hoy hay 5 universidades en la lista y solo se puede verificar `@cetys.edu.mx`. Quien escribe otra universidad guarda un texto que nadie revisa, y sin campus no puede publicar en Roomies ni armar planes de campus.

**Objetivo:** que un estudiante de cualquier universidad mexicana pueda sumar la suya sin que haya que publicar otra versión de la app.

**Señal de éxito:** 80% de las solicitudes se resuelven en 48 horas. La meta es una suposición.

## Alcance

**Entra:**

- Solicitar una universidad o un campus que falte.
- Panel para activar, unir a una existente o rechazar, y para agregar o retirar dominios.
- Varios dominios por universidad.
- Insignia «Correo verificado» en el perfil, con el nombre de la universidad verificada.
- Renovación cada 12 meses.
- Aviso de no afiliación en la app y en los términos; cambios a privacidad y fichas de tienda.

**Queda fuera:** embajadores, credenciales o identificaciones, logos, cuentas para universidades, activación automática y verificar el campus.

## Pantallas

| Pantalla | Qué cambia | Estados |
|---|---|---|
| Selector de campus | «¿No está tu universidad?» ofrece «Solicitar mi universidad». Al registrarse guarda el nombre escrito y la solicitud se hace después de entrar. | Sin resultados, error, reintentar |
| Solicitar universidad (nueva) | Nombre, campus, ciudad, estado y correo institucional. Opción «No tengo correo de mi universidad». | Ya existe, ya la pediste, correo personal, sin internet |
| Verifica tu correo | Deja de depender de Raites y se abre también desde el perfil. Si el dominio no está en la lista, ofrece solicitar la universidad. | Los de hoy, más «En revisión» |
| Perfil | Insignia «Correo verificado · CETYS», o «En revisión», que solo ve su dueño. | Verificado, en revisión, por vencer, vencido |
| Universidades (nueva, solo admin) | Solicitudes agrupadas por dominio, con cuántas personas la piden y enlace al sitio del dominio. Acciones: activar, unir, rechazar. Lista de universidades y dominios. | Vacío, carga, error |
| Notificaciones | Avisos de solicitud nueva (admin), activada, rechazada con motivo y por vencer. | Abren la pantalla correspondiente |
| Raites | Si tu universidad está en revisión, lo dice en vez de pedir otra vez el correo. | En revisión, vencido |

Texto bajo la lista de universidades: «Foreign es una app independiente. No está afiliada a ninguna universidad ni cuenta con su respaldo».

**Diferencias entre Android y iOS:** botón atrás y teclado en Android. No hay permisos nuevos.

## Datos y permisos

| Elemento | Cambio | Quién lee / quién escribe |
|---|---|---|
| `universities` (nueva) | Nombre y siglas únicas, sin distinguir mayúsculas ni acentos. | Todos / solo admin |
| `campuses`, `university_domains`, `university_verifications`, `raites` | Sus siglas apuntan a `universities` y cambian juntas si se renombra. | Igual que hoy |
| `university_requests` (nueva) | Quién pide, datos de la universidad, correo confirmado, estado y motivo. Una abierta por cuenta y por correo. | Cada quien la suya y admin / solo el servidor |
| Dominios personales (nueva lista) | Gmail, Outlook, Hotmail, iCloud, Yahoo y similares. | Solo el servidor / solo admin |
| Función de envío de código | Acepta dominios fuera de la lista si no son personales, con el tope diario. | Usuarios con sesión |
| Confirmar código | Con dominio aprobado, verifica. Si no, confirma el correo de la solicitud. | Usuarios con sesión |
| Resolver solicitud (nueva función) | Activa, une o rechaza todas las del mismo dominio en un solo paso. | Solo admin |
| Universidad verificada | Solo cuenta si tiene menos de 12 meses y su dominio sigue aprobado. | Servidor |
| Insignia (nueva función) | Devuelve la universidad verificada de un perfil, nunca el correo. | Usuarios con sesión, salvo que haya un bloqueo |

- **Al activar:** se crean universidad, campus con coordenadas y dominio. Quienes confirmaron correo quedan verificados; quienes no tenían campus reciben el que pidieron.
- **Correo ya confirmado:** si la cuenta de Foreign usa ese mismo correo y ya lo confirmó, no se pide código.
- **Dominios exactos:** aprobar `ipn.mx` no aprueba `alumno.ipn.mx`.
- **Retirar un dominio** quita de inmediato la insignia y el acceso a Raites de quienes dependían de él.
- **Por vencer:** un aviso 30 días antes y otro 7 días antes.
- **Moderación:** los nombres pasan por el filtro de contenido. Una solicitud nunca es pública.
- **Versiones instaladas:** las siglas siguen en las mismas columnas, así que la app actual funciona sin cambios.
- **Datos personales nuevos:** correo y datos de la solicitud. Se borran con la cuenta; el correo de una rechazada, a los 30 días.

## Criterios de aceptación

1. Con un correo de un dominio nuevo y el código correcto, la solicitud queda «En revisión» y al admin le llega un aviso.
2. Un correo de Gmail, Outlook u otro dominio personal no recibe código.
3. El código 31 del día a dominios fuera de la lista no se manda; los dominios aprobados siguen funcionando.
4. Una solicitud en revisión no da insignia ni acceso a Raites, ni consultando la base directamente.
5. Al activar una universidad, aparece en el selector sin publicar otra versión y verifica a todos los que confirmaron ese dominio.
6. Dos universidades no pueden tener las mismas siglas, aunque cambien mayúsculas o acentos.
7. Una universidad con dos dominios verifica con ambos, y sus alumnos ven los mismos raites.
8. Un subdominio sin aprobar no verifica.
9. Quien pide sin correo institucional no queda verificado cuando se activa su universidad.
10. Una solicitud rechazada muestra el motivo, permite pedir otra y su correo se borra a los 30 días.
11. A los 12 meses se pierden la insignia y el acceso a raites nuevos; los lugares ya aceptados siguen. Al renovar, todo regresa.
12. Retirar un dominio quita la insignia y los Raites a quienes dependían de él.
13. Nadie que no sea admin puede ver solicitudes ajenas, activar universidades ni agregar dominios. Nadie ve el correo de otra persona en su perfil.
14. El aviso de no afiliación aparece en el selector, la solicitud y los términos.
15. Las verificaciones de CETYS que ya existen siguen vigentes después de la migración.
16. Pasan `tsc`, `expo-doctor`, Jest y pgTAP.
17. El recorrido de solicitar, activar y usar Raites funciona en un Android y en un iPhone.

## Reparto y orden

| Entrega | Agente | Depende de | Rama | Criterios |
|---|---|---|---|---|
| 1. Diseño | `ui-ux-designer` | Spec aprobado | `feature/universidades-diseno` | 14 |
| 2. Datos y permisos | `supabase-architect` | Spec aprobado | `feature/universidades-backend` | 1 a 13, 15, 16 (datos) |
| 3. Solicitud, verificación y perfil | `app-developer` | 1 y 2 | `feature/universidades-app` | 1, 2, 9, 10, 11, 14 |
| 4. Panel de universidades | `app-developer` | 1 y 2 | `feature/universidades-admin` | 5, 6, 7, 12 |
| 5. Privacidad, términos y tiendas | `security-compliance` | 2 | `feature/universidades-privacidad` | 14 |
| 6. Android | `android-developer` | 3 y 4 | `feature/universidades-android` | 17 |
| 7. iOS | `ios-developer` | 3 y 4 | `feature/universidades-ios` | 17 |

`spec-reviewer` revisa cada PR antes de que le llegue a Jp. Ninguna entrega necesita cambiar `package.json` ni la parte común de `app.config.js`.

## Riesgos y pendientes

- **Abogado (Jp):** revisar las preguntas de la propuesta antes de publicar en las tiendas. No detiene la programación.
- **Buzón de contacto (Jp):** hace falta uno real para que una universidad pueda escribir; `soporte@foreign.mx` es un marcador.
- **Tiempo de respuesta:** cada alta depende de Jp. Si llegan muchas, habrá que sumar a otro admin.
- **Límite de la verificación:** prueba acceso a un correo, no identidad, inscripción ni mayoría de edad. La declaración de 18 años sigue siendo necesaria en Raites, Planes y Roomies.
