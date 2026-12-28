# Recorrido web de los flujos críticos

`recorrido.cjs` abre la app exportada a web en Chromium y la usa contra un Supabase **local** con Auth, Storage, Realtime y Edge
Functions reales. Complementa a Maestro (`../.maestro`), que sí necesita un celular o emulador: esto no prueba cámara, mapa,
notificaciones push ni nada nativo.

Cubre registro, sesión al reabrir, borrar cuenta (contraseña equivocada y correcta), entrar, mandar postal, foro y su búsqueda,
contestar, amistad con sus avisos, chat en vivo entre dos personas, reportar, ver el reporte como admin y bloquear. Falla si un
paso no sale, si hay un error de JavaScript o si el servidor contesta un error que no se esperaba.

## Correr

Requiere Docker, `psql`, `npm ci` en `MyApp/` y Playwright con Chromium. Playwright no es dependencia del proyecto: instálalo
aparte (`npm i -g playwright && npx playwright install chromium`) y, si Node no lo encuentra, usa `NODE_PATH="$(npm root -g)"`.
`supabase/config.toml` desactiva las Edge Functions: pon `enabled = true` en `[edge_runtime]` antes de arrancar y no subas ese
cambio.

```bash
npx supabase@2.122.1 start                                     # desde la raíz del repo
set -a; eval "$(npx supabase@2.122.1 status -o env)"; set +a   # API_URL, ANON_KEY, DB_URL
cd MyApp
EXPO_PUBLIC_SUPABASE_URL="$API_URL" EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$ANON_KEY" \
  WEB_OUTPUT=single npx expo export -p web --output-dir e2e-web/dist
node e2e-web/recorrido.cjs
```

Tarda alrededor de un minuto. Crea sus propias cuentas (`*@recorrido.test`) y las borra al terminar; las fotos que suben quedan en
el Storage local. Las capturas de cada paso quedan en `e2e-web/capturas/`. Se niega a correr si la URL no es de esta computadora.
