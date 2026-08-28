# 01 — Modelo de datos

## 1. Estructura general

El esquema tiene dos mitades que casi no se comunican:

- **Plantillas** (`routines`, `routine_exercises`, `routine_sets`): mutables. El
  usuario las edita cuando quiere.
- **Historial** (`workouts`, `workout_exercises`, `workout_sets`): inmutable en
  estructura. Se congela al iniciar la sesión.

El único puente es `exercise_id`, porque la comparación entre sesiones depende de la
identidad del ejercicio, no de su nombre.

```
exercise_groups ──< exercises ──< routine_exercises >── routines
                        │                  │
                        │                  └──< routine_sets
                        │
                        ├──< workout_exercises >── workouts >── routines (informativo)
                        │            │
                        └──< workout_sets (denormalizado) ──┘
```

## 2. Contrato común

Toda tabla de datos de usuario lleva estas columnas, sin excepción:

```sql
id          uuid primary key,
user_id     uuid not null references auth.users(id) on delete cascade,
created_at  timestamptz not null,
updated_at  timestamptz not null,
deleted_at  timestamptz
```

Reglas asociadas:

1. **`id` es UUID v7 generado en el cliente.** Nunca autoincremental, nunca generado
   por el servidor. Es lo que permite crear registros offline en varios dispositivos
   sin colisión, y el orden temporal de v7 hace que los índices no se fragmenten.
2. **`updated_at` lo escribe el cliente.** Prohibido crear un trigger
   `before update ... set updated_at = now()`. Ver decisión D-07.
3. **`deleted_at` es borrado lógico.** El `delete` físico solo lo ejecuta la purga de
   tombstones.
4. **`archived_at`** (donde existe) es distinto de `deleted_at`: archivado significa
   "no lo ofrezcas al armar rutinas, el historial sigue válido".

## 3. DDL de Postgres

Orden de creación importante por las dependencias.

### 3.1 Configuración de usuario

```sql
create table user_settings (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  unit              text not null default 'kg' check (unit in ('kg','lb')),
  weight_increment  numeric(4,2) not null default 2.5,
  bar_weight        numeric(5,2) not null default 20,
  available_plates  jsonb not null default '[25,20,15,10,5,2.5,1.25]'::jsonb,
  default_rest_seconds int not null default 120,
  timer_sound       boolean not null default true,
  timezone          text not null default 'America/Monterrey',
  seed_version      int not null default 0,
  created_at        timestamptz not null,
  updated_at        timestamptz not null
);
```

Sin `deleted_at`: la configuración no se borra, se crea con el usuario y vive
mientras él viva.

### 3.2 Catálogo

```sql
create table exercise_groups (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  seed_key    text,
  sort_order  int not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null,
  updated_at  timestamptz not null,
  deleted_at  timestamptz
);

create unique index exercise_groups_name_uniq
  on exercise_groups (user_id, lower(name)) where deleted_at is null;
create unique index exercise_groups_seed_uniq
  on exercise_groups (user_id, seed_key) where seed_key is not null;

create table exercises (
  id                   uuid primary key,
  user_id              uuid not null references auth.users(id) on delete cascade,
  group_id             uuid not null references exercise_groups(id) on delete restrict,
  name                 text not null,
  load_type            text not null default 'external'
                         check (load_type in ('external','bodyweight')),
  is_unilateral        boolean not null default false,
  default_rest_seconds int,
  notes                text,
  seed_key             text,
  archived_at          timestamptz,
  created_at           timestamptz not null,
  updated_at           timestamptz not null,
  deleted_at           timestamptz
);

create unique index exercises_name_uniq
  on exercises (user_id, lower(name)) where deleted_at is null;
create unique index exercises_seed_uniq
  on exercises (user_id, seed_key) where seed_key is not null;
create index exercises_group_idx on exercises (group_id);
```

`load_type`:

