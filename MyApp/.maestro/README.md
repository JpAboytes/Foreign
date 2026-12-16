# Pruebas E2E con Maestro

Flujos críticos de Foreign (`appId: mx.foreign.app`): registro, login, crear post, foro, chat y borrar cuenta.

## Requisitos
- [Maestro CLI](https://maestro.mobile.dev) instalado.
- Un development o preview build de la app instalado en un emulador/simulador o dispositivo (no Expo Go).
- Un entorno de Supabase de pruebas sin confirmación de correo obligatoria (para el registro).
- Una foto en la galería del dispositivo (flujo de crear post).

## Entorno local de pruebas (Supabase en Docker)
Los flujos se corren contra el Supabase LOCAL, nunca contra el proyecto remoto. Desde la raíz del repo (requiere Docker):

```bash
npx supabase@2.122.1 start          # stack completo (auth, API, realtime); aplica migraciones y supabase/seed.sql
# o, para reiniciar los datos de prueba:
npx supabase@2.122.1 db reset
npx supabase@2.122.1 stop --no-backup   # al terminar
```

`supabase/seed.sql` crea (solo local, idempotente) dos usuarios con correo confirmado, perfil completo, términos aceptados
(no caen en TermsGate) y amistad aceptada entre ellos, y `supabase/config.toml` tiene `enable_confirmations = false`,
así que el registro de `01_registro.yaml` entra directo con sesión.

| Usuario | Correo | Contraseña |
| --- | --- | --- |
| Usuario E2E | `e2e.usuario@foreign.test` | `foreign-e2e-local` |
| Amigo E2E | `e2e.amigo@foreign.test` | `foreign-e2e-local` |

Esa contraseña es pública y SOLO sirve en local: no la uses ni crees estos usuarios en ningún entorno remoto.

Apunta el build de la app al stack local antes de compilarlo (las variables `EXPO_PUBLIC_` se incrustan en el build). La URL y la
publishable/anon key salen de `npx supabase@2.122.1 status`:

```bash
# Emulador Android: 10.0.2.2 es el host; simulador iOS: 127.0.0.1. En un dispositivo físico, la IP de tu máquina.
export EXPO_PUBLIC_SUPABASE_URL="http://10.0.2.2:54321"
export EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY="<publishable/anon key de `supabase status`>"
```

## Usuarios de prueba y variables
Nada de credenciales de entornos reales en git. Maestro toma del shell las variables con prefijo `MAESTRO_`. Para el entorno local:

```bash
export MAESTRO_E2E_EMAIL="e2e.usuario@foreign.test"       # usuario del seed, con un amigo (chat)
export MAESTRO_E2E_PASSWORD="foreign-e2e-local"
export MAESTRO_E2E_SIGNUP_EMAIL="e2e.registro@foreign.test"   # cuenta NUEVA: la crea el registro y la borra "borrar cuenta"
export MAESTRO_E2E_SIGNUP_PASSWORD="foreign-e2e-local"
```

El correo de registro debe estar libre antes de cada corrida (`db reset` lo libera si una corrida quedó a medias). Los flujos 03 a 05
usan el usuario del seed; en `05_chat.yaml` el amigo aparece en "Mensajes" y la sesión de chat se crea al abrir la conversación.

## Correr
Desde `MyApp/`:

```bash
maestro test .maestro                       # todos, en el orden de config.yaml
maestro test .maestro/02_login.yaml         # un solo flujo
```

Los flujos 01 y 06 dependen entre sí (06 borra la cuenta que crea 01). Los flujos 03 a 05 usan el usuario compartido.

## testIDs
Los flujos usan `testID` estables (`login-email`, `signup-submit`, `forum-question-send`, `chat-send`, `settings-delete-confirm`, etc.). No los renombres sin actualizar los flujos.
