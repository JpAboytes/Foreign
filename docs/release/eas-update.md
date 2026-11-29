# EAS Update: runbook de hotfix (canal `production`)

Estado (2026-11-29): la app ya verifica updates (`MyApp/services/updatesService.ts`), pero **todavía no se ha publicado ninguno**: el projectId de Expo está bloqueado (ver `docs/PRODUCTION_ROADMAP.md`, Fase 1). Hasta resolverlo, `eas update` no es posible.

## Cómo funciona en la app
- `eas.json` asigna un `channel` por perfil de build (`development`, `preview`, `production`). Un build solo recibe updates de su canal.
- `runtimeVersion: { policy: "appVersion" }`: un update solo lo reciben los builds con la misma `version` (hoy `1.0.0`).
- Al arrancar y al volver a primer plano (máx. una verificación cada 15 min) la app busca un update. Si existe, lo descarga y se aplica en el **siguiente arranque en frío**.
- Solo si el update es **crítico** la app recarga de inmediato. No hace nada en `__DEV__` ni en builds sin expo-updates.
- Los errores se reportan a Sentry (`captureError`) y nunca afectan al usuario.
- `app.config.js` deja explícito `updates.checkAutomatically: "ON_LOAD"` y `fallbackToCacheTimeout: 0` (el arranque nunca espera la red).

## Cuándo se puede usar OTA
Sí: cambios solo de JS/TypeScript y assets (lógica, textos, estilos, imágenes, correcciones de pantallas).

No (requieren build nuevo y envío a tiendas):
- Cambiar, agregar o quitar dependencias con código nativo, o versiones del SDK.
- Cambios en `app.config.js` que afecten lo nativo: permisos, plugins, iconos/splash, scheme, bundle ID.
- Cualquier cambio de `version`.

Regla: si hay cambios nativos, **sube `version`** en `app.config.js` (p. ej. `1.0.0` -> `1.1.0`). Con `runtimeVersion=appVersion` esto evita que un update con código incompatible llegue a binarios viejos. Los updates se publican contra la `version` vigente de cada binario en tiendas.

## Publicar un hotfix
Prerrequisitos: projectId resuelto, sesión de EAS, rama de código ya mergeada a `main` y probada (`tsc`, `jest`).

```bash
cd MyApp
npx tsc --noEmit && npx jest --watchAll=false
eas update --channel production --message "Hotfix: <descripción corta>"
```

Antes de producción, probar el mismo update en el canal `preview` con un build de preview:

```bash
eas update --channel preview --message "Hotfix: <descripción corta>"
```

### Marcar un update como crítico (recarga inmediata)
`app.config.js` expone `extra.critical`, que vale `true` solo si `EXPO_UPDATE_CRITICAL=1` al publicar. La app lo lee del manifest (`extra.expoClient.extra.critical`):

```bash
EXPO_UPDATE_CRITICAL=1 eas update --channel production --message "CRITICO: <descripción>"
```

Usar solo para fallos graves (crash al abrir, datos incorrectos, seguridad): la app se reinicia a mitad de la sesión. Un update normal (sin la variable) se aplica en el siguiente arranque en frío.

## Verificar
- `eas update:list --branch production` y el dashboard de Expo: el update debe aparecer con la `runtimeVersion` esperada.
- En un build de producción/preview: abrir la app, ponerla en segundo plano y volver (o esperar 15 min), cerrarla y abrirla de nuevo; el cambio debe verse.

## Rollback
- Volver a un update anterior: `eas update:republish --channel production` (elige el update bueno y lo republica como el más reciente).
- Volver al bundle embebido en el binario: `eas update:rollback --channel production`.
- Después de un rollback, corregir en una rama nueva y publicar un nuevo update; no editar a mano nada en `android/` ni `ios/` (Continuous Native Generation).

Confirmar la sintaxis exacta con `eas update --help` / `eas update:republish --help` antes de usarlos, porque cambia entre versiones del CLI.

## Pendiente
- Resolver el projectId bloqueado (Fase 1).
- Primera publicación en `preview` y prueba en un build de preview (carga, descarga, aplicación en arranque en frío, crítico, rollback).
