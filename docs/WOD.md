# openGym WOD

Ciclos de entrenamiento funcional sobre openGym: de 4 a 12 semanas, a la medida del material, el
nivel y el tiempo de cada persona. Todo son reglas, sin conexión y sin IA.

## Dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `frontend/src/lib/wod/moves.ts` | Movimientos, levantamientos, técnica, calentamientos. **Aquí se añaden ejercicios.** |
| `frontend/src/lib/wod/engine.ts` | El motor: semanas, fuerza, WOD, tiempos, sustituciones |
| `frontend/src/lib/wod/load.ts` | Los kilos: 1RM, material disponible, regreso tras un parón |
| `frontend/src/lib/wod/cycle.ts` | El ciclo en marcha: empezar, pausar, avanzar, omitir, recalcular, terminar |
| `frontend/src/lib/wod/adapt.ts` | Lo que el ciclo aprende de cómo han ido las sesiones |
| `frontend/src/lib/wod/bench.ts` | Los WOD de referencia y la comparación de resultados |
| `frontend/src/lib/wod/progress.ts` | Los datos de la pantalla de evolución |
| `frontend/src/lib/wod/next.ts` | Lo que el último ciclo recomienda para el siguiente |
| `frontend/src/lib/wod/routine.ts` | Convierte una sesión en una rutina normal de openGym |
| `frontend/src/views/Wod.jsx`, `WodProgress.jsx`, `components/wod/` | Pantallas |
| `frontend/src/locales-wod/es.js` | Textos en español (las claves son el texto en inglés) |
| `frontend/src/lib/wod/own.ts`, `frontend/public/exercise-media/own/` | Ejercicios propios que el catálogo no tiene y animaciones propias (también las que sustituyen a `5287` y `1520`). Nunca dentro de `catalogue/`. Vídeo WebP de 180 px y foto `<id>-still.webp`; los ids `wod-…` no se cambian nunca |
| `frontend/src/locales-wod/exercises-es.js` | Descripción y pasos en español de los ejercicios que el catálogo solo tiene en inglés |
| `frontend/src/components/wod/Help.jsx` | Glosario (AMRAP, RPE, 1RM…) y para qué sirve cada bloque |
| `frontend/src/lib/wod/source.ts` | Enlaces al código de esta versión y al openGym original |
| `frontend/src/lib/gym/`, `views/Gym.jsx`, `views/StartAsk.jsx`, `components/gym/` | El plan de gimnasio y la pregunta inicial |
| `frontend/src/lib/circuit.js` | Reloj de openGym, con el modo nuevo `fortime` |
| `frontend/src/lib/boxday/`, `views/BoxDay.jsx`, `components/boxday/` | El WOD del box: pegar el texto, corregirlo y guardarlo |
| `frontend/src/lib/box.js`, `components/wod/BoxClock.jsx` | El modo box del reloj |

Los datos viven en una sola clave del perfil, `S.wod`. Las sesiones de la semana son rutinas
normales en la cola de openGym (`S.queue`), así que Inicio, historial, widgets y avisos funcionan
sin saber nada de ciclos.

## Reglas del motor (versión 2)

- **Determinista.** La misma configuración y la misma semilla dan el mismo ciclo. Un ciclo empezado
  no cambia solo: los resultados cambian los pesos, no las sesiones.
- **Semana.** Cada objetivo tiene su reparto de sesiones según los días (`TYPES`).
- **Fuerza.** Sube del 68 al 85 % del 1RM (`WAVE`). Hay una semana suave antes de superar el máximo
  de semanas seguidas (6 por defecto). Con 30 minutos no hay fuerza.
- **WOD.** Se alternan duraciones, no se repite el modo dos sesiones seguidas y los movimientos
  recientes puntúan menos. Un movimiento no dominado nunca sale en un WOD.
- **Pesos.** Un porcentaje exige un 1RM de los últimos 180 días o una marca escrita. Sin referencia,
  barra vacía. Con poco peso disponible, más repeticiones.
- **Tiempo.** Cada bloque tiene su presupuesto (`BUDGET`) y la suma nunca pasa de los minutos pedidos.
- **Ausencias.** Si en la semana se entrenó algo, lo que falta se descarta y se avanza. Si no se
  entrenó nada, el ciclo espera. Tras más de 10 días (ajustable), la semana es un 20 % más suave.