| Valor | `weight` significa | Métrica de progreso |
|---|---|---|
| `external` | carga total levantada, por lado si es unilateral | e1RM |
| `bodyweight` | carga adicional: positiva lastre, negativa asistencia, nula peso libre | repeticiones, o e1RM sobre `peso_corporal + carga` si hay carga |

### 3.3 Plantillas

```sql
create table routines (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  notes       text,
  sort_order  int not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null,
  updated_at  timestamptz not null,
  deleted_at  timestamptz
);

create table routine_exercises (
  id             uuid primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  routine_id     uuid not null references routines(id) on delete cascade,
  exercise_id    uuid not null references exercises(id) on delete restrict,
  position       int not null,
  superset_group smallint,
  rest_seconds   int,
  notes          text,
  created_at     timestamptz not null,
  updated_at     timestamptz not null,
  deleted_at     timestamptz
);

create index routine_exercises_routine_idx
  on routine_exercises (routine_id, position);

create table routine_sets (
  id                  uuid primary key,
  user_id             uuid not null references auth.users(id) on delete cascade,
  routine_exercise_id uuid not null references routine_exercises(id) on delete cascade,
  position            int not null,
  set_type            text not null default 'normal'
                        check (set_type in ('warmup','normal','dropset','failure','backoff')),
  target_reps_min     smallint,
  target_reps_max     smallint,
  target_weight       numeric(6,2),
  target_rir          smallint,
  created_at          timestamptz not null,
  updated_at          timestamptz not null,
  deleted_at          timestamptz
);

create index routine_sets_parent_idx
  on routine_sets (routine_exercise_id, position);
```

`set_type` es `text` con `check`, no un enum de Postgres: agregar un valor a un enum
exige `alter type` coordinado con la app, y en Dexie el enum no existe de todos modos.

### 3.4 Historial

```sql
create table workouts (
  id           uuid primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  routine_id   uuid references routines(id) on delete set null,
  routine_name text,
  status       text not null default 'in_progress'
                 check (status in ('in_progress','completed','abandoned')),
  started_at   timestamptz not null,
  ended_at     timestamptz,
  notes        text,
  created_at   timestamptz not null,
  updated_at   timestamptz not null,
  deleted_at   timestamptz
);

create index workouts_user_date_idx on workouts (user_id, started_at desc);
create index workouts_active_idx
  on workouts (user_id) where status = 'in_progress' and deleted_at is null;

create table workout_exercises (
  id             uuid primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  workout_id     uuid not null references workouts(id) on delete cascade,
  exercise_id    uuid not null references exercises(id) on delete restrict,
  exercise_name  text not null,
  group_name     text not null,
  load_type      text not null,
  is_unilateral  boolean not null,
  position       int not null,
  superset_group smallint,
  rest_seconds   int,
  notes          text,
  created_at     timestamptz not null,
  updated_at     timestamptz not null,
  deleted_at     timestamptz
);

create index workout_exercises_workout_idx
  on workout_exercises (workout_id, position);

create table workout_sets (
  id                  uuid primary key,
  user_id             uuid not null references auth.users(id) on delete cascade,
  workout_exercise_id uuid not null references workout_exercises(id) on delete cascade,
  exercise_id         uuid not null references exercises(id) on delete restrict,
  performed_at        timestamptz not null,
  position            int not null,
  set_type            text not null default 'normal'
                        check (set_type in ('warmup','normal','dropset','failure','backoff')),
  weight              numeric(6,2),
  reps                smallint,
  rir                 smallint,
  is_completed        boolean not null default false,
  target_reps_min     smallint,
  target_reps_max     smallint,
  target_weight       numeric(6,2),
  notes               text,
  created_at          timestamptz not null,
  updated_at          timestamptz not null,
  deleted_at          timestamptz
);

create index workout_sets_parent_idx
  on workout_sets (workout_exercise_id, position);
create index workout_sets_history_idx
  on workout_sets (user_id, exercise_id, performed_at desc);
```

