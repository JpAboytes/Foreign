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

## Diseño (entrega 1)

[Maquetas en el lienzo](https://claude.ai/artifact/T6ME6yu2Rct6HeVWzP9bSC) (41 pantallas) y copia en imagen. Las personas, los correos y las cifras son ficticios, igual que Universidad Costa Azul, Universidad de Ciencias Aplicadas e Instituto del Valle Norte.

- [Selector de campus](2026-12-25-universidades/selector.png)
- [Solicitar universidad](2026-12-25-universidades/solicitar.png)
- [Verifica tu correo](2026-12-25-universidades/verificar.png)
- [Perfil](2026-12-25-universidades/perfil.png)
- [Raites y notificaciones](2026-12-25-universidades/raites-y-avisos.png)
- [Panel: solicitudes](2026-12-25-universidades/panel-solicitudes.png)
- [Panel: universidades y dominios](2026-12-25-universidades/panel-universidades.png)

**Navegación**
- Selector → Solicitar universidad → código → Tu solicitud. El selector es un modal: se cierra antes de abrir la solicitud. Lo escrito en Completa tu perfil sigue ahí al regresar.
- Al crear la cuenta todavía no hay sesión: se guarda el nombre escrito, como hoy. Al entrar, Completa tu perfil muestra «Agrega tu universidad a Foreign», que abre la solicitud con el nombre puesto.
- Verifica tu correo se abre desde Raites, desde la insignia propia y desde la fila de estado del perfil. Al terminar regresa a donde estaba. «Solicitar mi universidad» pasa el correo ya escrito.
- Con una solicitud abierta, todo lo que lleva a solicitar abre Tu solicitud. «Pedir otra vez» abre el formulario con los datos anteriores.
- Panel de administración → Universidades, con el número de solicitudes por revisar. Activar y Unir son pantallas; Rechazar y Agregar dominio son hojas.

| Notificación | Abre |
|---|---|
| Universidad activada | Tu perfil |
| Solicitud rechazada | Tu solicitud |
| Por vencer (30 y 7 días) | Verifica tu correo |
| Solicitud nueva (admin) | Universidades, en Solicitudes |

**Perfil.** La insignia va en la portada, entre el nombre y la ruta, y usa la universidad verificada, no el campus elegido. Debajo de los números sale una sola fila de estado, y solo en el perfil propio. Si aplican varias, gana la primera:

| Estado | Fila | Abre |
|---|---|---|
| Rechazada | «No pudimos agregar tu universidad» / «Ve el motivo y pídela otra vez.» | Tu solicitud |
| Vencida | «Tu verificación venció» / «Ya no se ve la insignia. Renueva tu correo.» | Verifica tu correo |
| Por vencer | «Tu verificación vence en 7 días» / «Renuévala para seguir usando Raites.» | Verifica tu correo |
| Universidad escrita a mano | «Agrega tu universidad a Foreign» / «Todavía no está en la lista. Solicítala aquí.» | Solicitar universidad |
| Sin verificar | «Verifica tu correo de la universidad» / «Tu perfil llevará la insignia y podrás usar Raites.» | Verifica tu correo |

En revisión no lleva fila: basta la píldora «En revisión · Solo tú lo ves», que abre Tu solicitud. Si carga o falla la consulta de la insignia, no se muestra nada y el perfil sigue igual.

**Textos de los estados sin maqueta propia**

| Estado | Texto |
|---|---|
| Falta un dato en la solicitud | «Escribe el nombre de tu universidad.», «Escribe tu campus.», «Escribe la ciudad.», «Elige el estado.», «Escribe tu correo o marca la opción de abajo.» |
| Dominio ya aprobado y el campus ya existe, al solicitar | Aviso «Tu universidad ya está en Foreign» / «Con ese correo puedes verificarte ahora.» / Cancelar, Verificar |
| Correo personal en Verifica tu correo | «Ese correo es personal. Usa el que te dio tu universidad.» |
| Tope diario de códigos | «Hoy ya no podemos mandar más códigos. Inténtalo mañana.» |
| Contenido no permitido | El mensaje que ya usa el filtro de la app |
| Salir de la solicitud con datos | Aviso «¿Salir sin mandar tu solicitud?» / «Se borrará lo que escribiste.» / Seguir aquí, Salir |
| Tu solicitud, sin correo | En «Correo» dice «Sin correo institucional». Debajo: «Cuando la activemos podrás verificar tu correo, si ya lo tienes.» |
| Error al cargar Tu solicitud | «No pudimos cargar tu solicitud.» / Reintentar |
| Verificado y lejos de vencer | «Vence el 25 de diciembre de 2027», sin «Renovar mi correo» |
| Correo verificado al renovar | Aviso «Correo renovado» / «Tu insignia de CETYS dura otros 12 meses.» |
| Activar o unir sin un campus que alguien pidió | El aviso de confirmar agrega: «1 persona se quedará sin campus y tendrá que elegirlo.» |
| Universidad activada, pero quedaste sin campus | Notificación «Tu universidad ya está en Foreign. Elige tu campus.», que abre Editar perfil |
| Coordenadas mal escritas | «Pega la latitud y la longitud, como 31.8650, -116.6210.» |
| Dominio de otra universidad | «Ese dominio ya es de UABC.» |
| Otra persona ya resolvió la solicitud | Aviso «Esta solicitud ya se resolvió» / Entendido, y se recarga la lista |
| Falla una acción del panel | Aviso «No se guardó el cambio» / «Revisa tu conexión e inténtalo otra vez.» |
| Sin universidades en la búsqueda | «No encontramos «…».» |
| Error en Universidades | «No pudimos cargar las universidades.» / Reintentar |

**Detalles para programar**
- Los avisos usan `Alert` de `utils/alerts`, con títulos y botones de una o dos palabras para que quepan en un renglón. Los errores de un campo van junto al campo, no en un aviso.
- El correo confirmado de la cuenta sale ya escrito si su dominio no es personal, y el botón dice «Mandar solicitud» en vez de «Enviar código».
- Si alguien pide un campus que falta en una universidad ya registrada, la solicitud se resuelve con Unir → Crear otro campus, que pide nombre, ciudad, estado y ubicación.
- Un dominio ya aprobado no bloquea la solicitud: si el campus pedido falta, sigue su curso. Solo si el campus ya existe se ofrece verificar el correo.
- Renovar antes de que venza siempre pide código, aunque el correo ya esté confirmado en la cuenta.
- «Hace 2 días» se pinta de rosa a las 48 horas. Las solicitudes van de la más antigua a la más nueva.
- Rechazar propone un texto según el motivo y se puede editar; es lo que lee la persona.
- Vencido, Raites muestra solo los raites propios y los lugares aceptados. No hay pestañas, buscador ni «Publicar raite».
- El aviso de no afiliación sale completo en el selector y en la solicitud. En los términos lo agrega la entrega 5.

**Componentes.** Se reutilizan `SearchSelect`, `Field`, `CodeField`, `Notice`, `Button`, `FilterPill`, `ChoiceGroup`, `Segmented`, `Sheet`, `EmptyState`, `ErrorState`, `CardListSkeleton`, `RaiteCard` y `ScreenHeader`. Hay dos piezas nuevas:
- **Fila con flecha:** ya existe dentro de Raites («Pedir raite»). Se saca a `components/ui` porque ahora la usan también Perfil, Completa tu perfil y el panel.
- **Insignia:** una píldora sobre la foto que se puede tocar. `Tag` es de solo lectura y no lleva icono.

`Notice` y `CodeField` viven en `components/raites`; conviene moverlos a `components/ui`. `EmptyState` y `ErrorState` ya sirven como están.

**Accesibilidad**
- Lo que se toca mide al menos 44, y 48 en Android. Los estados llevan icono y texto, no solo color.
- La insignia propia se lee «Correo verificado, CETYS. Ver mi verificación»; la ajena, «Correo verificado, CETYS. Qué significa». Los botones repetidos dicen a qué se refieren: «Retirar alumno.ipn.mx», «Activar ucostaazul.mx».
- «No tengo correo de mi universidad» se anuncia como casilla. Al marcarla se anuncia el aviso que aparece.
- Las maquetas se revisaron con letra al 130%: los textos bajan de renglón y las pantallas se deslizan. Con letra más grande, los tres botones de cada solicitud van en columna.

**Android y iOS**
- **Android:** atrás cierra primero la hoja o el aviso; en la solicitud con datos, pide confirmar.
- **iOS:** el gesto de regresar pide la misma confirmación.
- **En las dos:** el teclado no tapa el campo activo ni el botón final. Estado se elige con el buscador que ya usa «¿De qué estado eres?».

**Datos:** el contrato de las funciones está en el [PR 168](https://github.com/JpAboytes/Foreign/pull/168).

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