- **Dos sesiones de fuerza perdidas seguidas:** la semana siguiente empieza por fuerza.

## El reloj en modo box (`box.js`)

En AMRAP, For Time y EMOM no se marca nada durante el WOD: se ve el reloj con la lista entera y el
resultado se dice al final. Es lo normal; "Marcar ejercicio a ejercicio" (en el perfil WOD y en la
pantalla antes de iniciar el reloj) vuelve al modo de openGym. Se guarda en `S.wod.prefs.clock`.

- **AMRAP**: al acabar, rondas completas y repeticiones sueltas. "+1 ronda" es opcional: propone el
  número de rondas y da el tiempo de cada una.
- **For Time**: "Terminado" guarda el tiempo. Si se tocó por error, el reloj sigue como si nada. Si se
  acaba el tiempo límite, pregunta hasta dónde se llegó.
- **EMOM**: avanza solo. Al final pregunta si faltó algún intervalo, salvo que se marcaran todos.
- **Series**: `boxFill` convierte la respuesta en el registro que habría dejado marcarlo todo, así que
  historial, WOD de referencia y adaptación no distinguen un modo de otro. No hay tiempo por ejercicio.
- **Resultado pendiente**: se vuelve a pedir al abrir la app, al iniciar otro reloj y al terminar el
  entrenamiento. Si lo termina un reloj de muñeca, queda como parado y no cuenta para comparar.
- Un bloque con descanso entre rondas usa siempre el modo ejercicio a ejercicio.

## El WOD del box (`lib/boxday/`)

Se pega el texto que publica el box, la app lo lee, la persona lo corrige y se guarda con su
resultado. Todo con reglas y sin conexión.

- **`read.ts`** separa partes (calentamiento, fuerza, WOD), relojes, turnos (A, B, C) y movimientos.
  Lo que no entiende queda en `unread` y se enseña. `samples.ts` son días reales, y sirven de prueba.
- **`names.ts`** busca el ejercicio del catálogo. `near` significa «lo más parecido» y se dice en
  pantalla. Un nombre que no se reconoce se queda sin ejercicio: nunca se inventa. **Aquí se añaden
  nombres**, los concretos antes que los generales.
- **`save.ts`** pasa lo hecho a series. Solo entra en el historial lo que se sabe: un «máx.» sin
  contar, un AMRAP sin rondas o los metros se quedan en el texto. El calentamiento no cuenta.
- El texto, los resultados y las elecciones van en el propio entreno (`w.box`), no en `S.wod`, porque
  `S.wod` se sincroniza como un solo valor. Las elecciones de la próxima vez se leen de ahí.
- Los WOD llevan `noProg`, y uno hecho ligero no baja un 1RM escrito a mano (`load.ts`, `refKg`). La
  fuerza sí cuenta.
- La cifra junto a un cajón es su altura (`Opt.h`), nunca kilos.
- «*Advanced: HSPU» debajo es otra opción de la línea que acaba en los mismos asteriscos (`starred`). Si solo
  cambia el peso, o hay dos líneas marcadas, se queda en nota.
- Con «21-15-9» en unas líneas sí y en otras no, `Part.mixed` avisa y no se inventan rondas.
- `detail.ts` reparte el entreno guardado por partes (historial y "Copiar como texto") y dice qué falta
  antes de guardar. Los guardados antes de la 1.4.7009 no llevan `lines`: se vuelve a leer su texto.
- **Relojes sueltos** (`/clocks`: `lib/clocks.ts`, `views/Clocks.jsx`): AMRAP, por tiempo, EMOM, trabajo y descanso,
  Tabata y cuenta atrás, fuera de cualquier WOD. Cada uno es una parte inventada sin ejercicios sobre el reloj de la
  nota (`BoxDayClock` con `plain`). No guardan nada en el historial; los ajustes y el reloj en marcha, en `gym_clocks`
  de este móvil. Uno a la vez, porque comparten la alarma: no arrancan con un entrenamiento o el reloj del box en marcha.