### 3.5 Peso corporal

```sql
create table body_weights (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  measured_on date not null,
  weight      numeric(5,2) not null,
  created_at  timestamptz not null,
  updated_at  timestamptz not null,
  deleted_at  timestamptz
);

create unique index body_weights_date_uniq
  on body_weights (user_id, measured_on) where deleted_at is null;
```

`date` y no `timestamptz`: es una medición diaria, la hora no aporta nada y sí
genera problemas de zona horaria.

## 4. Decisiones de modelado que hay que respetar

### 4.1 `workout_sets` está denormalizado a propósito

Las columnas `exercise_id` y `performed_at` se repiten aunque se podrían derivar de
`workout_exercises` y `workouts`. La razón es Dexie: **IndexedDB no tiene joins.**

La consulta más frecuente de la app es "dame las series de la última vez que hice
este ejercicio", y sin denormalizar habría que traer todos los `workout_exercises`
del usuario, filtrarlos en memoria, juntar ids y recién entonces buscar series. Con
el índice compuesto `[exerciseId+performedAt]` es una sola lectura de rango.

Costo: al editar la fecha de una sesión pasada hay que propagar `performed_at` a sus
series. Esa propagación vive en el caso de uso `editWorkoutDate` y es la única
escritura en cascada de la app.

### 4.2 No hay columna `side`

Una serie unilateral es una sola fila. `weight` y `reps` son por lado. El factor 2
se aplica al calcular tonelaje, nunca al guardar. Ver decisión D-03 y documento 04.

### 4.3 Los objetivos se copian a `workout_sets`

`target_reps_min`, `target_reps_max` y `target_weight` existen en las dos mitades.
En `routine_sets` es el plan vigente; en `workout_sets` es el plan que estaba vigente
**ese día**. Sin esta copia, subir el objetivo de la rutina reescribiría
retroactivamente si cumpliste o no en sesiones pasadas.

### 4.4 Los ejercicios no se eliminan, se archivan

Los FK desde `workout_exercises` y `workout_sets` hacia `exercises` son
`on delete restrict`. Es la base impidiendo destruir historial. El `delete` físico de
un ejercicio solo procede si nunca se usó, y la app ofrece archivar en todos los
demás casos.

### 4.5 Peso siempre en kilogramos

`weight` y `body_weights.weight` se guardan **siempre en kg**, independientemente de
`user_settings.unit`. La conversión ocurre solo en presentación y en la captura. Si
se guardara en la unidad activa, cambiar de kg a lb haría que el historial mintiera.

En el dominio, el campo se llama `weightKg` para que el nombre cargue la unidad.

## 5. RLS

Se habilita en **todas** las tablas y la política es idéntica:

```sql
alter table exercise_groups    enable row level security;
alter table exercises          enable row level security;
alter table routines           enable row level security;
alter table routine_exercises  enable row level security;
alter table routine_sets       enable row level security;
alter table workouts           enable row level security;
alter table workout_exercises  enable row level security;
alter table workout_sets       enable row level security;
alter table body_weights       enable row level security;
alter table user_settings      enable row level security;

create policy owner_all on exercise_groups
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

Repetir la política para cada tabla. En `user_settings` la condición es
`auth.uid() = user_id` igual, aunque `user_id` sea la llave primaria.

**El `with check` no es opcional.** Sin él, un cliente puede insertar filas con el
`user_id` de otra persona; el `using` solo protege lectura, actualización y borrado
de filas existentes.

## 6. Purga de tombstones

```sql
create or replace function purge_tombstones() returns void
language sql security definer as $$
  delete from workout_sets       where deleted_at < now() - interval '90 days';
  delete from workout_exercises  where deleted_at < now() - interval '90 days';
  delete from workouts           where deleted_at < now() - interval '90 days';
  delete from routine_sets       where deleted_at < now() - interval '90 days';
  delete from routine_exercises  where deleted_at < now() - interval '90 days';
  delete from routines           where deleted_at < now() - interval '90 days';
  delete from body_weights       where deleted_at < now() - interval '90 days';
  delete from exercises          where deleted_at < now() - interval '90 days';
  delete from exercise_groups    where deleted_at < now() - interval '90 days';
