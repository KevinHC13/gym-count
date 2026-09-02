# 05 — Diseño y UI

## 1. Dirección

### 1.1 De dónde sale

El vocabulario visual viene del mundo físico del proyecto: discos de competencia con
código de color, barras calibradas, magnesio, cuadernos de carga. No de las
convenciones de las apps de fitness, que son todas la misma tarjeta redondeada con un
degradado morado.

Los colores de disco de la federación internacional son un sistema semántico real que
cualquier persona que entrena ya sabe leer:

| Disco | Color | Hex |
|---|---|---|
| 25 kg | rojo | `#C8322C` |
| 20 kg | azul | `#1F5FBF` |
| 15 kg | amarillo | `#E0A81C` |
| 10 kg | verde | `#3C8C46` |
| 5 kg | blanco | `#E8E4D9` |
| 2.5 kg | negro | `#2B2C29` |
| 1.25 kg | cromo | `#9A9C94` |

Ese es el único cromatismo de la app. No se inventa una paleta de marca: se toma la
que el usuario ya tiene en las manos.

### 1.2 Lo que se descartó y por qué

Se descartó explícitamente "fondo casi negro con un acento verde ácido". Es uno de los
tres clichés de interfaz generada por IA, junto con el crema con serif y terracota, y
el estilo periódico de hairlines. Se ve moderno hasta que se ve por décima vez.

También se descartó el aspecto por defecto de shadcn/ui, las tarjetas dentro de
tarjetas y los degradados.

**Revisión (septiembre de 2026).** Se adopta shadcn/ui sobre Tailwind v4, pero no su
aspecto: la decisión que se revierte es la de escribir a mano cada control con
comportamiento —hojas, popovers, grupos de selección—, no la de la paleta. Los tokens de
`tokens.css` siguen siendo la fuente de verdad y se exponen a Tailwind con `@theme` en
`src/ui/theme/tailwind.css`, así que los componentes generados nacen en los colores de
disco y no en el zinc por omisión. Lo descartado arriba sigue descartado.

La migración es incremental: los componentes en `src/ui/components/ui/` son de shadcn y
el temporizador de descanso está escrito con ellos; el resto de las pantallas sigue
sobre las clases BEM de `base.css`. Para que convivan, `base.css` se importa **dentro de
la capa `components`** desde `tailwind.css`. Sin eso el CSS sin capa le gana a cualquier
`@layer`, y un `button { border: 0 }` suelto anulaba en silencio todas las utilidades.

### 1.3 El elemento firma

**La barra de discos.** Cada serie con carga externa muestra su peso como segmentos de
color de disco, en proporción, igual que una barra montada vista de lado:

```
102.5 kg   ████ ███ ██ █ ▏          (25 · 20 · 15 · 2.5 por lado)
```

Aparece en tres lugares y hace tres trabajos con un solo elemento:

1. En la fila de serie durante la sesión: se lee la carga sin leer el número.
2. Como calculadora de discos: es literalmente qué poner en la barra, sin pantalla
   aparte.
3. En el detalle del historial: la progresión de carga se ve como un patrón de color
   creciendo hacia abajo en la lista.

Cuando `plateBreakdown` deja residuo, el último segmento va rayado y aparece la
leyenda "no exacto con tus discos".

Para ejercicios de peso corporal no hay barra: el número de repeticiones ocupa su
lugar con la tipografía de display.

### 1.4 Riesgo asumido

La serie activa se muestra **invertida**: fondo `chalk` (claro) y texto `graphite`
sobre una interfaz oscura. Es la única superficie clara de toda la app. A un metro de
distancia, con el teléfono en el suelo, se ve exactamente en qué serie vas sin
enfocar la vista.

## 2. Tokens

### 2.1 Color

