# Fábrica de funciones

Cómo pasa una idea a estar en la app. El coordinador del proyecto reparte el trabajo, cada agente trabaja en su hilo y **Jp aprueba dos veces: el spec y el merge**.

| Paso | Quién | Entrega |
|---|---|---|
| 1. Idea | `product-ideas` | De 3 a 5 propuestas; Jp elige una |
| 2. Spec | `product-ideas` | Documento con la [plantilla](specs/PLANTILLA.md) |
| **Aprobación 1** | **Jp** | **Aprueba el spec, pide cambios o lo descarta** |
| 3. Diseño y datos, en paralelo | `ui-ux-designer` y `supabase-architect` (backend) | Maquetas; PR con migración, permisos y pruebas |
| 4. Código compartido | `app-developer` | PR con pantallas, hooks y servicios |
| 5. Plataformas, en paralelo | `android-developer` e `ios-developer` | Reporte de validación y PR con lo propio de cada una |
| 6. Revisión de cada PR | `spec-reviewer` | Veredicto contra los criterios del spec |
| **Aprobación 2** | **Jp** | **Aprueba el merge de cada PR** |

## Las dos aprobaciones
- **Spec.** Sin el sí de Jp no se programa nada. El borrador se comenta en un documento; al aprobarse, su versión final se guarda en `docs/specs/<AAAA-MM-DD>-<slug>.md` con la fecha y el enlace a la aprobación. Si después cambia el alcance, los permisos o el costo, vuelve a Jp.
- **Merge.** Un PR le llega a Jp con la CI en verde, el veredicto de la revisión y la lista de lo que quedó sin probar. Ningún agente hace merge sin su sí. Un sí vale para ese PR, no para los siguientes.

Las maquetas se le enseñan a Jp para que opine, pero solo detienen el trabajo si el spec lo pide.

## Android y iOS sin pisarse
La app es un solo código en Expo: casi todo sirve igual en las dos plataformas. Por eso las pantallas se programan una vez y Android e iOS validan y ajustan lo suyo.

| Archivos | Dueño |
|---|---|
| `supabase/`, `MyApp/types/supabase.ts` | `supabase-architect` |
| Código compartido de `MyApp/`: `app/`, `components/`, `hooks/`, `context/`, `services/`, `utils/`, `models/` | `app-developer` |
| `*.android.ts(x)`, bloque `android` de `app.config.js`, ramas `android` de `Platform` | `android-developer` |
| `*.ios.ts(x)`, bloque `ios` de `app.config.js`, ramas `ios` de `Platform` | `ios-developer` |
| `docs/specs/` | `product-ideas`; `ui-ux-designer` agrega el diseño |

- Android e iOS empiezan cuando el código compartido pasó la revisión, desde esa misma rama o desde `main` si ya se mergeó.
- Un error que sale en las dos plataformas lo corrige `app-developer`.
- `package.json` y las partes comunes de `app.config.js` las cambia un solo PR a la vez; el spec dice cuál.

## Ramas y PRs
- Ramas `feature/<spec>-<entrega>`, por ejemplo `feature/comunidad-backend`. Si la sesión ya trae asignada una rama `claude/*`, usa esa. **No uses `agents/*` para funciones con spec**: la corrida diaria mergea esas ramas sola.
- Un PR por entrega, contra `main`, con enlace al spec y los números de los criterios que cubre.
- Orden de merge: backend, código compartido y al final plataformas.
- La migración se aplica a Supabase después de que Jp apruebe el merge de backend y antes de mergear el código que la usa. Hoy hay un solo entorno, así que ese paso toca datos reales.

## Reglas
- Una función a la vez hasta que el flujo salga bien de principio a fin; después, varias en paralelo si no comparten archivos.
- Quien escribió el código no lo revisa.
- "Probado" quiere decir que alguien corrió la app. Lo que no se pudo correr se reporta como "sin probar en dispositivo".
- Si la revisión regresa un PR dos veces por lo mismo, se detiene y se le pregunta a Jp: seguramente el spec no está claro.
- Gastos, envíos a las tiendas y borrado de datos siempre los decide Jp.

## Los otros agentes
`qa-engineer` escribe las pruebas automáticas que pida el spec y `security-compliance` entra si hay datos personales o permisos nuevos. `tech-lead`, `expo-upgrader` y `release-manager` siguen con el [roadmap](PRODUCTION_ROADMAP.md). `app-migrator` ya terminó la migración de Firebase; no se usa para funciones nuevas.

Para cambiar un rol, edita su archivo en `.claude/agents/`.