- **Reloj de la nota** (`clock.ts`, `components/boxday/BoxDayClock.jsx`), sobre `circuit.js`. Vive en la nota
  (`draft.run`), nunca en el historial, y lo que mide va directo al resultado de la parte (`resultOf`).
  - AMRAP: preparación, A, descanso, B. Intervalos con una estación por turno, cada una con su duración y su
    descanso (`clock.caps`, `clock.rests` cuando no son iguales); las rondas, a `res.scores`. «AMRAP 5´», «Rest
    2´», «AMRAP 8´» sin letras son una sola parte; sin descanso escrito siguen siendo dos.
  - EMOM: una estación por turno, incluidos los de descanso. Si los bloques no caben justos, dura lo que
    dice el texto (`clock.turns`). Al pararlo antes, solo cuentan las rondas enteras.
  - Por tiempo: cuenta hacia arriba. «Terminado» guarda la marca; si llega al límite, pregunta hasta dónde.
  - Trabajo/descanso (`onoff`): una estación por turno de todo el reloj. Cada ejercicio sin cifras es un turno;
    con cifras, la lista entera. Un descanso escrito entre rondas ocupa el lugar del corto (`clock.rest`).
  - No sale en series sueltas, si hay más o menos duraciones que bloques, si el texto da dos duraciones que no
    cuadran, en un trabajo/descanso de un solo turno sin rondas dichas, ni en un Tabata de varios ejercicios
    (pueden ser ocho seguidas de cada uno o por turnos). Los pitidos suenan con la página del box abierta; fuera de
    ella, solo los avisos del teléfono.
- "Pegar y leer" (`paste.ts`) usa en Android un complemento propio, `PasteTextPlugin.java`: la vista web
  no deja leer el portapapeles.
- **Metros** (carrera, remo, bici, arrastres): van al historial con el modo `distance` de openGym (`{ m, w }`), sin
  inventar tiempos. «400 m» a secas es carrera. En una ronda a medias cuentan los metros que van antes de una
  repetición hecha. El shuttle run es un ejercicio propio (`wod-shuttle-run`), con su animación. También lo es el hang clean and jerk
  con una mancuerna (`wod-one-db-hang-cj`), que se anota por lado: el del catálogo es con dos.
- **Calorías** (`{ cal }`, modo `cardio`) y **segundos** (`{ sec }`, modo `time`): también van al historial. En «40″ on, 20″ off»,
  una línea sola sin cifra cuenta los segundos de trabajo. Un «por tiempo» se guarda como terminado, salvo que se marque
  «Se acabó el tiempo».
- **Una línea por ejercicio** (`Line` en `BoxDay.jsx`): dice lo que se va a guardar. Opciones, cifras y cambio de ejercicio salen al
  tocarla; a la vista solo queda la casilla de lo que nadie más sabe (un "max", los kilos de fuerza).
- **Cash In, rondas y Cash Out** (`Move.lead`, `stages` en `BoxResults.jsx`): van en bloques con su nombre en la nota, el reloj y el
  historial. Un entreno guardado antes no tiene `lead` y sale seguido.
- **En pareja** (`Move.half`, `Line.both`; `boxday.pairs.test.ts`): en las repeticiones "1:1" y en el Cash In/Out de un WOD en
  pareja se guarda la mitad, a la vista y para corregir. Lo sincronizado va entero y, con un peso para
  la barra y otro para la mancuerna, mitad con cada una (`Move.split`, `Line.split`). El Cash Out (`Move.last`) va tras la última
  ronda: si se acabó el tiempo, solo cuenta con las rondas completas y lo que se escriba.
- La nota sin guardar vive solo en el dispositivo (`gym_box_draft`).
- `boxday.styles.test.ts` recoge las formas de escribir vistas en dos años de sesiones de un box, con
  líneas inventadas. Los textos reales no van en el repositorio. Mejor dejar un nombre sin ejercicio
  que darle uno que solo suena parecido («kip swing» no es un swing con kettlebell).

## Adaptación (`adapt.ts`)

Al terminar una sesión, la app pregunta cómo ha ido: fácil, bien, duro o demasiado. Es opcional. Las
respuestas se guardan en `S.wod.feels`, por entrenamiento. Lo que se ajusta **no se guarda**: se
calcula cada vez a partir del historial, así que corregir o borrar una sesión corrige el ajuste.