```css
:root {
  /* base: grafito cálido, no negro puro */
  --canvas:        #17181A;
  --surface:       #1E2023;
  --surface-raised:#262A2D;
  --hairline:      rgba(232, 228, 217, 0.10);
  --hairline-firm: rgba(232, 228, 217, 0.18);

  /* texto: magnesio sobre hierro */
  --chalk:         #E8E4D9;
  --iron:          #9A9C94;
  --iron-dim:      #6A6C66;

  /* discos: cromatismo semántico */
  --plate-25:      #C8322C;
  --plate-20:      #1F5FBF;
  --plate-15:      #E0A81C;
  --plate-10:      #3C8C46;
  --plate-5:       #E8E4D9;
  --plate-2-5:     #2B2C29;
  --plate-1-25:    #9A9C94;

  /* estado */
  --record:        #C8322C;   /* PR: rojo del disco más pesado */
  --timer:         #1F5FBF;   /* descanso: azul del 20 */
  --danger:        #C8322C;
  --ok:            #3C8C46;
}
```

Reglas de uso del color:

1. `--chalk` y `--iron` cargan el 95% de la interfaz. El color es la excepción.
2. `--record` aparece solo en un PR. Nunca decorativo.
3. `--timer` aparece solo en el temporizador.
4. `--danger` solo en hojas de confirmación destructiva, nunca en un botón visible en
   reposo.
5. La serie activa **no usa color**: usa inversión de contraste. El contraste es más
   barato y más legible que la saturación.

### 2.2 Tipografía

```css
:root {
  --font-display: 'Archivo', system-ui, sans-serif;   /* variable, eje wdth */
  --font-body:    'IBM Plex Sans', system-ui, sans-serif;
  --font-data:    'IBM Plex Mono', ui-monospace, monospace;
}
```

- **Archivo** para números y títulos. Es un grotesco industrial con eje de anchura
  variable: los números grandes van en `font-stretch: 112%`, que da el aire de una
  marca estampada en un disco.
- **IBM Plex Sans** para texto de interfaz. Técnica sin ser fría, y no es Inter.
- **IBM Plex Mono** para unidades, cronómetro y etiquetas de dato. La misma familia
  mantiene la coherencia.

Todos los números llevan `font-variant-numeric: tabular-nums`. Un peso que cambia de
40 a 42.5 no debe mover el layout.

Escala:

| Rol | Tamaño | Familia | Peso | Tracking |
|---|---|---|---|---|
| Número de sesión (peso, reps) | 56 px | display 112% | 500 | −0.02em |
| Número secundario | 32 px | display 108% | 500 | −0.01em |
| Título de pantalla | 24 px | display 100% | 500 | −0.01em |
| Nombre de ejercicio | 17 px | body | 500 | 0 |
| Cuerpo | 15 px | body | 400 | 0 |
| Etiqueta y referencia | 13 px | body | 400 | 0 |
| Unidad y dato mono | 11 px | data | 400 | 0.04em |

Dos pesos únicamente: 400 y 500. Nada de 600 ni 700.

Todo en formato oración. Nunca mayúsculas completas, ni siquiera en etiquetas: los
`text-transform: uppercase` con tracking amplio son el tic visual más común de las
plantillas.

### 2.3 Espacio y forma

```css
:root {
  --unit: 4px;              /* toda medida es múltiplo */
  --gutter: 20px;           /* margen lateral de pantalla */
  --row-gap: 24px;          /* ritmo vertical entre bloques */
  --radius-control: 8px;
  --radius-sheet: 20px;
  --touch-min: 48px;
}
```

- **Sin tarjetas.** Filas a sangre completa separadas por `--hairline`. Las tarjetas
  desperdician 40 px de ancho por fila y son el aspecto de plantilla por excelencia.
- Radio 0 en filas, 8 px en controles, 20 px solo en hojas modales.
- Sin sombras. La jerarquía se hace con superficie y hairline.
- Área táctil mínima real de 48×48, medida en el elemento interactivo y no en el
  ícono.

### 2.4 Iconografía

Lucide, stroke 1.5, tamaño 20 px, solo funcional. Un ícono decorativo al lado de un
título es ruido. Sin emoji en ninguna parte, ni en estados vacíos.