$$;
```

Programada mensual con `pg_cron`. El orden es hijos antes que padres.

**Ventana de 90 días.** Un dispositivo cuyo cursor de pull sea más viejo que la
ventana no puede confiar en el pull incremental, porque pudo perderse tombstones.
En ese caso hace pull completo. La detección está en el documento 03.

Localmente la purga es a los 30 días de `deleted_at`, siempre que la fila ya se
sincronizó (sin operación pendiente en el outbox).

## 7. Esquema de Dexie

Una base por usuario: `gym_<userId>`. Ver documento 03, sección de aislamiento.

```ts
db.version(1).stores({
  identity:         'key',
  settings:         'userId',
  exerciseGroups:   'id, sortOrder, updatedAt',
  exercises:        'id, groupId, name, updatedAt',
  routines:         'id, sortOrder, updatedAt',
  routineExercises: 'id, routineId, [routineId+position], exerciseId, updatedAt',
  routineSets:      'id, routineExerciseId, [routineExerciseId+position], updatedAt',
  workouts:         'id, status, startedAt, updatedAt',
  workoutExercises: 'id, workoutId, [workoutId+position], exerciseId, updatedAt',
  workoutSets:      'id, workoutExerciseId, [workoutExerciseId+position], [exerciseId+performedAt], updatedAt',
  bodyWeights:      'id, measuredOn, updatedAt',
  outbox:           '++seq, [entity+entityId], status, createdAt',
  syncMeta:         'key',
});
```

Notas:

- Sin `userId` en los índices: la base ya es por usuario. Las filas igual llevan
  `userId` porque lo necesita RLS al hacer push.
- `updatedAt` indexado en cada tabla alimenta el push: "todo lo modificado después
  del último sync exitoso".
- `[exerciseId+performedAt]` es el índice que sostiene la referencia del
  entrenamiento anterior y las gráficas.
- `outbox` usa `++seq` autoincremental y no UUID, porque el orden de aplicación
  importa. `[entity+entityId]` sirve para coalescer.
- `identity` guarda una sola fila con `key = 'current'`.
- `syncMeta` guarda cursores: `pull:workoutSets` → `{ updatedAt, id }`.

### 7.1 Registros de Dexie contra modelos de dominio

Las filas de Dexie (`*Record`) llevan `createdAt`, `updatedAt`, `deletedAt` y
`archivedAt`. Los modelos de dominio no. La conversión vive en
`adapters/dexie/mappers.ts`. Ver documento 02.

## 8. Semilla

`src/seed/catalog.v1.json`:

```json
{
  "version": 1,
  "groups": [
    { "seedKey": "chest",     "name": "Pecho",      "sortOrder": 10 },
    { "seedKey": "back",      "name": "Espalda",    "sortOrder": 20 },
    { "seedKey": "shoulders", "name": "Hombro",     "sortOrder": 30 },
    { "seedKey": "biceps",    "name": "Bíceps",     "sortOrder": 40 },
    { "seedKey": "triceps",   "name": "Tríceps",    "sortOrder": 50 },
    { "seedKey": "quads",     "name": "Cuádriceps", "sortOrder": 60 },
    { "seedKey": "hamstrings","name": "Femoral",    "sortOrder": 70 },
    { "seedKey": "glutes",    "name": "Glúteo",     "sortOrder": 80 },
    { "seedKey": "calves",    "name": "Pantorrilla",  "sortOrder": 90 },
    { "seedKey": "core",      "name": "Core",       "sortOrder": 100 }
  ],
  "exercises": [
    { "seedKey": "bench-press",   "name": "Press de banca",        "group": "chest",  "loadType": "external",   "isUnilateral": false, "defaultRestSeconds": 180 },
    { "seedKey": "incline-db",    "name": "Press inclinado con mancuernas", "group": "chest", "loadType": "external", "isUnilateral": false, "defaultRestSeconds": 120 },
    { "seedKey": "pull-up",       "name": "Dominadas",             "group": "back",   "loadType": "bodyweight", "isUnilateral": false, "defaultRestSeconds": 180 },
    { "seedKey": "barbell-row",   "name": "Remo con barra",        "group": "back",   "loadType": "external",   "isUnilateral": false, "defaultRestSeconds": 150 },
    { "seedKey": "db-row",        "name": "Remo con mancuerna",    "group": "back",   "loadType": "external",   "isUnilateral": true,  "defaultRestSeconds": 90  },
    { "seedKey": "ohp",           "name": "Press militar",         "group": "shoulders","loadType": "external", "isUnilateral": false, "defaultRestSeconds": 150 },
    { "seedKey": "lateral-raise", "name": "Elevación lateral",     "group": "shoulders","loadType": "external", "isUnilateral": false, "defaultRestSeconds": 60  },
    { "seedKey": "db-curl",       "name": "Curl con mancuerna",    "group": "biceps", "loadType": "external",   "isUnilateral": true,  "defaultRestSeconds": 75  },
    { "seedKey": "barbell-curl",  "name": "Curl con barra",        "group": "biceps", "loadType": "external",   "isUnilateral": false, "defaultRestSeconds": 90  },
    { "seedKey": "dip",           "name": "Fondos",                "group": "triceps","loadType": "bodyweight", "isUnilateral": false, "defaultRestSeconds": 120 },
    { "seedKey": "triceps-rope",  "name": "Extensión con cuerda",  "group": "triceps","loadType": "external",   "isUnilateral": false, "defaultRestSeconds": 75  },
    { "seedKey": "squat",         "name": "Sentadilla",            "group": "quads",  "loadType": "external",   "isUnilateral": false, "defaultRestSeconds": 210 },
    { "seedKey": "leg-press",     "name": "Prensa",                "group": "quads",  "loadType": "external",   "isUnilateral": false, "defaultRestSeconds": 150 },
    { "seedKey": "leg-extension", "name": "Extensión de pierna",   "group": "quads",  "loadType": "external",   "isUnilateral": false, "defaultRestSeconds": 90  },
    { "seedKey": "rdl",           "name": "Peso muerto rumano",    "group": "hamstrings","loadType": "external","isUnilateral": false, "defaultRestSeconds": 180 },
    { "seedKey": "leg-curl",      "name": "Curl femoral",          "group": "hamstrings","loadType": "external","isUnilateral": false, "defaultRestSeconds": 90  },
    { "seedKey": "hip-thrust",    "name": "Hip thrust",            "group": "glutes", "loadType": "external",   "isUnilateral": false, "defaultRestSeconds": 150 },
    { "seedKey": "calf-raise",    "name": "Elevación de talones",  "group": "calves", "loadType": "external",   "isUnilateral": false, "defaultRestSeconds": 60  },
    { "seedKey": "plank",         "name": "Plancha",               "group": "core",   "loadType": "bodyweight", "isUnilateral": false, "defaultRestSeconds": 60  }
  ]
}
```

Reglas de aplicación:

1. Corre al crear la identidad local y en cada arranque donde
   `settings.seedVersion < catalog.version`.
2. Inserta solo los `seedKey` que no existan ya en la base local.
3. Nunca actualiza filas existentes. Si el usuario renombró "Dominadas" a "Pull ups",
   se respeta.
4. Al terminar, `settings.seedVersion = catalog.version`.
5. Todo local y en una sola transacción de Dexie. No depende del servidor.