- **Carga.** 2,5 % por sesión y levantamiento, hasta ±5 % sin preguntar y ±15 % como máximo por ciclo.
  Mandan, por este orden: repeticiones falladas con el peso previsto, RPE o RIR de las series (1,5
  puntos de diferencia con lo previsto) y la respuesta general. Si la sesión ya ha subido el 1RM, no se
  suma nada. Las sesiones suaves no cuentan.
- **Discos.** Hacia abajo se redondea a la baja. Hacia arriba, al peso más cercano que no pase del
  límite: con barras muy ligeras puede no moverse.
- **WOD.** 10 % menos tras dos sesiones duras seguidas y 20 % si las dos fueron demasiado. Vuelve a lo
  previsto tras dos buenas. Nunca crece. No se suma al regreso tras un parón: vale el mayor de los dos.
- **For Time sin terminar.** Cuenta como duro, o como demasiado con menos de dos tercios hechos.
- **Semana suave.** Se propone si dos de las tres últimas sesiones fueron demasiado. Con la semana sin
  empezar se adelanta la que estaba prevista; con la semana empezada, se aligera lo que queda.

## WOD de referencia (`bench.ts`)

Un ciclo nuevo lleva el mismo en la primera y en la última semana. Se elige según material, nivel,
objetivo y tiempo, y se puede apagar en el perfil WOD. Murph solo se hace a mano.

- **Colocación.** En un día sin fuerza pesada, sin técnica antes. Si la semana solo tiene días de
  fuerza, va después de la fuerza las dos veces.
- **Congelado.** Movimientos, repeticiones, reloj y kilos (`Wod.fix`). La última semana usa los kilos
  que se movieron de verdad en la primera. No se recorta tras sesiones duras.
- **Comparación.** El resultado se lee del entrenamiento y no se guarda. Solo se comparan dos intentos
  idénticos (`Attempt.sig`). Cambiar un movimiento, el peso o las repeticiones, o hacerlo en una
  semana suave, impide comparar.
- **Barra.** Solo se elige uno con barra si hay un 1RM escrito para cargarla.
- **Ciclos antiguos.** Uno creado con las reglas 1 sigue sin WOD de referencia, aunque se recalcule.

## Pausa y siguiente ciclo

- **Pausa a mano** (`Cycle.paused`). La semana sale de Inicio y el calendario no cuenta. Al seguir, se
  vuelve a la misma semana con las sesiones que quedaban. Si se sigue de jueves a domingo, esa semana
  dura también la siguiente. El regreso suave depende de los días sin entrenar, no de los de pausa.
- **Entrenar una sesión del ciclo termina la pausa.** Un plan propio hecho durante la pausa se aparta
  al seguir y vuelve al terminar el ciclo.
- **Siguiente ciclo** (`next.ts`). Se propone al crear uno nuevo, con su motivo, y nunca se aplica solo:
  menos días con menos del 60 % de las sesiones hechas, o si más de la mitad fueron duras; un día más
  si se hizo el 90 % y más de la mitad fueron fáciles; menos semanas si se dejó en la mitad o antes.
  Si ya son pocos días, propone menos minutos, nunca menos de 45. Cuenta solo las sesiones que
  llegaron a tocar, exige al menos cuatro y caduca a los 90 días.

Los porcentajes, repeticiones y pesos de partida son valores razonables elegidos al escribir el
motor. No los ha validado un entrenador.

Si cambias una regla de forma que la misma configuración dé otro ciclo, sube `RULES`.

## Añadir un movimiento

En `MOVES` (`moves.ts`), una línea:

```ts
mv('swing', '0549', 'Kettlebell swings', 'Swings con kettlebell', 'hinge', 'W', ['kettlebell'], 1.9, [12, 15, 21], ['back', 'hip'], { ...kb(12, 16, 24), sch: true })
```

En orden: clave, id del catálogo, nombre en inglés y español, patrón, tipo (`M` cardio, `G`
gimnástico, `W` con carga), material necesario (**todo** lo de la lista), segundos por repetición,
repeticiones por ronda (principiante, escalado, Rx), zonas que carga y opciones: peso objetivo,
habilidad que exige (`sk`) y si vale para un 21-15-9 (`sch`).