### 2.5 Movimiento

Dos animaciones en toda la aplicación:

1. **Completar serie:** `scale(0.98 → 1)` con el relleno de la fila activa, 180 ms,
   `cubic-bezier(0.2, 0, 0, 1)`.
2. **Drenado del temporizador:** el anillo se vacía en tiempo real.

Todo lo demás es cambio de estado instantáneo. Las transiciones de página, los
desvanecidos y los skeletons no existen: los datos son locales y aparecen en el mismo
frame. Un skeleton en esta app sería una animación fingiendo una espera que no ocurre.

`@media (prefers-reduced-motion: reduce)` desactiva ambas.

## 3. Componentes

### 3.1 `SetRow`

El componente más importante. Tres estados:

```
pendiente     1   40.0 kg  ×  8      ← 40 × 8            ░░░░░
activa       ▐2   42.5 kg  ×  ─      ← 40 × 8            ▓▓▓▓▓   [✓]
completada    3   42.5 kg  ×  9      ↑ récord            ▓▓▓▓▓
```

- Número de serie a la izquierda, 13 px `--iron`. Las de calentamiento llevan `C` en
  lugar de número.
- Peso y repeticiones en 56 px display, tabulares, con la unidad en 11 px mono.
- Referencia anterior a la derecha, 13 px `--iron-dim`, con `←`.
- Barra de discos al pie de la fila, 6 px de alto.
- Fila activa: fondo `--chalk`, texto `--graphite`, indicador de 3 px a la izquierda.
- Botón de completar de 48×48 en el borde derecho, dentro del alcance del pulgar.
- Al completar con récord, la etiqueta `↑ récord` en `--record`.
- **Los campos llegan rellenos de verdad, no con un número fantasma.** Al abrir el
  ejercicio, la sesión escribe en cada serie pendiente lo que se hizo en **esa misma
  posición** la vez pasada —la tercera se compara con la tercera, igual que la
  referencia `←` que la fila enseña—; sin historial, el objetivo de la rutina; y en una
  serie más allá de las que hubo la vez pasada, la última que se hizo hoy. Antes esto se
  pintaba como `placeholder` en `--iron-dim` y se adoptaba al completar: un campo que
  parece lleno sin estarlo se lee como un dato ya capturado, y era la confusión más
  reportada de la pantalla.
- Cada serie se rellena **una sola vez por montaje**. Vaciar un campo a propósito —una
  serie sin peso, unas dominadas— tiene que quedarse vacío; un efecto que repone el
  valor en el render siguiente pelea contra el usuario.
- El peso puede faltar de verdad y ahí se queda vacío: dominadas y fondos se registran
  sin peso y así deben quedar.

### 3.2 `NumberField`

```
   [ − ]     42.5     [ + ]
             kg
```

- Los botones `−` y `+` miden 56×56 y aplican `settings.weightIncrement`.
- El número es un input con `inputMode="decimal"`, sin flechas nativas, alineado al
  centro, 56 px display.
- Se usa más el stepper que el teclado, así que el stepper es lo grande.
- Reps: mismo componente con `inputMode="numeric"` e incremento 1.
- Pulsación sostenida acelera después de 500 ms.
- No tiene `placeholder`: quien lo usa le pasa el valor de verdad. El stepper parte de
  lo que el campo contiene, o de 0 si está vacío.

### 3.3 `PlateBar`

Segmentos proporcionales al peso de cada disco, en el orden en que se cargan (mayor
al centro). Alto 6 px, sin bordes, 1 px de separación entre segmentos. Residuo con
patrón rayado. Tocar la barra abre la hoja de calculadora de discos con el desglose
por lado.

### 3.4 `RestTimer`

Barra inferior fija durante la sesión, 64 px de alto. Existe **siempre**, también en
reposo: el descanso tiene que poder arrancarse sin haber completado una serie, y una
barra que aparece y desaparece mueve la lista de series bajo el pulgar.

