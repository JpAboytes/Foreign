# Fichas de las tiendas

Estado: **para revisión del dueño** (2026-12-26). No se ha enviado nada a App Store Connect ni a Play Console (ni `eas submit` ni `eas metadata:push`). Casilla del roadmap: Fase 5, "Fichas de las tiendas" (`[~]`).

## Índice
| Archivo | Contenido |
|---|---|
| `listing.es-MX.md` | Textos de la ficha en español (nombre, subtítulo, descripciones, keywords, promo, categoría, URLs) |
| `listing.en-US.md` | Los mismos textos en inglés |
| `privacidad-tiendas.md` | Borrador de App Privacy (Apple) y Data Safety (Google) |
| `clasificacion-edad.md` | Respuestas propuestas al cuestionario de Apple e IARC de Google |
| `cuenta-demo.md` | Procedimiento de la cuenta demo y notas para revisores (es/en) |

Páginas web (en línea desde el 2026-12-26, aún con textos sin revisión legal): `docs/web/seguridad-infantil.html`, `docs/web/privacidad.html`, `docs/web/borrar-cuenta.html`, `docs/web/terminos.html`, `docs/web/soporte.html`.

## URLs públicas (GitHub Pages)
El workflow `.github/workflows/pages.yml` publica `docs/web/` en cada push a `main` que lo toque (o a mano con `workflow_dispatch`). URLs resultantes:

- Privacidad: `https://jpaboytes.github.io/Foreign/privacidad`
- Términos: `https://jpaboytes.github.io/Foreign/terminos`
- Borrar cuenta: `https://jpaboytes.github.io/Foreign/borrar-cuenta`
- Seguridad infantil (Google Play): `https://jpaboytes.github.io/Foreign/seguridad-infantil`
- Soporte (Support URL de Apple): `https://jpaboytes.github.io/Foreign/soporte`

Las rutas sin `.html` funcionan porque el workflow copia cada `X.html` a `X/index.html` en el artefacto e inyecta `<base href="../">`, de modo que los enlaces relativos entre páginas sirven igual en `/Foreign/X.html` y en `/Foreign/X/`.

Pasos del dueño:
1. Hecho (2026-12-26): Pages encendido y publicado. La dirección lleva `Foreign` con mayúscula, como el nombre del repositorio.
2. La app ya abre esas URLs por defecto. Si en EAS existen `EXPO_PUBLIC_PRIVACY_URL` o `EXPO_PUBLIC_TERMS_URL` con `foreign.mx`, borrarlas o cambiarlas.
3. Alternativa: dominio propio `appforeign.com` (Settings -> Pages -> Custom domain y registro CNAME hacia `jpaboytes.github.io`).
4. Validar el buzón `soporte@foreign.mx` (marcador) antes de enviar la Support URL a revisión.

## Qué falta para completar la casilla
1. Revisión y aprobación del dueño de todos los textos y de las respuestas de privacidad y edad (ver "Dudas" en cada archivo).
2. Un correo de contacto real en lugar de `privacidad@foreign.mx` y `soporte@foreign.mx`, y quitar los avisos de «Borrador» y «Por confirmar» de `docs/web/` tras la revisión legal.
3. Cambiar el ícono de la app, que hoy es el de la plantilla de Expo.
4. Crear la cuenta demo en el entorno real con datos semilla (`cuenta-demo.md`) y cargar las credenciales en las consolas (nunca en git).
5. Capturar las respuestas en App Store Connect y Play Console, solo con aprobación explícita del dueño; la promoción a revisión y producción también requiere esa aprobación.
6. Decidir el titular del copyright, el nombre del vendedor/desarrollador y la edad mínima (pendientes legales ya anotados en la política de privacidad).

## Gráficos
Viven en la carpeta del proyecto, `tiendas/`, no en git.

| Gráfico | Requisito | Estado |
|---|---|---|
| Ícono de la app (`MyApp/assets/images/icon.png`, `adaptive-icon.png`, `splash-icon.png`) | 1024x1024 sin transparencia | **No sirve:** son los círculos de la plantilla de Expo y Apple rechaza íconos provisionales. Propuesta en `tiendas/icono/` |
| Ícono de Google Play | 512x512 PNG, máx. 1 MB | Propuesta en `tiendas/icono/` |
| Gráfico destacado de Google Play | 1024x500 sin transparencia | Listo |
| Capturas de iPhone 6.9" | 1320x2868, hasta 10 | 6 listas |
| Capturas de iPad 13" | 2064x2752, obligatorias mientras `ios.supportsTablet` sea `true` | 6 listas |
| Capturas de Android | 1080x1920, de 2 a 8 | 6 listas |
| Capturas de Planes y Raites | Las mismas medidas | Listas, para usarlas solo si se encienden |

Las capturas salen de las pantallas reales de la app abiertas en navegador con datos ficticios, no de un teléfono. Antes de enviar, compararlas con el build final. Falta el mapa, que solo funciona en el teléfono. Medidas según [Apple](https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications) y [Google](https://support.google.com/googleplay/android-developer/answer/9866151).