Añade también su descripción y, si el catálogo no los tiene en español, sus pasos en
`locales-wod/exercises-es.js`.

Después: `cd frontend && npx vitest run src/lib/wod`. Las pruebas comprueban que el ejercicio existe, que se explica en español
y que cientos de combinaciones siguen dando ciclos válidos.

## El plan de gimnasio

En Plan, "Crear plan" y luego "Gimnasio" (`/plan/gym/new`) hace un plan tradicional de 8 semanas.

- **Reparto** (`plan.ts`): 2 o 3 días, cuerpo entero; 4, torso y pierna; 5, torso, pierna, empuje,
  tirón y pierna; 6, empuje, tirón y pierna dos veces. Si el material o una molestia dejan una sesión
  casi vacía, todos los días son de cuerpo entero.
- **Ejercicios** (`pool.ts`, **aquí se añaden**): elegidos a mano. Cada uno dice su función, todo el
  material que necesita, la experiencia que pide y las zonas que carga. Necesita sus pasos y su
  descripción en español; una prueba lo comprueba.
- **Tiempo**: la sesión se llena por orden de importancia hasta los minutos elegidos. Con 30 o 45
  minutos los descansos son más cortos.
- **Semanas**: tres que suben, una suave, tres que suben y otra suave.
- **Pesos**: los lleva la progresión doble de openGym con lo que se registra. El asistente no pone kilos.

El resultado son rutinas normales y un bloque normal de openGym (`lib/programmes.js`), con
`src: 'gym'`. Al empezar, un ciclo WOD en marcha se pausa y el plan que hubiera se guarda. Solo hay un
plan activo. En `S.gym` se guardan las últimas respuestas y si ya se hizo la pregunta inicial.

La pregunta "¿Cómo quieres entrenar?" sale una vez, y solo en un perfil sin rutinas, sesiones ni ciclo.

## La app de Android

`.github/workflows/wod-apk.yml` compila la APK y la publica en Releases de tu repositorio. Se llama
"openGym WOD", se instala junto a la oficial y tiene sus propios datos.

1. En GitHub, haz un **fork** de openGym y, en la pestaña **Actions**, activa los workflows.
2. Sube estos cambios a una rama llamada `wod`. La compilación empieza sola con cada subida.
3. Para poder lanzarla también a mano, pon `wod` como rama principal (Settings, General).
4. Cuando termine, abre **Releases** en el móvil, descarga el `.apk` e instálalo.

**Firma.** Sin configurar nada, la primera APK sirve para probar, pero la siguiente no se instalará
encima. Para tener actualizaciones, ejecuta una vez `scripts/android/wod-key.sh` en un ordenador con
Linux y guarda en GitHub los dos secretos que indica. Haz copia de esa carpeta: sin ella no podrás
actualizar la app sin desinstalarla.

El reloj Wear OS oficial no se empareja con esta app, porque exige el mismo identificador.

En Garmin funciona la app oficial de openGym. Mientras corre el reloj de un bloque, el teléfono le manda
solo el ejercicio en curso (`station` en `garmin-snapshot.ts`): los Garmin de 128 KB no siguen los
avances del teléfono dentro de un bloque, y en un AMRAP ninguno sabía que había otra ronda. En modo box,
en AMRAP y For Time nadie dice qué ejercicio toca, así que el reloj no avanza hasta el final. La cuenta
atrás y las rondas no tienen pantalla en el reloj.

Para eso está en prueba una app propia, `frontend/garmin-wod/`, que convive con la oficial. Al iniciar un reloj
(WOD pegado, relojes sueltos o un bloque del ciclo) el móvil le manda una vez todos los tramos (`lib/wod/wrist.ts`,
`tellWrist` en `store/useCircuit.js`) y el reloj sigue solo; solo vuelve a hablarle en una pausa, un salto o el final.
No manda nada con «Enviar entrenos al reloj» apagado, ni de un circuito que espera un toque (no tiene tiempos).
Los nombres van abreviados (`lib/wod/short.ts`: DB, KB, BMU, T2B…), como en el reloj del móvil y la página del WOD pegado.
La app tiene que estar abierta en el Garmin. Móvil y reloj deben ser de la misma versión. Está hecha para el
Forerunner 935. Se compila como la oficial (`docs/GARMIN.md`); con el `.jar` en vez de `monkeyc`, hace falta
`-Dfile.encoding=UTF-8` o los acentos salen como interrogantes:

```bash
cd frontend/garmin-wod
"$SDK/bin/monkeyc" -f monkey.jungle -d fr935 -y developer_key.der -o bin/opengym-wod-fr935.prg -w
```

El `.prg` se copia por USB en `GARMIN/APPS/`. La clave (`developer_key.der`) no va en el repositorio.

## Licencia

El código es AGPL-3.0: si repartes la app, el código debe estar disponible. Las animaciones son de
Gym visual y solo pueden ir en una versión **no comercial**, a 180 px y con su aviso (NOTICE.md).
"CrossFit" es una marca registrada; la app no la usa.

## Dónde está cada cosa

- **Inicio**: la sesión de hoy (una vez), «WOD de mi box», «Relojes» y «Crear plan»; debajo, la semana del calendario
  y las tarjetas propias. Con un ciclo en marcha sus sesiones se ven en la página del ciclo y aquí queda el último entreno.
- **Empezar** (está en todas las pantallas): abre la sesión de hoy, con «Elegir otro entrenamiento» al final si es del
  ciclo; sin sesión, o con pulsación larga, la lista completa: hoy, box, relojes, libre, crear plan, las demás rutinas,
  actividad y recuperación.
- **Crear plan** (`components/CreatePlan.jsx`): una sola lista, la misma en Inicio, Empezar y Plan. Lo nuevo se añade ahí.
- **«Voy a un box»** (pregunta inicial y «Crear plan»): `boxDaysSheet`, la semana mixta con otro título. Pide los días de box y lleva a Inicio.
- **Plan**: el otro botón solo comparte, imprime e importa. Con un ciclo en marcha la semana es suya (`isOurs`) y se
  cambia desde su página, sin «Usar esta rotación».
- **Mis planes** (`/plan/programmes`, antes «Programas»; `components/PlanNow.jsx`): el plan en marcha, los que están en espera y los
  programas ya hechos. Solo hay un plan activo: `stepAside` pausa el ciclo y devuelve el plan que tenía guardado, `goOnCycle`
  pregunta antes de seguir con él. Un programa que sustituye a otro programa lo termina, no lo pausa (así es openGym).
- **Semana mixta** (`lib/wod/mixed.ts`, `components/wod/Mixed.jsx`; se activa en «Mis planes»): la única excepción a un plan cada vez.
  Guarda en `S.wod.mix` los días de box y el plan de pesas como lista en orden; la semana, el ciclo de rutinas y la cola quedan
  vacíos, así que ningún día se da por perdido. Lo que se elige es el `dayPlan` de ese día. `syncCycle` no pasa de semana con el
  calendario y la semana del programa sigue a las sesiones hechas (`startFor` mueve `startedOn`). Un plan nuevo que
  empiece mientras tanto pasa a ser el de pesas (`syncMixed`). Sin nada planificado, tampoco hay avisos de «hoy toca».
- **Fuera del box** (`lib/wod/away.ts`, `components/wod/Away.jsx`; en Plan, «Mis planes» y al tocar un día de la semana mixta):
  `S.wod.away` guarda el primer día fuera y el de vuelta (o ninguno). Esos días no tienen nada planificado (`awayOn` en `day-plan.ts`):
  el plan no se mueve de su sitio, solo se pausan el ciclo y el programa en marcha. La sesión del día sale de `oneSession` (motor) y es
  una rutina `wodaway-…` que se borra al volver; el entreno queda en el historial. Al volver, `S.wod.back` da el consejo de Inicio.
- **Regreso suave** (`lib/wod/back.ts`, una sola regla para el ciclo y el consejo; pendiente de que la vea un entrenador): hasta 4 días sin
  entrenar, normal; de 5 a 10, el primer día sin marcas (solo consejo); más de 10 (`backDays`), una semana al 20 % menos (`backEase`);
  más de 21, 30 % menos y 15 % la siguiente (`Cycle.easeNext`). Enfermo o lesionado: el consejo no da cifras.
- **Progreso → Más**: «WOD: mi evolución», si se ha usado la parte WOD. **Ajustes**: «Mi perfil WOD» junto a Equipo.