En reposo ofrece el descanso vigente del ejercicio en curso:

```
┌────────────────────────────────────────────┐
│  ◷  Descanso  3:00                         │
└────────────────────────────────────────────┘
```

Corriendo:

```
┌────────────────────────────────────────────┐
│  ◔  1:47        −15s   +15s      saltar    │
└────────────────────────────────────────────┘
```

- Anillo de 32 px drenándose en `--timer`. El denominador es `TimerState.totalMs`, que
  vive en el puerto y no en la interfaz: cuando lo guardaba un `useState`, un remontaje
  a media cuenta dejaba el anillo vacío con el número corriendo. `totalMs` solo crece,
  así que cuatro toques de +15s no lo desbordan.
- Tiempo en mono 24 px.
- Al terminar: campana sintetizada (dos parciales con caída exponencial, sin archivo de
  audio que precachear), vibración `[180, 90, 180]`, notificación del sistema y la barra
  pasa a `--ok` por 3 s. El reparto depende de si la app está a la vista: **en primer
  plano** avisa la app —campana y vibración— y la notificación va en `silent: true` para
  no sonar dos veces; **en segundo plano** es al revés, porque el audio de una pestaña
  oculta se estrangula y `vibrate` no hace nada. La campana se apaga desde Ajustes
  (`settings.timerSound`); la vibración no tiene interruptor a propósito, porque es
  justo el aviso que sirve con el teléfono en silencio. Negar el permiso de
  notificaciones no deja al usuario sin aviso: la campana y la vibración no dependen de
  él. El
  verde se dispara en el flanco corriendo → parado en 0, y **no** al saltar: `cancel()`
  deja el mismo estado que terminar, así que quien sabe la diferencia es quien pulsa
  saltar y lo marca antes de llamar al puerto.
- La fuente de verdad es un timestamp objetivo, nunca un `setInterval` acumulado.
- Tocar la barra abre `RestDrawer`. La zona tocable es **toda la caja** hasta los
  controles de la derecha, alto completo incluido, no solo el número: apuntar a un texto
  de 24 px con el pulgar entre series es más puntería de la que nadie tiene libre.

#### `RestDrawer`

Hoja flotante desde abajo (`Drawer` de shadcn, sobre vaul: cierre por arrastre, por
toque fuera y con Escape). Es donde se elige la duración:

- Encabezado `Descanso · {ejercicio}`, porque la elección se guarda en ese ejercicio.
  Sin ejercicio en curso el encabezado es solo `Descanso`.
- Cuenta atrás en mono 72 px, que es la vista para dejar el teléfono en el suelo y verlo
  de lejos. En reposo muestra la duración seleccionada, no un `0:00` muerto.
- `Progress` lineal en `--timer` debajo del número.
- `ToggleGroup` de selección única con ocho presets —30 s, 45 s, 1:00, 1:30, 2:00, 3:00,
  4:00, 5:00— en dos filas de cuatro, cada botón de 48 px de alto y del ancho de su
  celda. Son ocho porque la rejilla es de cuatro columnas y con siete la segunda fila
  dejaba un hueco que se leía como algo a medio dibujar; con una lista mucho más larga,
  elegir entre series costaría más atención que el descanso.
- El grupo lleva `w-full` y cada botón también: el `ToggleGroup` generado por shadcn trae
  `w-fit` y sus items `w-auto shrink-0`, así que sin sobrescribirlos la rejilla se
  encogía al contenido y los presets quedaban apelmazados en la mitad izquierda de la
  hoja. Al ancho completo, la rejilla alinea con los botones de acción de abajo.
- Elegir un preset hace **dos cosas de un solo toque**: arranca el descanso y lo fija en
  el `WorkoutExercise` vía `setWorkoutExerciseRest`. Pedir "elige" y luego "inicia" con
  las manos ocupadas es un toque de más por serie. La hoja no se cierra al elegir: el
  número grande confirma que arrancó.
