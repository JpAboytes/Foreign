# Spec: <nombre de la función>

- **Estado:** borrador | aprobado | en desarrollo | terminado | descartado
- **Aprobado por Jp:** <fecha y enlace a su aprobación>

> Unas dos páginas. Borra las instrucciones entre `< >` y las secciones que no apliquen.

## Resumen y decisiones por aprobar
<Qué va a poder hacer la persona, en dos o tres frases.>

Al aprobar este spec quedan aprobadas estas decisiones:
1. <Decisión y por qué. Incluye privacidad, costo y qué contenido queda público.>

## Problema y objetivo
<Qué pasa hoy, comprobado en la app o en el código, y a quién le afecta.>

**Objetivo:** <el cambio que se busca>
**Señal de éxito:** <qué se mide y la meta; di si la meta es una suposición>

## Alcance
**Entra:**
- <…>

**Queda fuera:**
- <…>

## Pantallas
| Pantalla | Qué cambia | Estados (carga, vacío, error, sin permiso) |
|---|---|---|
| <nombre (nueva o existente)> | <…> | <…> |

**Diferencias entre Android y iOS:** <permisos, botón atrás, etc., o "ninguna">

## Datos y permisos
| Elemento | Cambio | Quién lee / quién escribe |
|---|---|---|
| <tabla, columna o función> | <…> | <…> |

- **Bloqueos y moderación:** <qué pasa con usuarios bloqueados y contenido reportado>
- **Versiones instaladas:** <por qué no se rompe la app que la gente ya tiene>
- **Datos personales nuevos:** <cuáles, o "ninguno"; actualizan privacidad y fichas de tienda>

## Criterios de aceptación
<Cada uno se responde con sí o no. La revisión los cita por número.>
1. <Con tal situación, al hacer tal cosa, pasa tal otra.>
2. Pasan `tsc`, `expo-doctor`, Jest y, si hay cambios de datos, pgTAP.
3. El recorrido completo funciona en un Android y en un iPhone.

## Reparto y orden
| Entrega | Agente | Depende de | Rama | Criterios |
|---|---|---|---|---|
| 1. Diseño | `ui-ux-designer` | Spec aprobado | `feature/<spec>-diseno` | |
| 2. Datos y permisos | `supabase-architect` | Spec aprobado | `feature/<spec>-backend` | |
| 3. Código compartido | `app-developer` | 1 y 2 | `feature/<spec>-app` | |
| 4. Android | `android-developer` | 3 | `feature/<spec>-android` | |
| 5. iOS | `ios-developer` | 3 | `feature/<spec>-ios` | |

`spec-reviewer` revisa cada PR antes de que le llegue a Jp.

**Archivos comunes:** <qué entrega puede tocar `package.json` y la parte común de `app.config.js`>

## Riesgos y pendientes
- <Lo que puede frenar el trabajo y quién lo resuelve.>
