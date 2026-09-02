# 00 — Alcance y decisiones

## 1. Qué es

Aplicación web instalable (PWA) para registrar entrenamientos de fuerza. Un usuario
crea rutinas, las ejecuta en el gimnasio anotando peso y repeticiones, y ve su
progresión de carga a lo largo del tiempo. Funciona sin conexión y sincroniza cuando
hay red.

## 2. Usuario y contexto de uso

Persona que entrena con pesas 3 a 6 veces por semana y quiere aplicar sobrecarga
progresiva sin llevar un cuaderno ni una hoja de cálculo.

El contexto físico manda sobre cualquier consideración estética:

- De pie, con una sola mano, entre series.
- Teléfono en el suelo, en una banca o en el bolsillo.
- Manos sudadas o con magnesio.
- Conexión mala o inexistente (sótanos, gimnasios sin WiFi de invitados).
- Sesiones de 45 a 90 minutos con interacciones de 3 a 10 segundos cada 2 minutos.

Consecuencia directa: la app tiene que responder al instante y no puede pedir red
en medio de una sesión. Todo lo demás se subordina a eso.

## 3. Requerimientos funcionales v1

### 3.1 Autenticación
- Registro y login con correo y contraseña.
- Confirmación de correo desactivada (ver decisión D-08).
- Recuperación de contraseña por correo (requiere red).
- La sesión persiste en el dispositivo. Solo el primer login necesita conexión.
- Cambiar contraseña y borrar cuenta desde Ajustes.

### 3.2 Catálogo
- Grupos musculares: crear, renombrar, ordenar, archivar.
- Ejercicios: crear con nombre, grupo, tipo de carga (externa o peso corporal),
  bandera de unilateral y descanso sugerido.
- Catálogo semilla precargado en el primer arranque, editable por el usuario.
- Archivar ejercicios y grupos. No se pueden eliminar si tienen historial.

### 3.3 Rutinas
- Crear rutina con nombre, notas y una lista ordenada de ejercicios.
- Por ejercicio: número de series, y por serie el tipo (calentamiento o normal),
  rango de repeticiones objetivo y peso objetivo opcional.
- Reordenar ejercicios y series.
- Editar y archivar rutinas sin afectar entrenamientos pasados.
- Duplicar una rutina.

### 3.4 Sesión de entrenamiento
- Iniciar desde una rutina, o iniciar una sesión libre sin rutina.
- Se despliegan todos los ejercicios con sus series planeadas.
- Capturar peso y repeticiones por serie, y marcarla como completada.
- Mostrar la referencia del entrenamiento anterior del mismo ejercicio, serie por
  serie, sin importar de qué rutina venga.
- Mostrar el mejor registro histórico del ejercicio.
- Durante la sesión: agregar series extra, saltar un ejercicio, agregar un ejercicio
  no planeado, sustituir un ejercicio, reordenar.
- La sesión sobrevive al cierre de la app y a la recarga.
- Terminar o abandonar la sesión.

### 3.5 Temporizador de descanso
- Arranca automáticamente al completar una serie, con el descanso del ejercicio.
- También arranca a demanda, sin haber completado nada: el botón de descanso está en la
  barra durante toda la sesión.
- La duración se elige de unos presets y queda guardada en el ejercicio de la sesión, así
  que las series siguientes ya arrancan con ella.
- Ajustable en vivo, pausable, reiniciable.
- Notifica al terminar con campana, vibración y notificación del sistema. La campana se
  apaga desde Ajustes; la vibración no, porque es el aviso que funciona en silencio.
- Sobrevive a que la app pase a segundo plano.

### 3.6 Historial
- Lista de sesiones con fecha, rutina, duración y resumen.
- Detalle de una sesión con todas sus series.
- Editar una sesión pasada (corregir un peso mal capturado).

### 3.7 Progreso
- Gráfica temporal por ejercicio: e1RM estimado como línea principal.
- Tonelaje por sesión como línea secundaria.
- Series efectivas por grupo muscular por semana.
- Récords personales por ejercicio.
- Peso corporal: captura manual y gráfica.

### 3.8 Sistema
- Funciona sin conexión al 100% después del primer login.
- Sincronización bidireccional automática al recuperar red.
- Indicador de estado de sincronización visible.
- Exportar todos los datos en JSON y las series en CSV.
- Unidades kg o lb, incremento mínimo configurable, calculadora de discos.

## 4. Fuera del v1