- Volver a tocar el preset activo reinicia ese mismo descanso —te distrajiste—, en lugar
  de deseleccionarlo.
- Acciones: −15s, +15s, Pausar/Reanudar y Saltar. Todas deshabilitadas en reposo.

### 3.5 `ProgressChart`

Una línea, sin cuadrícula, sin leyenda, relleno al 8%. Solo los extremos anotados.
Un toque muestra el valor del punto. Los récords se marcan con un punto en
`--record`. Cambio de métrica (por ejemplo al empezar a usar lastre) se marca con una
línea vertical de hairline y una etiqueta mono de 11 px.

### 3.6 `SyncPill`

Píldora discreta en la barra superior. Seis estados según el documento 03. En
`sin-red` es gris, nunca roja: es el estado normal de un gimnasio en un sótano.

### 3.7 `Sheet`

Hoja modal desde abajo, radio 20 px superior, `--surface-raised`, con asa de arrastre.
Todas las creaciones y ediciones cortas viven aquí, no en rutas. Cierre por arrastre y
por toque fuera.

## 4. Pantallas

### 4.1 Hoy — `/`

```
┌──────────────────────────────┐
│ jueves 28 de agosto      ◔   │
│                              │
│ 24                           │  ← número grande: semana en curso
│ series esta semana           │
│ ────────────────────────     │
│                              │
│ Continuar                    │  ← si hay sesión activa
│ Empuje A · 18 min · 4/12     │
│ ────────────────────────     │
│                              │
│ Empezar entrenamiento        │
│                              │
│ Últimas sesiones             │
│ mar 26  Tirón A    52 min    │
│ dom 24  Pierna B   61 min    │
│ vie 22  Empuje A   48 min    │
└──────────────────────────────┘
```

Si hay sesión activa, "Continuar" es lo primero y ocupa el ancho completo.

Estado vacío: "Todavía no hay entrenamientos. Crea una rutina para empezar" con
botón a Rutinas. Sin ilustración, sin emoji.

### 4.2 Rutinas — `/routines`

Lista de filas: nombre, número de ejercicios, última vez que se hizo. Toque abre el
detalle; toque sostenido ofrece duplicar y archivar.

Detalle (`/routines/:id`): lista de ejercicios con sus series, editable en el lugar.
El botón principal es "Empezar", fijo abajo.

### 4.3 Sesión — `/session/:id`

Pantalla completa, sin navegación inferior, sin botón de retroceso accidental.

```
┌──────────────────────────────┐
│ ← Empuje A          18:42  ⋯ │
│                              │
│ Press de banca               │
│ pecho · descanso 3:00        │
│ mejor: 47.5 kg × 8           │
│ ────────────────────────     │
│ C   40.0 kg × 5         ░░   │
│                              │
│▐1   42.5 kg × ─    ← 42.5×8  │
│     [−]  42.5  [+]      [✓]  │
│     ▓▓▓▓▓▓                   │
│                              │
│ 2   ─       × ─    ← 42.5×8  │
│ 3   ─       × ─    ← 40.0×9  │
│ ────────────────────────     │
│ + serie                      │
│                              │
│ Aperturas en polea           │
│ ...                          │
│                              │
├──────────────────────────────┤
│ ◔ 1:47   −15s  +15s  saltar  │
└──────────────────────────────┘
```

- Solo el ejercicio en curso está expandido. Los demás son filas colapsadas con su
  progreso (`3/3`).
- El campo activo está siempre en el tercio inferior de la pantalla, arriba de la
  barra del temporizador.
- Screen Wake Lock activo mientras la pantalla está abierta.
- `⋯` abre: agregar ejercicio, sustituir, reordenar, saltar, notas, terminar,
  abandonar.
- Salir de la pantalla no termina la sesión. La sesión solo termina explícitamente.

### 4.4 Resumen al terminar

Toma la pantalla completa una vez. Duración, series, tonelaje, récords logrados en
`--record`, comparación con la última vez que se hizo la misma rutina. Un solo botón:
"Listo".

