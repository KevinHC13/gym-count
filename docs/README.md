# Registro de entrenamientos — documentación

PWA local-first para registrar entrenamientos de gimnasio. Vite + React + TypeScript,
Dexie como fuente de verdad local, Supabase como respaldo y sincronización.

## Documentos

| # | Documento | Para qué sirve |
|---|-----------|----------------|
| 00 | [Alcance y decisiones](./00-alcance-y-decisiones.md) | Qué entra en v1, qué no, y por qué. Registro de decisiones. |
| 01 | [Modelo de datos](./01-modelo-de-datos.md) | DDL de Postgres, RLS, índices, esquema Dexie, reglas de integridad. |
| 02 | [Arquitectura](./02-arquitectura.md) | Capas, puertos, adaptadores, reglas de dependencia. |
| 03 | [Sincronización y autenticación](./03-sincronizacion-y-auth.md) | Outbox, pull incremental, conflictos, sesión offline. |
| 04 | [Métricas y reportes](./04-metricas-y-reportes.md) | Definiciones exactas y fórmulas. Fuente única de verdad. |
| 05 | [Diseño y UI](./05-diseno-y-ui.md) | Tokens, tipografía, componentes, pantallas. |
| 06 | [Plan de implementación](./06-plan-de-implementacion.md) | Commits en orden con criterio de aceptación. |
| 07 | [Convenciones](./07-convenciones.md) | Código, testing, entornos, despliegue. |

## Orden de lectura

Para implementar: 00 → 01 → 02 → 03 → 06, consultando 04, 05 y 07 según el commit.

Para entender el proyecto sin implementarlo: 00 y luego 02.

## Principios que atraviesan todo

1. **Dexie es la única fuente de verdad de la aplicación.** La UI nunca lee de Supabase.
2. **Offline es el caso normal, no la excepción.** Solo el primer login y la recuperación de contraseña exigen red.
3. **El historial es inmutable.** Editar una rutina nunca altera un entrenamiento pasado.
4. **Una métrica se define una vez.** Si un número aparece en dos pantallas, sale de la misma función.
5. **El dominio no conoce a Dexie, a Supabase ni a React.**