Se deja el espacio en el modelo de datos donde corresponde, pero no se implementa
la interfaz.

| Función | Motivo |
|---|---|
| Supersets y circuitos | La columna `superset_group` ya existe. La UI multiplica la complejidad de la pantalla de sesión. |
| Captura de RIR o RPE | El campo existe. Sumar un tercer input por serie encarece la interacción más valiosa de la app. |
| Dropsets explícitos en UI | El `set_type` ya los soporta. |
| Músculos secundarios | Cambia el reporte de volumen, no el registro. Se agrega con una tabla puente. |
| Detección de estancamiento y deload | Requiere historial real para calibrar los umbrales. |
| Tema claro | Ver decisión D-11. |
| Comparar dos ejercicios en una gráfica | Poco valor frente al costo de la UI. |
| Planificación de mesociclos | Otro producto. |
| Cardio, fotos de progreso, wearables, funciones sociales | Fuera del alcance. |
| Telemetría y reporte de errores | Ver decisión D-14. |

## 5. Registro de decisiones

Cada decisión es revisable, pero cambiarla exige leer la consecuencia.

---

### D-01 — Dexie es la fuente de verdad, no una caché
**Decisión.** La aplicación lee y escribe exclusivamente en Dexie. Supabase es
respaldo y transporte entre dispositivos. La UI nunca consulta Supabase.

**Consecuencia.** No existe estado de carga en las pantallas de datos. No hay
"reintentar" en la lectura. La app no distingue entre estar online y offline para
funcionar; solo para sincronizar.

---

### D-02 — El historial guarda snapshot, no referencias a la plantilla
**Decisión.** Al iniciar una sesión se copian a `workout_exercises` y `workout_sets`
el nombre del ejercicio, el nombre del grupo, la bandera de unilateral y los
objetivos de cada serie.

**Consecuencia.** Editar o archivar una rutina no altera el pasado. El costo es
duplicación de texto, que es irrelevante frente a la alternativa. Se conserva
`exercise_id` como referencia real porque la comparación entre sesiones depende de
la identidad del ejercicio.

---

### D-03 — Unilaterales: una fila por serie, peso por lado
**Decisión.** No hay columna `side`. Una serie unilateral es una fila. `weight` y
`reps` son por lado. El factor 2 se aplica solo al calcular tonelaje.

**Consecuencia.** La captura es idéntica para bilaterales y unilaterales, que es lo
que el usuario quiere. La gráfica de peso muestra la carga real de la mancuerna. Se
pierde la capacidad de registrar asimetría entre lados; se acepta.

---

### D-04 — Peso corporal progresa por repeticiones
**Decisión.** `exercises.load_type` es `external` o `bodyweight`. En `bodyweight`,
`weight` significa carga adicional: positiva para lastre, negativa para asistencia,
nula o cero para peso libre. La métrica principal de progreso es repeticiones
máximas en una serie; si hay carga adicional en el historial, se usa e1RM sobre
`peso_corporal + carga`.

**Consecuencia.** Las dominadas dejan de graficarse como una línea plana en cero.
El e1RM con lastre necesita el peso corporal de esa fecha, que se toma de
`body_weights` por proximidad; si no hay ninguno, la app lo pide una vez.

---

### D-05 — Catálogo semilla copiado desde el bundle
**Decisión.** Los ejercicios y grupos base viven en un JSON del bundle y se copian
a Dexie al crear la identidad local, sin intervención del servidor. Cada fila lleva
`seed_key` estable y `settings.seed_version` registra qué versión se aplicó.

**Consecuencia.** El primer arranque no depende de la red ni de un trigger de
Postgres. El usuario puede renombrar, mover de grupo y archivar los ejercicios
semilla sin restricciones. Agregar ejercicios en una versión futura inserta solo los
`seed_key` faltantes, sin duplicar ni pisar cambios del usuario.

---

### D-06 — Dos sesiones activas: gana la más reciente
**Decisión.** Al terminar cada pull, si hay más de un `workout` con
`status = 'in_progress'`, se ordena por `(started_at, id)` descendente. La primera
queda activa y las demás pasan a `abandoned`, con `ended_at` en su última serie
completada o en `started_at`.

**Consecuencia.** La regla es determinista, así que dos dispositivos llegan al mismo
resultado sin comunicarse. No se pierden datos: la sesión abandonada conserva sus
series y aparece en el historial.

---