Los récords son el único momento donde la app celebra algo, y lo hace con un número y
un color, no con una animación.

### 4.5 Progreso — `/progress`

Volumen semanal por grupo muscular como barras horizontales con el color del grupo
tomado de su orden en el catálogo. Debajo, lista de ejercicios con su e1RM actual y la
variación contra hace cuatro semanas.

Detalle (`/progress/:exerciseId`): gráfica, récords, historial de sesiones de ese
ejercicio.

### 4.6 Ejercicios — `/exercises`

Agrupados por grupo muscular, buscables. Crear y editar en hoja modal:

```
Nombre
Grupo               [Bíceps ▾]
Tipo de carga       [Externa ▾]
Unilateral          [ ]
Descanso sugerido   90 s
```

### 4.7 Ajustes — `/settings`

Secciones: Unidades y discos, Sincronización, Datos, Cuenta.

- Sincronización: estado, último sync, botón manual, lista de operaciones en
  cuarentena con reintentar y descartar.
- Datos: exportar JSON, exportar CSV, importar JSON.
- Cuenta: correo, cambiar contraseña, cambiar de usuario, cerrar sesión y borrar del
  dispositivo, borrar cuenta.

### 4.8 Login — `/login`

Correo, contraseña, entrar, crear cuenta, olvidé mi contraseña. Es la única pantalla
que exige red y lo dice: "Necesitas conexión solo esta primera vez".

## 5. Responsivo

Mobile first. Se diseña a 390 px y se adapta hacia arriba.

| Ancho | Cambios |
|---|---|
| < 480 px | Base. Una columna, navegación inferior de 4 pestañas. |
| 480 a 899 px | Márgenes crecen a 32 px, contenido con `max-width: 560px` centrado. |
| ≥ 900 px | Navegación pasa a barra lateral. La sesión mantiene una columna de 560 px centrada. |

La sesión de entrenamiento **no se ensancha** en escritorio. Estirar filas a 1400 px
las vuelve ilegibles y nadie entrena frente a un monitor.

## 6. Accesibilidad

- Contraste mínimo 4.5:1 en texto. `--iron` sobre `--canvas` da 5.1:1; `--iron-dim`
  solo para texto de 13 px o mayor y nunca para información esencial.
- Foco visible en todo elemento interactivo: contorno de 2 px en `--chalk`.
- Toda acción con ícono lleva `aria-label`.
- El temporizador anuncia el fin por `aria-live="assertive"`.
- La barra de discos es decorativa y redundante: siempre va acompañada del número.
  Lleva `aria-hidden="true"`.
- Navegable con teclado completo, incluyendo la captura de series.

## 7. Copy

Voz: directa, sin exclamaciones, sin motivación de póster.

| No | Sí |
|---|---|
| "¡Excelente trabajo! 💪" | "Récord: 47.5 kg × 8" |
| "Ups, algo salió mal" | "No se pudo guardar. Reintenta" |
| "Aún no hay nada aquí" | "Crea una rutina para empezar" |
| "Enviar" | "Guardar rutina" |
| "¿Estás seguro?" | "Se borrarán 12 cambios sin sincronizar" |

Reglas:

- Sentencia en formato oración, sin punto final en botones ni etiquetas.
- El verbo del botón coincide con el resultado: "Guardar rutina" produce
  "Rutina guardada".
- Los errores dicen qué pasó y qué hacer, en una frase, sin disculparse.
- Los estados vacíos son una invitación a actuar, no una disculpa.
- Nunca "simplemente", "fácil", "por favor".

## 8. Fuentes y carga

Archivo e IBM Plex se autoalojan como subconjuntos woff2 en `public/fonts`, con
`font-display: swap` y `preload` de los dos pesos críticos (Archivo 500, Plex Sans
400). No se cargan desde Google Fonts: la app tiene que verse igual en el primer
arranque offline después de instalarse.
