# Pruebas de base de datos (pgTAP)

`supabase/tests/database/rls_dos_usuarios.test.sql` prueba RLS con cuatro usuarios: A y B (normales),
D (sin relación con A/B) y C (admin vía `user_roles`). Verifica comportamiento (quién lee o escribe qué),
no nombres de políticas, así que pasa con o sin `20261114000020_merge_permissive_policies.sql`.

## Correr en local

```bash
supabase start
supabase test db        # aplica las migraciones y corre todo supabase/tests/database/*.test.sql
```

## Contra el proyecto remoto (tech lead)

El archivo corre dentro de `begin; ... rollback;`, por lo que no deja datos. Aun así, solo el tech lead lo
ejecuta contra el proyecto remoto (`supabase test db --linked`), nunca contra producción sin aprobación.
Usa UUID fijos y correos `@test.invalid`; las consultas están acotadas a esos IDs para no depender de datos reales.

Con el MCP de Supabase (`execute_sql`), que solo devuelve el resultado de la última consulta: quita
`select * from finish();` (borra las tablas temporales de pgTAP), antepone `insert into __res(r)` a cada
aserción sobre una tabla temporal `__res(n serial, r text)` con `grant all ... to public`, y termina con
`select count(*) ... from __res where r not like 'ok %'; rollback;`.

Última corrida contra `zoidnphuqxuvocoelrfj` (2026-12-03, sin 20261114000020 aplicada): **105/105 ok**; tras el
`rollback` no quedaron usuarios de prueba, ni la extensión `pgtap`, ni la función auxiliar.

## Notas

- Los `UPDATE`/`DELETE` que RLS bloquea no lanzan error (afectan 0 filas); por eso se relee el valor como `postgres`.
- Los bloqueos de escritura con `INSERT` se comprueban con `throws_ok(..., '42501')`.
- Al añadir tablas o políticas, agrega aquí sus casos y actualiza `plan(N)`.