### D-07 — LWW por fila, con el reloj del cliente
**Decisión.** El conflicto se resuelve comparando `updated_at` de la fila completa.
El cliente escribe `updated_at`; Postgres no tiene trigger que lo sobrescriba.

**Consecuencia.** Un cambio hecho el lunes offline y subido el viernes no le gana a
otro hecho el jueves. El riesgo es un reloj de dispositivo mal configurado; se
acepta porque un solo usuario rara vez edita la misma fila en dos dispositivos a la
vez, y la unidad de conflicto real (una serie) casi nunca se toca dos veces.

---

### D-08 — Sin confirmación de correo
**Decisión.** *Confirm email* desactivado en Supabase Auth. Sin OAuth en v1.

**Consecuencia.** El primer login funciona con red pero sin bandeja de entrada, que
es lo que sostiene la premisa "solo la primera vez necesita internet". Se pierde la
verificación de que el correo existe, lo que solo importa para la recuperación de
contraseña; se acepta.

---

### D-09 — La sesión de UI está separada de la credencial remota
**Decisión.** El acceso a la app lo decide un registro de identidad local en Dexie.
El token de Supabase solo lo necesita el motor de sincronización.

**Consecuencia.** Un token vencido o irrecuperable nunca bloquea la app; solo pausa
el sync y muestra un aviso. Los datos locales no se borran jamás por un fallo de
autenticación.

---

### D-10 — Operación de sync = fila completa
**Decisión.** El outbox guarda upserts de filas completas, no diferencias de campos.

**Consecuencia.** Coherente con LWW por fila. Cinco ediciones offline a la misma
serie se colapsan en un push. Se descarta la posibilidad de merge por campo, que
habría requerido mostrar conflictos al usuario.

---

### D-11 — Solo tema oscuro en v1
**Decisión.** Una sola paleta, oscura.

**Consecuencia.** Se entrena con luz mala, consume menos batería en OLED, y una
paleta bien resuelta se ve deliberada en lugar de a medias. Ahorra la mitad del
trabajo de tokens y de QA visual.

---

### D-12 — Migraciones aditivas y payload versionado
**Decisión.** Las migraciones de esquema solo agregan. Un renombre se hace en dos
releases. Cada operación del outbox lleva `payloadVersion` y el adaptador remoto
tiene *upcasters*.

**Consecuencia.** Un usuario que estuvo tres semanas sin conexión no pierde
operaciones pendientes al actualizar la app. El costo es disciplina en las
migraciones.

---

### D-13 — Dos métricas de volumen, no una
**Decisión.** Tonelaje solo dentro de un mismo ejercicio a lo largo del tiempo.
Series efectivas para carga por grupo muscular.

**Consecuencia.** Se evita el reporte engañoso de sumar tonelaje entre prensa y
curl. Ver documento 04 para las definiciones exactas.

---

### D-14 — Sin telemetría
**Decisión.** Ni analítica ni reporte de errores en v1.

**Consecuencia.** Los datos de entrenamiento de una persona no salen del par
dispositivo-Supabase. La depuración se apoya en la exportación JSON y en la lista de
operaciones en cuarentena visible en Ajustes.

---

### D-15 — La semana empieza en lunes, en zona horaria del usuario
**Decisión.** `settings.timezone` guarda la zona (por defecto `America/Monterrey`).
Los cortes semanales usan esa zona, no la del dispositivo.

**Consecuencia.** Una serie a las 11 de la noche cae en el día correcto, y viajar no
parte las semanas.

## 6. Criterios de terminado del v1

El v1 está listo cuando estas nueve afirmaciones son verificables:

1. Instalar la PWA, hacer login con red, activar modo avión y usar la app completa
   sin ningún error visible.
2. Registrar una sesión completa offline, cerrar la app a media sesión, reabrirla y
   continuar exactamente donde se quedó.
3. Recuperar la red y ver el estado pasar a sincronizado sin intervención.
4. Abrir la app en un segundo dispositivo y ver la misma sesión histórica.
5. Editar una rutina y comprobar que un entrenamiento pasado no cambió.
6. Ver, al iniciar un ejercicio, el peso y las repeticiones de la última vez, con la
   sesión anterior habiendo sido de otra rutina.
7. Completar una serie y que el temporizador notifique con la app en segundo plano.
8. Ver una gráfica de e1RM con al menos cuatro sesiones y que los números coincidan
   con un cálculo manual.
9. Exportar el JSON, borrar los datos locales, reimportar y quedar idéntico.
