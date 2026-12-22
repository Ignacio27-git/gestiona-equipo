# Hoja de ruta de diseño

Pasos de diseño `D.n` de la Fase D de `docs/ROADMAP.md`. Aquí se anota el progreso visual y sus desviaciones.

**Rama:** `feature-d-design`

> **Dependencia.** D.1 y D.2 tienen que estar terminados antes de la primera interfaz (paso 1.6). D.4 tiene que estar terminado antes de la interfaz del paso 2.3.

**Estados:** `[ ]` pendiente · `[~]` en curso · `[x]` hecho · `[-]` descartado

**Plantilla de paso.** La misma que en `docs/ROADMAP.md`: Objetivo · Cambio SDD · Entregables · Depende de · Revisar · Prompt de arranque · Notas.

## Principios

- **Primero el móvil y a pie de campo.** Se usa de pie, con una mano, a pleno sol y con prisa: botones grandes, alto contraste y acciones clave a un toque.
- **El tiempo de cada jugador se lee de un vistazo.** Los colores de «menos minutos» no dependen solo del color (también orden o texto).
- **Skills.** `impeccable` (dirección y sistema), `mobile-native` (sensación nativa y PWA), `apple-design` (gestos y movimiento), `animate` y `emil-design-eng` (pulido).
- **Comprobación visual.** Cada cambio visual se revisa con el MCP de Playwright, en tema claro y oscuro y en anchos de móvil (390 px) y escritorio (1440 px), con capturas como evidencia.

---

## [x] D.1 · Dirección visual

**Objetivo.** Personalidad, referencias, tipografía y color con `impeccable`.

**Cambio SDD.** Ninguno: dirección visual con `/impeccable`, sin código de la aplicación.

**Entregables.**
- `PRODUCT.md`: contexto de producto (entrenadores de fútbol base, a pie de campo, y familias).
- `DESIGN.md`: dirección elegida entre varias alternativas, con su justificación, tipografía y paleta, incluido el tema oscuro.
- `docs/design/reference.html`: primera pantalla de referencia (el partido en vivo con el reloj y los minutos).
- Comprobación visual de la pantalla de referencia con el MCP de Playwright.

**Depende de.** 0.1.

**Revisar.**
- Abrir `docs/design/reference.html` en el móvil, a pleno sol si es posible, y comprobar que se leen el reloj y los minutos.
- Ver la pantalla en tema claro y oscuro.
- Leer `DESIGN.md` y confirmar que la dirección elegida es la que escogí.

**Prompt de arranque.**

```text
/impeccable
Paso D.1 de docs/DESIGN-ROADMAP.md: dirección visual de Gestiona Equipo. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Es el primer paso de la Fase D: trabaja en una rama nueva de fase, feature-d-design.
Lee también el Contexto de docs/ROADMAP.md y los Principios de docs/DESIGN-ROADMAP.md.
Primero el móvil y a pie de campo (una mano, pleno sol, prisa).
Entregables: PRODUCT.md con el contexto de producto (entrenadores de fútbol base y familias,
dónde y con qué tono); varias direcciones alternativas para que elija yo, y la elegida en
DESIGN.md con su justificación, tipografía y paleta, incluido el tema oscuro; y una primera
pantalla de referencia en docs/design/reference.html (el partido en vivo con el reloj y los
minutos de cada jugador), comprobada con el MCP de Playwright en tema claro y oscuro y en
anchos de móvil y escritorio.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-09. `PRODUCT.md` escrito con las respuestas del usuario: entrenadores titulados del club, trato de tú cercano y deportivo, sin colores ni escudo del club.
- Pantalla de referencia acordada antes de diseñar: interactiva, 12 convocados (7 + 5), F7 2×30', y para cada jugador, minutos jugados (dato principal) y diferencia con el reparto justo (dato secundario). Reparto justo = tiempo transcurrido × jugadores en el campo ÷ convocados.
- Ronda de decisión con `impeccable`: el sorteo asignó «Ficha técnica», y se ofrecieron también «Pizarra táctica», «Talonario de cupones», «Panel de salidas» y el estándar de la categoría. **El usuario eligió «Pizarra táctica»** (D-29).
- `docs/design/reference.html` es un prototipo autocontenido con datos ficticios.
  - Los minutos de partida salen de reproducir un acta sembrada.
  - Reloj real con pausa y fin de periodo.
  - Un cambio se hace tocando un jugador del banquillo y luego uno del campo, y las fichas se intercambian.
  - Gol propio con selector de goleador y gol del rival.
  - Cada acción se puede deshacer y queda en el acta como corrección.
  - Selector de tema: automático, claro u oscuro, o `?theme=` en la URL.
- Fuente Archivo variable (anchura 62–125 %, licencia OFL) alojada en `docs/design/fonts/`.
- Comprobación con el MCP de Playwright a 390 px (y sin desbordamiento hasta 360 px) y a 1440 px, en claro y oscuro, con el flujo de cambio. Capturas en `docs/design/evidence/d1-*.png`.
- Revisión final independiente (`impeccable-finish-reviewer`): dos rondas de correcciones y veredicto «ship». Se corrigieron:
  - contraste de los minutos;
  - deltas calculados con las cifras que se muestran;
  - amarillo reservado para «necesita minutos»;
  - anillo discontinuo como señal de forma;
  - barras de la tabla retiradas;
  - acta coherente con los minutos;
  - fondo oscuro de pizarra;
  - aviso de deshacer que tapaba el banquillo;
  - botón de cambio activo.
- Pendiente para el paso 1.8: el umbral de «necesita minutos» (provisional: 40 % del reparto justo, mínimo 2') y si el cambio admite arrastrar o pulsación larga. *Resuelto en el paso 1.8: umbral provisional 40 % con mínimo de 2' (`OWED_RULE`) y el cambio admite dos toques o arrastre (ver más abajo).*
- Cerrado por el usuario el 2026-12-09.

---

## [x] D.2 · Sistema de diseño

**Objetivo.** Tokens, componentes base y tema claro y oscuro sobre la dirección de D.1.

**Cambio SDD.** `design-system`

**Entregables.**
- Tokens de color, tipografía y espaciado con contraste AA comprobado.
- Componentes base (p. ej., reloj, fila de jugador con minutos, botón de cambio, marcador).
- Muestrario de componentes revisado con el MCP de Playwright.

**Depende de.** D.1, 0.2.

**Revisar.**
- Abrir el muestrario de componentes en el móvil y en el ordenador.
- Cambiar entre tema claro y oscuro y comprobar que todo se lee bien.
- Pulsar el botón de cambio con el pulgar y comprobar que el área táctil es cómoda.

**Prompt de arranque.**

```text
/gentle-sdd-new design-system
Paso D.2 de docs/DESIGN-ROADMAP.md: sistema de diseño sobre la dirección de D.1 (lee sus
Notas, DESIGN.md y las decisiones que dejó). Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Trabaja en la rama de la Fase D: feature-d-design. Usa la skill impeccable.
Entregables: tokens de color, tipografía y espaciado con contraste AA comprobado; componentes
base (reloj, fila de jugador con minutos, botón de cambio, marcador); tema claro y oscuro; y un
muestrario de componentes revisado con el MCP de Playwright en tema claro y oscuro y en anchos
de móvil y escritorio.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-09. Rama `feature-d-design`, cambio SDD `design-system` (solo en Engram). Decisiones previas confirmadas por el usuario (tema, muestrario, ubicación de componentes, fuente, tokens, contraste) y cuatro decisiones posteriores al diseño más el rótulo fijo «Cambio»; detalle en D-30.
- Construido:
  - `src/app/globals.css` con tokens de tema claro y oscuro (`--line-strong`, `--felt-2`, `--shadow`, `--lift`), `@theme inline`, utilidades `type-*`, base móvil y estilos de `.pitch`, `.action` y `.magnet`;
  - Archivo en `public/fonts/` con precarga; `viewport` con `viewportFit: cover`, `colorScheme` y dos `theme-color`;
  - componentes en `src/app/_components/`: Icon, ActionButton, SubstituteButton, MatchClock, Scoreboard, DeltaBadge, Magnet y PlayerRow;
  - `src/app/_design/` (contraste) y la ruta `/muestrario`.
- Pruebas (Strict TDD): 505 tests de Vitest en 50 archivos (60 de ellos del contraste, que vigilan cada par en los dos temas) y 17 de Playwright (la home más 16 del muestrario a 390 y 1440 px: sin desbordamiento, objetivos de 44/64 px, foco visible, resolución de tema, `noindex`, `theme-color` y fuentes propias).
- Revisión con el MCP de Playwright sobre la compilación de producción, en claro y oscuro a 390 y 1440 px. Capturas en `docs/design/evidence/d2-mobile-light.png`, `d2-mobile-dark.png`, `d2-desktop-light.png` y `d2-desktop-dark.png`. Sin desbordamiento a 390 px, cifras estrechas de Archivo correctas, imanes, foco blanco en el campo, marca «PT», contorno discontinuo, insignias, banquillo de cinco y tabla (nombre largo recortado) correctos en ambos temas. Único error de consola: falta `/favicon.ico` (ya existía, fuera de alcance).
- `DESIGN.md` y `.impeccable/design.json` actualizados (estado, tabla de contraste, `--line-strong`, foco blanco, «PT», «Cambio»). El JSON se actualizó a mano (sin pasar por el flujo de la skill) para que coincida con `DESIGN.md`.
- Observación para el paso 1.6 (no se corrige en D.2): a 1440 px el marcador se estira por toda la fila y los nombres quedan lejos del resultado, y el muestrario usa solo la mitad izquierda.
- Cerrado el 2026-12-09. Verificación (`sdd/design-system/verify-report`): «pasa con advertencias», 0 críticos y 0 bloqueos; 8/8 requisitos y 23/23 escenarios; 36/36 tareas. Gates finales: lint y typecheck limpios, 505 tests de Vitest y 17 de Playwright en verde. Las cinco advertencias son las desviaciones aceptadas de este registro. Cambio SDD archivado en Engram (`sdd/design-system/archive-report`).
- Sugerencia opcional, no bloqueante: en `DESIGN.md`, aclarar que el enlace «Cancelar» del banner es distinto del botón fijo «Cambio».

---

## [x] D.3 · Paleta deportiva

**Objetivo.** Sustituir la paleta de D.1 y D.2 por una con aire deportivo, que pegue con la app, sin cambiar la dirección «Pizarra táctica» (D-29), la tipografía ni la maquetación.

**Cambio SDD.** `sporty-palette`

**Entregables.**
- Varias paletas alternativas, con `impeccable`, para que elija el usuario, cada una con tema claro y oscuro.
- La elegida en `DESIGN.md` (y `.impeccable/design.json`) con su justificación, y en los tokens de `src/app/globals.css`.
- Contraste AA comprobado en los dos temas: las pruebas de contraste de `src/app/_design/` actualizadas y en verde.
- El significado de los colores se mantiene: «necesita minutos» con su color reservado y su señal que no depende del color; foco visible; `theme-color` de los dos temas.
- Comprobación con el MCP de Playwright en tema claro y oscuro, a 390 y 1440 px, del muestrario y de las pantallas reales (equipos, plantilla, partido en vivo, informe), con capturas en `docs/design/evidence/d3-*.png`.

**Depende de.** D.2, 1.10. Se hace antes de cerrar la Fase 1 y entra en el PR `-closeout` de la Fase 1 (rama `feature-1-core-closeout`).

**Revisar.**
- Abrir la app en el móvil, a pleno sol si es posible, y comprobar que se lee el partido en vivo (reloj, minutos, «necesita minutos»).
- Cambiar entre tema claro y oscuro en el muestrario y en las pantallas reales.
- Comparar las capturas `d3-*` con las de `d2-*` y confirmar que la paleta elegida es la que escogí.
- Ejecutar `pnpm test` y ver en verde las pruebas de contraste.

**Prompt de arranque.**

```text
/gentle-sdd-new sporty-palette
Paso D.3 de docs/DESIGN-ROADMAP.md: paleta deportiva. Lee antes los documentos de «Antes de empezar» de CLAUDE.md,
y también PRODUCT.md, DESIGN.md, las Notas de D.1 y D.2 y D-29 y D-30 de docs/DECISIONS.md.
Trabaja en la rama feature-1-core-closeout: entra en el PR -closeout de la Fase 1, que sigue abierto.
Usa la skill impeccable. Motivo: el diseño gusta, pero los colores no pegan con la app y no parecen deportivos.
Alcance: solo la paleta (tema claro y oscuro). Se mantienen la dirección «Pizarra táctica», la tipografía, la
maquetación, el color reservado para «necesita minutos» con su señal que no depende del color y el contraste AA.
Antes de nada, propónme varias paletas alternativas (con muestras en las pantallas reales) para que elija yo.
Entregables: la paleta elegida en DESIGN.md, .impeccable/design.json y los tokens de src/app/globals.css; las
pruebas de contraste actualizadas y en verde; y comprobación con el MCP de Playwright en claro y oscuro a 390 y
1440 px del muestrario y de las pantallas reales, con capturas en docs/design/evidence/d3-*.png.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-15. Rama `feature-1-core-closeout` (PR `-closeout` de la Fase 1), cambio SDD `sporty-palette` (solo en Engram). El usuario eligió el candidato A «Estadio» el 2026-12-15 tras comparar varias paletas; el detalle está en D-42.
- Construido:
  - Valores nuevos de los 21 tokens de color en `src/app/globals.css` (claro, `prefers-color-scheme: dark` y `[data-theme="dark"]`, estos dos idénticos) y en el frontmatter de `DESIGN.md`; el tema oscuro es azul marino nocturno. Los nombres, la forma de los tokens de sombra (solo cambia su color) y las utilidades no cambian. `themeColor` de `layout.tsx` igual a `--board` de cada tema.
  - Amarillo `marker` exclusivo de «necesita minutos»: 15 avisos pasan de `border-marker` a `border-line-strong` con texto de tinta, y «Dorsal repetido» (`SquadRow`) pasa a contorno interior de 1,5 px de tinta sin relleno.
  - Dos pruebas de guarda nuevas: `src/app/marker-exclusivity.test.ts` (el amarillo solo en `globals.css`, `DeltaBadge` y `PlayerRow`) y una comprobación en `globals.contrast.test.ts` de que los colores de `DESIGN.md` coinciden con `globals.css`. Constantes de `tests/e2e/muestrario.spec.ts` actualizadas.
  - Contraste: los 24 pares cumplen su umbral en los dos temas sin tocar ningún umbral (margen mínimo +0,23 en claro y +0,67 en oscuro). El aro rojo del banquillo en oscuro sube a 3,50:1 y el azul a 2,70:1 (sigue fuera de la lista).
  - Documentos: `DESIGN.md` (tabla de contraste medida de nuevo con `contrastRatio`, justificación «Por qué esta paleta», sección de avisos), `.impeccable/design.json` (`colorMeta` regenerado en OKLCH, sombras y regla del amarillo) y `docs/DECISIONS.md` (D-42 y enmiendas en D-29 y D-30).
- Pruebas (Strict TDD): 2607 tests de Vitest en 229 archivos y 92 de Playwright en verde (con el Supabase local); lint, typecheck y build limpios. El ciclo rojo-verde de cada cambio está en el informe de aplicación del cambio SDD.
- Revisión con el MCP de Playwright sobre el servidor de desarrollo, en claro y oscuro a 390 y 1440 px: 20 capturas `docs/design/evidence/d3-{muestrario|equipos|plantilla|directo|informe}-{390|1440}-{light|dark}.png` (el muestrario con `?theme=` y las pantallas reales con `emulateMedia`, sobre datos de prueba del Supabase local que se borraron al terminar; capturas de página completa con el indicador de desarrollo de Next y la barra de desplazamiento ocultos, que en la primera pasada tapaban contenido y recortaban el margen derecho a 390 px). En las 20, fondo `--board` correcto en cada tema y sin desplazamiento horizontal; avisos con borde neutro, «Dorsal repetido» con contorno de tinta y el amarillo solo en los jugadores que deben minutos (anillo, contorno discontinuo y diferencia). Sin defectos.
- Fuera de alcance, sin cambios: el informe PDF, el manifiesto de la PWA y los iconos; el velo de la hoja inferior (`rgba(5,10,6,.55)` en `DESIGN.md`, no es un token) sigue igual.

---

## [x] D.4 · Campo por formación

**Objetivo.** Diseñar el campo del partido según la formación: imanes colocados en los huecos de la formación, selector de formación y gesto para intercambiar la posición de dos jugadores del campo, sobre el sistema de D.2 y la paleta de D.3 (D-43).

**Cambio SDD.** `formation-pitch`

**Entregables.**
- Imanes colocados en los huecos de la formación sobre el campo (roles y coordenadas del catálogo del paso 2.1), en la alineación y en el partido en vivo.
- Selector de formación con las formaciones del formato del partido.
- Gesto para intercambiar la posición de dos jugadores del campo, distinto del gesto de cambio con el banquillo (paso 1.8: dos toques o arrastre del banquillo sobre el campo).
- Accesible con teclado y con toques: foco visible, nombres accesibles, objetivos de 44 px o más y estado con texto, no solo con el color.
- Tema claro y oscuro, a 390 y 1440 px.
- Comprobación con el MCP de Playwright, con capturas en `docs/design/evidence/d4-*.png`.

**Depende de.** 2.1, D.3. Se hace en la rama de la Fase 2 (`feature-2-tactics`), antes de la interfaz del paso 2.3, como D.1 y D.2 antes del paso 1.6.

**Revisar.**
- Abrir la alineación en el móvil y ver los imanes en los huecos de cada formación de F7, F8 y F11.
- Intercambiar dos jugadores del campo con el teclado y después con toques, y comprobar que no se confunde con un cambio con el banquillo.
- Revisar las capturas `d4-*` en claro y oscuro, a 390 y 1440 px.

**Prompt de arranque.**

```text
/gentle-sdd-new formation-pitch
Paso D.4 de docs/DESIGN-ROADMAP.md: campo por formación. Lee antes los documentos de «Antes de empezar» de CLAUDE.md,
y también PRODUCT.md, DESIGN.md, la interfaz del paso 1.8 de este documento y D-29, D-30, D-42 y D-43 de docs/DECISIONS.md.
Trabaja en la rama de la Fase 2: feature-2-tactics. Va después del paso 2.1 (catálogo de formaciones) y antes de la
interfaz del paso 2.3.
Usa las skills impeccable, mobile-native y apple-design.
Objetivo: campo del partido según la formación, con los imanes en los huecos de la formación, selector de formación
y un gesto para intercambiar la posición de dos jugadores del campo.
Entregables: imanes en los huecos (roles y coordenadas del catálogo de 2.1) en la alineación y en el partido en vivo;
selector con las formaciones del formato del partido; gesto de intercambio distinto del cambio con el banquillo del
paso 1.8; accesible con teclado y con toques; tema claro y oscuro; y comprobación con el MCP de Playwright a 390 y
1440 px, con capturas en docs/design/evidence/d4-*.png.
Antes de implementar, proponme el gesto de intercambio y cómo se distingue del cambio con el banquillo, para que elija yo.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-15. Rama `feature-2-tactics`, cambio SDD `formation-pitch` (solo en Engram). Decisiones del usuario en D-44: gesto de intercambio sin modos (dos toques o arrastre entre imanes del campo) con barra propia «Confirmar el intercambio», sin barra con una sola selección, y el cambio con el banquillo sigue siendo la barra «Sale B · Entra …».
- Alcance: componentes y muestrario. Las piezas viven en `src/app/_components/formation/` (`FormationPitch`, `FormationSelect`, `SwapBar`, `pitch-layout`, `pitch-selection`) y se enseñan en una sección nueva de `/muestrario` (`FormationDemo`, con F7, F8 y F11, banquillo de 3 y recolocación de demostración al cambiar de formación). **No se cablearon en la alineación ni en la consola en vivo:** eso es de los pasos 2.3 y 2.4 (ver sus Notas en `docs/ROADMAP.md`).
- Construido:
  - Imanes en los huecos por las coordenadas del catálogo, con deslizamiento de 220 ms y pulso de candidato (apagados con movimiento reducido); rol (POR, DEF, MED, DEL) solo en los huecos libres.
  - Imán compacto de 44 px solo en un campo estrecho (consulta de contenedor de 479 px o menos) con formación densa; filas de 5 o 6 jugadores en dos subfilas alineadas en un campo estrecho, con las franjas repartidas por todo el alto.
  - Selector de formación nativo, `SwapBar` con el icono nuevo `exchange`, atributos `compact` y `candidate` en `Magnet`, y el hook de arrastre compartido movido a `src/app/_components/magnet/` con la regla opcional `accepts`.
  - Sin cambios de paleta ni de tokens: el amarillo `marker` sigue exclusivo (D-42).
- Pruebas (Strict TDD): 2971 tests de Vitest en 240 archivos y 139 de Playwright en verde (con `formation-pitch.spec.ts` nuevo); lint, typecheck y build limpios. El ciclo rojo-verde está en el informe de aplicación del cambio SDD.
- Revisión con el MCP de Playwright (tarea 7.1 del cambio) en `/muestrario` a 390 y 1440 px, en claro y oscuro: funcionó y encontró defectos que se corrigieron antes de cerrar el paso (insignia de diferencia, anillo y etiquetas del intercambio tapando el dorsal o el nombre en imanes compactos; F11 a 1440 px con imanes compactos innecesarios, que pasó a depender del ancho del campo; huecos de 5 o 6 jugadores sin sitio en un móvil, que pasaron a dos subfilas).
- Capturas en `docs/design/evidence/` (`d4-<pantalla>-<ancho en px>-<tema>.png`): `d4-f7-*`, `d4-f8-*` y `d4-f11-*` (390 y 1440 px, claro y oscuro), `d4-select-390-{light,dark}`, `d4-swap-390-{light,dark}` y `d4-split-390-{light,dark}` (3-6-1 con subfilas, a 390 px). Las genera el e2e con `E2E_EVIDENCE=1`.
- Fuera de alcance, sin cambios: la alineación, la consola en vivo y los eventos (pasos 2.3 y 2.4), y el catálogo (identificadores iguales).
- **Entrega a la interfaz del paso 2.3 (2026-12-16).** Los componentes de D.4 ya están cableados en la alineación (`LineupEditor`) y, en solo lectura, en la consola antes del inicio:
  - Hueco libre como destino: los huecos vacíos son botones (`data-free-slot`, 56 px; 44 px en formaciones densas) solo si el llamador pasa `onPressSlot`; sin él siguen siendo inertes, como en el muestrario.
  - Disposición del editor, de arriba abajo: selector de formación, campo, barra «Colocar a …» (solo con un jugador del campo o del banquillo seleccionado: «Al banquillo» solo para el del campo, «No viene» y «Cancelar» en su propia fila), lista «Banquillo» y lista «No viene» (cada jugador con su botón «Convocar» de 44 px), recuento de titulares y «Guardar alineación». Las dos listas son zonas de soltar (`data-drop-zone`) de 112 px de alto como mínimo.
  - `Magnet` gana el lugar «no viene» (solo lo usa el editor), `note` (palabra extra en la etiqueta hablada, «invitado») y `bare` (sin minutos ni diferencia antes del inicio, tampoco en la etiqueta hablada); `FormationPitch` pasa `bare` y `onPressSlot`.
  - Capturas de la comprobación visual del paso 2.3, en claro y oscuro a 390 y 1440 px: `docs/design/evidence/lineup-new-*`, `lineup-full-selected-*` y `console-pitch-*`.
  - Pendiente para el 2.4 (resuelto en la entrega siguiente): el campo de solo lectura de la consola lleva los minutos del imán (0' antes del inicio) y se sustituirá por el campo interactivo con el gesto de D-44.
- **Entrega a la interfaz del paso 2.4 (2026-12-17).** El campo de la consola en vivo es interactivo desde el inicio, con el gesto de D-44 (cambio `live-tactics`; ver la Nota del paso 2.4 en `docs/DECISIONS.md`):
  - Intercambio por dos toques o arrastre entre imanes del campo, con `SwapBar`; el cambio con el banquillo conserva la barra «Sale B · Entra …». El segundo toque en el campo ya no vuelve a elegir quién sale (hábito del 1.8).
  - Cambio de formación con `FormationSelect` (solo las del formato), vista previa en el campo y la barra nueva `FormationChangeBar` para confirmar o cancelar. El movimiento a un hueco libre es inmediato, sin barra.
  - Antes del inicio, el campo es de solo lectura, con «0'» en los imanes y sin selector de formación; la lista de correcciones muestra los eventos tácticos con botones de anular y recuperar.
  - Foco en el encabezado «En el campo» tras confirmar y anuncios para lectores de pantalla («Intercambio hecho: Mario ↔ Diego.», «Formación cambiada a 2-3-1.», «Elena pasa a delantero.»).
  - Los huecos libres (`data-free-slot`) se dibujan siempre que haya alguno libre, no solo con un jugador levantado, porque un arrastre los necesita como destino.
  - **Revisión con el MCP de Playwright (orquestador, 2026-12-17)**, a 390 y 1440 px, en claro y oscuro, sobre `pnpm dev` contra la pila local de Supabase: sin desbordamiento horizontal, márgenes de 16 px, tema oscuro correcto, consola limpia salvo el 404 de `/favicon.ico`. Un defecto, corregido en `26539d6`: la indicación para lectores de pantalla no mencionaba el movimiento a un hueco libre. Capturas: `docs/design/evidence/mcp-tactics-*` (consola, intercambio, formación, hueco libre y campo antes del inicio).

---

## Interfaz del paso 1.6 · Equipo y plantilla

Primera interfaz de gestión, construida con el sistema de D.2 (cambio SDD `team-management`, un PR con `size:exception`). Decisiones: D-36 (y D-24 cerrada). Aquí solo se anota lo visual.

**Componentes nuevos** (`src/app/_components/<nombre>/`, cada uno con su test):
- `NumberField`: número entero con etiqueta visible, 56 px de alto, texto de 16 px (sin zoom en iOS) y teclado numérico. Es un campo de texto a propósito (`inputMode="numeric"`, `pattern="[0-9]*"`): sin flechas y sin interpretación local del navegador; el servidor valida el entero.
- `SwitchField`: interruptor (`role="switch"`) con etiqueta y ayuda.
- `LimitField`: selector del límite de cambios con tres opciones («Sin límite», «Limitado» y «Sin decidir») y el campo del máximo, que se muestra con `:has()` solo cuando se elige «limitado» y no hace falta JavaScript.
- `ChoiceField` (antes `PresetField` de `src/app/admin/_components/`): grupo de radios de 56 px, el elegido con borde grueso. Lo usan el formato del equipo y la posición del jugador.
- `FormMessage` (antes dentro de las pantallas de administración): mensaje de error (`role="alert"`) o de aviso (`role="status"`), con barra lateral y texto; nunca solo color.
- `ActionButton` gana `ariaLabel` (nombre accesible cuando la etiqueta visible se repite en una lista, p. ej. «Recuperar a Paula») y `hug` (12 px de relleno lateral cuando el botón mide lo que su etiqueta).

**Componentes de pantalla** (`src/app/equipos/[teamId]/…`):
- `SquadRow`: dorsal grande de la equipación elegida («Sin dorsal» con texto si falta), nombre (se parte en varias líneas, no desborda), posición en PT, DEF, MED o DEL con la palabra completa solo para lectores de pantalla, marca «Dorsal repetido» en amarillo con texto (no solo color) y enlace «Editar a …» de 56 px.
- `SortControl`: grupos con leyenda visible («Ordenar por» y «Dorsales de la equipación»); cuatro botones de orden en dos columnas (Manual, Portero primero, Delantero primero y Dorsal) con `aria-pressed`, más un grupo de equipaciones cuando hay más de una; son formularios, funcionan sin JavaScript y recuerdan la elección en el dispositivo.
- Botones «Subir» y «Bajar» en cada fila del orden manual (formulario con dos botones de 56 px, nombre accesible «Subir a Lucía»); en los demás órdenes se sustituyen por una frase que explica cómo reordenar. Sin arrastrar y soltar.
- `PlayerForm`: nombre, posición (`ChoiceField` con «Sin posición» primero), un `NumberField` por equipación activa y, al editar, «Archivar jugador» como formulario aparte (archivar es reversible y no pide confirmación).
- `KitList`, `FormatForm`, `NoKitsPrompt` y las secciones «Archivados» con «Recuperar» de equipaciones y jugadores.
- Columna centrada de 560 px como máximo (`layout.tsx` de `[teamId]`): resuelve la observación de D.2 sobre el escritorio, que aquí no se estira por toda la fila.

**Comprobaciones automáticas.** `tests/e2e/team-management.spec.ts` recorre en claro y oscuro, a 390 y 1440 px, la plantilla, el alta, la edición y el equipo (con un nombre de jugador largo): sin desbordamiento horizontal y ningún botón, enlace de botón ni campo de texto por debajo de 56 px de alto. El muestrario incorpora «Campos de formulario».

**Resultados del MCP de Playwright (390 y 1440 px, claro y oscuro):** se revisaron el equipo, la plantilla, el alta y la edición de jugador, el formato, la creación de equipo y el aviso sin equipaciones, más `/admin/equipos/[teamId]` y `/muestrario`. Sin desplazamiento horizontal, márgenes laterales de 16 px, objetivos de 56 px o más, columna centrada de 560 px a 1440 px, tema oscuro correcto, anillo de foco visible, tildes y eñes bien escritas y consola limpia salvo un 404 de `/favicon.ico` en la primera pasada. Se encontraron y corrigieron cuatro defectos menores: (1) el texto de los botones ajustados a su etiqueta («Recuperar», «Archivar jugador», «Quitar», «Añadir») casi tocaba el borde: `ActionButton` gana `hug`, con 12 px de relleno lateral; (2) las filas con «Sin dorsal» desplazaban el nombre: la columna del dorsal tiene ahora un ancho fijo de 64 px; (3) los grupos de orden y de equipación no tenían etiqueta visible: ahora son `fieldset` con las leyendas «Ordenar por» y «Dorsales de la equipación»; (4) la ayuda de `SwitchField` tenía 4 px más de sangría que las demás ayudas. Capturas en `docs/design/evidence/` con el patrón `team-<pantalla>-<mobile|desktop>-<light|dark>.png` (más variantes de estado, p. ej. `-focus` o `-archive-confirm`); las de equipo, plantilla, edición y formato se repitieron tras las correcciones.

## Interfaz del paso 1.7 · Calendario y partido

Calendario del equipo y formulario del partido, construidos con el sistema de D.2 y los campos del paso 1.6 (cambio SDD `match-calendar`, un PR con `size:exception`). Decisión: D-37. Aquí solo se anota lo visual.

**Componentes.** Sin componentes base nuevos: se usan `TextField`, `NumberField`, `ChoiceField`, `FormMessage`, `ActionButton` y `LinkButton`. `TextField` admite ahora `type="date"` y `type="time"` (controles nativos del navegador, 56 px de alto).

**Componentes de pantalla** (`src/app/equipos/[teamId]/partidos/_components/`):
- `CalendarSection`: sección con título y lista; «Próximos» y «Jugados» se muestran siempre, con estado vacío («No hay partidos próximos. Añade el primero.» y «Todavía no hay partidos jugados.»), y «Archivados» solo si hay alguno.
- `MatchRow`: tarjeta con el rival (se parte en varias líneas, no desborda), fecha y hora en español y hora de Madrid («Hora por confirmar» si no hay hora), «Local» o «Visitante» con texto, y jornada, competición y equipación cuando existen. Enlace «Editar» de 56 px con nombre accesible por rival; en «Archivados», «Ver» y «Recuperar» en dos columnas.
- `MatchForm`: rival, condición («Local» o «Visitante» con `ChoiceField`), fecha, hora opcional con su ayuda, equipación (`ChoiceField` con «Sin equipación»; preseleccionada si el equipo tiene exactamente una activa, y al editar incluye la equipación archivada del propio partido), jornada, competición y el grupo «Formato de este partido» (periodos y minutos por periodo; los jugadores en el campo ya no se piden: salen del equipo, paso 2.2) con la nota de que solo afecta a este partido. Al editar, «Archivar partido» va como formulario aparte.
- `ArchivedMatch`: página de solo lectura de un partido archivado (lista de datos) con el botón «Recuperar partido».
- La página del equipo enlaza a «Partidos» junto a «Plantilla» (dos `LinkButton` principales).

**Comprobaciones automáticas.** `tests/e2e/match-calendar.spec.ts` comprueba a 390 y 1440 px que no hay desbordamiento horizontal y que ningún botón, enlace de botón ni campo mide menos de 56 px de alto.

**Resultados del MCP de Playwright (2026-12-11, 375×812 y 1280×800):** se revisaron el calendario vacío (estados vacíos de «Próximos» y «Jugados»), el alta de un partido (con la única equipación activa preseleccionada), el calendario con partidos en «Próximos», «Jugados» y «Archivados», la edición con un cambio de duración (el formato del equipo se mantiene en 30 minutos), archivar, «Ver» en solo lectura y «Recuperar», y el error de hora inexistente por el cambio de hora. Se encontró y corrigió un defecto: el botón «Recuperar partido» de la página de un partido archivado no tenía margen lateral ni se estiraba; el formulario pasa a columna flexible y el botón ocupa todo el ancho (`2aea512`). Observación sin corregir, igual que `PlayerForm` en el paso 1.6: tras un guardado rechazado, el formulario vuelve vacío y solo muestra el error (ver el registro de desviaciones).

## Interfaz del paso 1.8 · Alineación y partido en vivo

Pantallas de alineación y de consola en vivo, construidas con los componentes de D.2 (cambio SDD `live-match`, un PR con `size:exception`). Decisiones: D-38 y, para el umbral, D-33. Aquí solo se anota lo visual.

**Componentes nuevos** (`src/app/equipos/[teamId]/partidos/[matchId]/`):
- `alineacion/LineupEditor`: un grupo por persona (`fieldset` con la leyenda «nombre, dorsal, invitado») con tres opciones de 44 px o más, «Titular», «Banquillo» y «No viene», como botones de radio; el contador «Titulares: N de M · Convocados: K» y un aviso, no un bloqueo, si el número de titulares no coincide con el formato. Guarda la alineación y abre el directo.
- `alineacion/GuestForm`: nombre y dorsal opcional del invitado, con la nota de que tras empezar no se cambian ni invitados ni convocatoria.
- `directo/LiveConsole`: marcador, reloj, estado, control de periodo, barra de cambio, campo, banquillo, tabla de minutos con leyenda y avisos.
- `directo/_components/PeriodControls` («Empezar partido», «Terminar periodo» con confirmación «No, seguir» y «Sí, terminar», y «Deshacer» hasta que empiece el siguiente periodo), `SubstitutionBar` (confirmación «Cambio» con los avisos previstos) y `LiveStatus` (pantalla encendida, aviso de que se puede apagar y banner de fallo con «Reintentar» o «Descartar»).
- `Magnet` y `PlayerRow` admiten dorsal nulo (se muestra un guion y «sin dorsal») y la marca de «necesita minutos».

**Gestos del cambio.** Dos toques en cualquier orden (jugador del campo y del banquillo), o arrastrar un jugador del banquillo sobre uno del campo (`touch-action: none` en las fichas); ambos llevan a la misma barra de confirmación, que recibe el foco en «Cambio». Los avisos de D-10 se ven antes de confirmar y nunca bloquean. Cancelar vuelve al estado anterior.

**«Necesita minutos».** Contorno discontinuo (3 px) más la diferencia con signo con relleno de marcador; el texto «necesita minutos» queda solo para lectores de pantalla (como en el prototipo, confirmado por el usuario), y la tabla de minutos lleva una leyenda visible que explica el contorno. Nunca se indica solo con el color.

**Comprobaciones automáticas.** `tests/e2e/live-match.spec.ts` recorre la jornada completa (alineación con invitado, inicio, pausa y reanudación, cambio con dos toques, cambio con aviso de reentrada que no bloquea, arrastre y cancelación, fin de periodo con confirmación, deshacer, recarga con el reloj de los instantes guardados, segundo periodo sin deshacer y fin del partido) y, sobre un partido sembrado a los 12:30, comprueba a 360, 390 y 1440 px en claro y oscuro que no hay desbordamiento horizontal, que cada botón mide al menos 44 × 44 px y que los tres jugadores del banquillo salen con contorno discontinuo y diferencia con texto.

**Resultados de la revisión visual (2026-12-11).** El MCP de Playwright no conectó en esta sesión (tiempo de espera agotado, tres intentos), así que la revisión se hizo con capturas de la propia prueba E2E (`E2E_EVIDENCE=1 pnpm test:e2e live-match`) abiertas una a una: sin desplazamiento horizontal a 360, 390 y 1440 px; reloj, marcador y botón de pausa legibles; contraste correcto en claro y oscuro (contorno discontinuo del banquillo blanco sobre fondo oscuro y negro sobre claro, texto de las diferencias sobre el amarillo del marcador); en 1440 px la columna se centra. No se encontraron defectos. Capturas en `docs/design/evidence/` con el patrón `live-<pantalla>-<ancho>-<light|dark>.png`: `live-console-{360,390,1440}-{light,dark}`, `live-lineup-360-{light,dark}`, `live-substitution-warning-390-light`, `live-substitution-360-dark`, `live-end-period-confirm-390-light`, `live-period-ended-undo-390-light` y `live-match-ended-390-light`.

**Comprobación interactiva antes del cierre (2026-12-11).** El MCP de Playwright siguió sin conectar (el arranque con `@playwright/mcp@latest` supera el tiempo de espera de 30 s cuando el paquete no está en la caché, y la sesión remota no permite reconectarlo), así que la comprobación se hizo con Playwright directo y una prueba exploratoria temporal, no versionada, sobre la pila local, con el dispositivo Pixel 7 a 360 y 390 px en claro y oscuro: recorrido completo con el tabulador (orden pausa, terminar periodo, fichas del campo, fichas del banquillo y enlace de vuelta; anillo de foco visible en todos), cambio por dos toques táctiles con el foco en «Cambio» y confirmación con Intro, arrastre que solo selecciona la pareja, desplazamiento vertical sobre las fichas, el foco en «No, seguir» al pedir terminar el periodo, y la pantalla de alineación con teclado a 360 px en oscuro. La consola del navegador mostró un error de hidratación de React (#418) en cada carga de `directo`: `useWakeLock` leía `navigator.wakeLock` durante el render, de modo que el servidor pintaba «unsupported» y el navegador «released». Se corrigió con `useSyncExternalStore` (`b4a807c`, con su prueba de hidratación) y la nueva pasada salió sin errores de consola.

## Interfaz del paso 1.9 · Goles y correcciones

Botones de gol, selector de goleador y sección de correcciones en la consola en vivo, con los componentes de D.2 (cambio SDD `match-corrections`, un PR con `size:exception`). Decisión: D-39. Aquí solo se anota lo visual.

**Componentes nuevos** (`src/app/equipos/[teamId]/partidos/[matchId]/directo/`, todos presentacionales; `LiveConsole` sigue siendo el único contenedor):
- `GoalButtons`: «Gol nuestro» (principal) y «Gol del rival» (contorno), de 64 px de alto. El primero abre el selector; el segundo graba con un toque. Siguen activos tras el final del partido.
- `ScorerPicker`: grupo en línea (`role="group"`) que recibe el foco en la primera opción y se cierra al elegir o cancelar. Grupos «En el campo», «Banquillo» y «Invitados» (en ese orden, sin crear invitados) y, aparte, «En propia puerta del rival». Opciones de 64 px; un toque graba.
- Sección «Correcciones» (`h2` con `tabIndex={-1}`, que recibe el foco al cerrar un formulario): dos `ActionButton` de alternancia con `aria-pressed`, «Añadir cambio olvidado» y «Añadir gol olvidado», en una sola columna a 360 px. El formulario se abre debajo de los botones, sin mover lo de arriba, y el foco pasa a su primer campo.
- `LateSubstitutionForm` y `LateGoalForm`: solo los convocados, periodo de 1 al número de periodos del formato y minuto de 1 en adelante (`WhenFields`, con campos de 16 px para que el móvil no haga zoom). La barra de confirmación (`SubstitutionBar` con una línea «Periodo 1, minuto 11») muestra los avisos previstos con `previewEvent`; los avisos nunca desactivan «Confirmar».
- `CorrectionList`: cambios y goles de la consola, en el orden del partido, con «Anular» (tono imán) en los efectivos y «Recuperar» (contorno) en los anulados, que siguen visibles. Cada botón nombra la acción y el evento (`aria-label`).
- Textos de aviso nuevos en `warning-messages`: `late-substitution-clamped` y `late-substitution-period`; el de `manual-minute-period` se revisó para el significado de periodo inerte.

**Reglas visuales aplicadas.** Sin tarjetas anidadas ni barras de color de un solo lado nuevas (se reutilizan las marcas existentes); el estado de cada botón se ve con texto y `aria-pressed`, no solo con el color; objetivos táctiles de 44 px o más; sin saltos de diseño porque los formularios se abren en el flujo, debajo de los botones, que no desaparecen.

**Comprobaciones automáticas.** `tests/e2e/match-corrections.spec.ts` (15 pruebas, Playwright directo) cubre goles en vivo, propia puerta del rival, goleador del banquillo con aviso, cambio olvidado con vista previa, cancelación y confirmación, anular y recuperar, recarga tras esperar a que los eventos estén guardados, controles tras el final y, a 360 y 390 px, ausencia de desbordamiento horizontal, objetivos de 44 × 44 px o más y el texto de «Anular» y «Recuperar» dentro de su botón.

**Resultados de la revisión visual (2026-12-11).** El MCP de Playwright siguió sin conectar, así que la revisión se hizo con Playwright directo y las capturas de la prueba E2E abiertas una a una (360 y 390 px, claro, y 360 px en oscuro para la lista). Encontró un defecto real: a 360 px, cuando la descripción de un cambio o gol ocupaba dos líneas, la etiqueta de «Anular» o «Recuperar» se recortaba porque el botón se comprimía dentro de la fila. Se corrigió con un contenedor `shrink-0` en `CorrectionList`; la comprobación de diseño del e2e (la etiqueta sigue dentro de su botón) estaba en rojo antes y en verde después. Capturas en `docs/design/evidence/` con el patrón `corrections-<pantalla>-<ancho>-<light|dark>.png`: `corrections-picker-{360,390}-light`, `corrections-late-substitution-{360,390}-light`, `corrections-late-goal-{360,390}-light` y `corrections-list-{360-light,360-dark,390-light}`.

## Interfaz del paso 1.10 · Informe de minutos

Botones del informe en la consola y en la página del partido, y el PDF (cambio SDD `minutes-report`, un PR con `size:exception`). Decisión: D-40. Aquí solo se anota lo visual. Por decisión del usuario (2026-12-14) el informe no lista goles: lleva el resultado y los minutos.

**Componente nuevo** (`src/app/equipos/[teamId]/partidos/[matchId]/_components/ReportButton.tsx`, de cliente): reutiliza `ActionButton` (64 px de alto, mismos tonos) sin iconos nuevos.
- Generando: texto «Preparando informe…» (`role="status"`) y «Descargar PDF» desactivado; «Compartir informe» no aparece todavía porque hace falta el archivo para saber si se puede compartir.
- Listo: «Compartir informe» (principal) solo si el navegador puede compartir archivos y «Descargar PDF» (contorno) siempre. Cerrar la hoja de compartir no muestra nada.
- Error: «No se pudo generar el informe» (`role="alert"`, con la marca de los demás avisos) y ningún botón.

**Colocación.** En la consola, justo debajo de la tabla «Minutos» y solo cuando el partido terminó; se vuelve a generar tras cada corrección. En la página del partido no hay marcador, así que va en su propia sección «Informe de minutos» bajo la cabecera, con el resultado en una línea, y solo en los partidos terminados, archivados o no.

**PDF.** A4 vertical, en español y con las fuentes estándar del PDF. Título «Informe de minutos» (20 pt, negrita), línea de resultado `<propio> a – b <rival>` (14 pt), línea de fecha y hora de Madrid (`domingo, 13 de diciembre de 2026 · 10:30`; solo la fecha si no hay hora) y, si existen, `<competición> · Jornada <n>` (10 pt, gris). Tabla de `jspdf-autotable` con cabecera oscura repetida en cada página y filas alternas: `Dorsal | Jugador | 1ª P | 2ª P | Total`, tiempos `mm:ss`, dorsal «—» si no tiene, marcas `(POR)` e `(INV)` junto al nombre y la leyenda `POR = portero · INV = invitado` (9 pt) bajo la tabla. Los nombres largos se parten en varias líneas y la tabla pagina.

**Reglas visuales aplicadas.** Estado con texto y no solo con el color; objetivos de 44 px o más; sin saltos de diseño (los botones ocupan el lugar del texto «Preparando informe…»); sin tarjetas nuevas.

**Comprobaciones automáticas.** `tests/e2e/minutes-report.spec.ts` (8 pruebas, Playwright directo): sin informe en un partido en juego ni en uno archivado sin terminar; descarga con el nombre `<equipo>-vs-<rival>-<fecha>.pdf`, contenido `%PDF-` con resultado y jugadores; compartir con un `navigator.share` de prueba que recibe un archivo `application/pdf`; una corrección tras el final cambia el resultado del siguiente PDF; la página del partido terminado, archivado o no; y, a 360 y 390 px, ausencia de desbordamiento horizontal, objetivos de 44 × 44 px o más y etiquetas dentro de su botón en la consola y en la página del partido. Capturas en `docs/design/evidence/report-{console,match}-{360,390}-light.png`.

**Resultados de la revisión visual (2026-12-14).** No pude usar el MCP de Playwright desde la ejecución del agente, así que la revisión se hizo con las pruebas de diseño del e2e y las capturas anteriores abiertas una a una. Después, el orquestador hizo la pasada con el MCP: revisó las cuatro capturas y dibujó un PDF de muestra con pdf.js (`report-pdf-a4.png`). Las capturas muestran los botones a ancho completo, sin recortes a 360 y 390 px. El PDF sale en A4 vertical con el título, el marcador, la fecha, la competición, la tabla con filas alternas y la leyenda; los acentos, la ñ, la ª y la raya se ven bien con las fuentes estándar. Queda abrir el PDF real en el móvil, como pide «Revisar» del paso 1.10.

## Interfaz del paso 3.1 · Alta del equipo desde la RFAF

Pantalla `/admin/equipos/nuevo/rfaf` y un enlace nuevo en `/admin/equipos/nuevo` (cambio SDD `rfaf-team-links`, un PR con `size:exception`). Decisión: D-45. Aquí solo se anota lo visual.

**Sin componentes nuevos en `src/app/_components/`.** Reutiliza `TextField` (gana el tipo `url`, para que el móvil ofrezca el teclado de enlaces), `ChoiceField`, `ActionButton`, `LinkButton` y `FormMessage`. `RfafTeamForm` (de cliente, junto a la página) compone la pantalla.

- **Entrada.** `/admin/equipos/nuevo` gana el botón de contorno «Dar de alta desde la RFAF» encima del formulario manual, que no cambia.
- **En reposo.** Dos campos de enlace («Enlace del calendario» y «Enlace del equipo», 56 px) y el botón principal «Ver vista previa». «Crear equipo» no existe todavía.
- **Consultando.** Texto «Consultando la RFAF…» (`role="status"`, con la marca de los avisos) y el botón desactivado; la vista previa anterior se oculta mientras llega la nueva.
- **Error.** `FormMessage` con el texto en español de cada motivo (o de cada enlace erróneo) y, debajo, el botón de contorno «Dar de alta a mano» hacia `/admin/equipos/nuevo`. Los enlaces escritos se conservan. Ningún texto técnico llega a la pantalla.
- **Vista previa.** Nombre del equipo (título), lista «Jugadores» (solo nombres) y lista «Partidos» (rival y, debajo, `Jornada 9 · 20 dic 2026 · 11:30 · Local`; «Fecha por confirmar» si falta). La fecha se compone sin datos de idioma para que servidor y navegador coincidan. Debajo, el formulario de confirmación: nombre (con el de la RFAF, editable), primera equipación, formato y «Crear equipo». Editar un enlace tras la vista previa oculta todo esto.
- **Reglas aplicadas.** Estado con texto y no solo con el color; objetivos de 56 px o más; sin tarjetas nuevas; una sola acción principal por bloque.

**Comprobaciones automáticas.** Pruebas de componente del formulario (estados, lista de jugadores y partidos, pendiente, error con enlace manual, invalidación al editar, campos enviados) y `tests/e2e/rfaf-onboarding.spec.ts` (3 pruebas contra el servidor sin contacto).

**Revisión visual con el MCP de Playwright (2026-12-17, orquestador, parcial).** Sobre `pnpm start` contra la pila local de Supabase, con `RFAF_CONTACT` vacío (ninguna petición a rfaf.es; el registro de red del navegador lo confirma), a 390 px en tema oscuro: `/admin/equipos/nuevo` con el botón «Dar de alta desde la RFAF», `/admin/equipos/nuevo/rfaf` en reposo, con «RFAF no disponible» y el botón «Dar de alta a mano», y con un enlace de otro dominio («El enlace del calendario no es válido…»). Sin desbordamiento horizontal (alerta de 16 a 374 px), márgenes de 16 px, enlaces escritos conservados y sin defectos. Capturas `docs/design/evidence/mcp-rfaf-*-390-dark.png`. Queda para la revisión del usuario: tema claro y los estados de consulta, vista previa y confirmación, que necesitan una consulta real a la RFAF (contacto en `.env.local`, 4 peticiones).


## Interfaz del paso 3.2 · Importar plantilla y calendario

Sección «Importar desde la RFAF» de `/admin/equipos/[teamId]` (cambio SDD `rfaf-import`, un PR de fase con `size:exception`). Decisión: D-46. Aquí solo se anota lo visual.

**Sin componentes nuevos en `src/app/_components/`.** Reutiliza `TextField` (tipo `url`), `ActionButton` y `FormMessage`. `RfafImportForm` (de cliente, junto a la página) compone la sección, entre los accesos del equipo y la lista de entrenadores.

- **En reposo.** Título «Importar desde la RFAF», una línea de ayuda y el botón principal «Importar desde la RFAF». Un equipo anterior al 3.1 muestra encima los dos campos «Enlace del calendario» y «Enlace del equipo».
- **Confirmación.** El primer toque (sin ir al servidor) revela el aviso («Se consultará la RFAF una vez… No se modifica ni se borra nada de lo que ya existe.»), «Confirmar importación» y «Cancelar»; cancelar no hace ninguna llamada.
- **Importando.** «Importando desde la RFAF…» (`role="status"`) y los botones desactivados.
- **Error.** `FormMessage` con el texto en español del motivo (o del enlace erróneo); los enlaces escritos se conservan y se puede reintentar. No hay resumen de éxito.
- **Resultado.** Región «Resultado de la importación» con «Importación completada.» y una lista de cinco filas (jugadores añadidos y omitidos, partidos añadidos, omitidos por existir y omitidos por no tener fecha), con la etiqueta a la izquierda y la cifra a la derecha.
- **Reglas aplicadas.** Estado con texto y no solo con el color; objetivos de 64 px (`ActionButton`); sin tarjetas nuevas; una sola acción principal por bloque.

**Comprobaciones automáticas.** Pruebas de componente del formulario (confirmación antes de llamar, cancelar, campos enviados, pendiente, error, enlaces de un equipo anterior al 3.1, resumen de cinco cifras), de la acción y de la página, y tres pruebas e2e nuevas en `tests/e2e/rfaf-onboarding.spec.ts` (servidor sin contacto, cero peticiones a `rfaf.es`).

**Revisión visual con el MCP de Playwright (regla 14), 2026-12-17, orquestador.** Hecha a 390 px con la cuenta de administración del e2e, un equipo anterior al 3.1 y un servidor sin `RFAF_CONTACT`. Estados revisados:

- En reposo, con los dos campos de enlace (tema oscuro).
- Confirmación.
- Enlace no válido: la validación nativa de `url` y el mensaje del servidor para enlaces que no son de rfaf.es (tema oscuro).
- Error «RFAF no disponible», en los dos temas.
- Cancelar (tema claro).

Resultado: sin desbordamiento horizontal, sin errores de consola (salvo el `favicon.ico` 404, que ya existía) y sin peticiones a `rfaf.es`. Capturas en `docs/design/evidence/mcp-rfaf-import-*`.

Observación menor: al cancelar, el mensaje de error del intento anterior seguía visible hasta el siguiente envío. Corregido el mismo día: «Cancelar» oculta el error y el siguiente fallo vuelve a mostrarse, con su prueba de componente.

Quedan para la revisión manual del cierre de la Fase 3:

- el resumen de éxito, que necesita una importación real;
- la sección de un equipo que ya tiene enlaces.

---

## Interfaz del paso 3.3 · Actualizar desde la RFAF

Sección de `/admin/equipos/[teamId]` (cambio SDD `rfaf-refresh`, un PR de fase con `size:exception`). Decisión: D-47. Aquí solo se anota lo visual.

**Sin componentes nuevos en `src/app/_components/`.** Reutiliza `ActionButton` y `FormMessage`. `RfafRefreshForm` y `ImportSummaryView` (el resumen compartido con la importación) viven junto a la página y se componen en el mismo lugar que el formulario del 3.2.

- **Dos modos.** Sin fila en `team_sources`: la sección «Importar desde la RFAF» del 3.2 (enlaces e importación de un clic). Con fila: solo «Actualizar desde la RFAF»; la importación de un clic y el formulario de enlaces no se muestran.
- **En reposo.** Título, una línea de ayuda y el botón principal «Actualizar desde la RFAF».
- **Consultando.** «Consultando la RFAF…» (`role="status"`) y el botón desactivado.
- **Vista previa.** Región «Cambios propuestos» con tres grupos: «Se añadirán», «Se vincularán» y «Avisos». El título de cada grupo lleva las cifras («Se añadirán: 11 jugadores, 24 partidos», «Avisos: 3»; un tipo sin filas no se nombra). Dentro de «Se añadirán» y «Se vincularán», los jugadores y los partidos van en subgrupos propios con una etiqueta pequeña (`type-label`, `text-ink-2`): «Jugadores» y «Partidos». El nombre del jugador usa `type-team` (mayúsculas); la línea del partido, «Jornada N · dd/mm/aaaa · Rival (local o visitante)», usa el texto normal (`type-body`), más fácil de leer en listas largas. Las filas de «Se vincularán» y de «Avisos» llevan una línea de explicación (`text-ink-2`) y un partido jugado lo indica; las de «Se añadirán» no la llevan, porque el título del grupo ya dice qué pasará. «Confirmar actualización» solo existe si hay añadidos o vínculos; «Cancelar» vuelve al reposo sin ninguna llamada. Sin cambios: «No hay cambios que aplicar.» y una sola acción, «Volver».
- **Datos obsoletos.** La vista previa nueva sustituye a la anterior con el aviso «Los datos han cambiado desde la vista previa…».
- **Error.** `FormMessage` con el texto en español del motivo; se puede reintentar.
- **Resultado.** Región «Resultado de la actualización» con «Actualización completada.» y siete filas: jugadores añadidos, vinculados y omitidos; partidos añadidos, vinculados, omitidos por existir y omitidos por no tener fecha. La importación del 3.2 usa la misma lista (siete filas en lugar de cinco). Debajo, «Volver a actualizar» (`ActionButton` con contorno) vuelve al reposo sin recargar la página y sin consultar la RFAF.
- **Foco.** Tras «Actualizar desde la RFAF» y tras «Confirmar actualización», el foco pasa a lo que ha devuelto la consulta: la región «Cambios propuestos», la región del resultado o el error (contenedores con `tabIndex={-1}`). Tras «Cancelar», «Volver» o «Volver a actualizar», vuelve al botón «Actualizar desde la RFAF». Así el teclado y el lector de pantalla no caen en `<body>` cuando el botón pulsado se desactiva y desaparece.
- **Reglas aplicadas.** Estado con texto y no solo con el color; objetivos de 64 px (`ActionButton`); una sola acción principal por bloque; los nombres solo existen en la respuesta (sin campos ocultos).

**Comprobaciones automáticas.** Pruebas de componente del formulario (grupos con nombres, confirmar solo con cambios, campos ocultos, resumen de siete filas, pendiente, cancelar, obsoleto, error), de la acción y de la página (modo según `team_sources`) y una prueba e2e actualizada en `tests/e2e/rfaf-onboarding.spec.ts` (servidor sin contacto: «RFAF no disponible», cero peticiones, ninguna fila cambiada).

**Revisión visual con el MCP de Playwright (regla 14): hecha el 2026-12-18.** Matriz 390 y 1440 px × tema claro y oscuro, más 360 px, en un equipo local de usar y tirar (borrado al terminar) con los enlaces de la RFAF guardados. Con una sola vista previa real y una sola confirmación (D-06): reposo, consultando, vista previa, resultado, «Volver a actualizar» y error (servidor sin `RFAF_CONTACT`, sin contacto con la RFAF). Sin desbordamiento horizontal a 360, 390 ni 1440 px, también en las filas largas de partido.

Defectos encontrados y corregidos (`fix(admin)`):

1. El foco caía en `<body>` tras «Actualizar desde la RFAF» y «Confirmar actualización»: ahora pasa a la vista previa, al resultado o al error.
2. El resultado no tenía ninguna acción: se añade «Volver a actualizar».
3. Sin cambios, la única acción se llamaba «Cancelar»: ahora es «Volver».
4. «Se añadirán» mezclaba jugadores y partidos (35 filas en el equipo de prueba): ahora hay subgrupos con cifras en el título y la línea del partido usa el texto normal en lugar de `type-team`.
5. Este documento decía que todas las filas llevaban una línea de explicación; las de «Se añadirán» no la llevan y el texto ya lo dice.

**Sin comprobar a la vista:** los grupos «Se vincularán» y «Avisos» y las cifras de vinculados distintas de cero, porque exigirían una plantilla con nombres reales de menores; quedan cubiertos por las pruebas de componente. **Las capturas de la vista previa no se guardan** (muestran nombres de menores, D-17): se comprobó la estructura con el MCP (títulos, subgrupos, número de filas, estilos y foco) sin capturarla. Las capturas `docs/design/evidence/rfaf-refresh-*` muestran solo cuentas y equipos ficticios del e2e; las de «sin cambios» (`rfaf-refresh-nochanges-*`) son de la pasada anterior y aún muestran «Cancelar», porque repetirlas exigía una segunda vista previa real.

---

## Interfaz del paso 4.1 · Iconos, imágenes de arranque y zona segura

Cambio SDD `pwa` (un PR de fase con `size:exception`). Decisión: D-48. Aquí solo se anota lo visual.

- **Marca provisional.** `scripts/pwa-assets/mark.svg`: un campo vertical verde (`--felt`) con líneas blancas, áreas y círculo central, y un imán rojo (`--magnet`) en el centro, sobre `#0d1626` (`--board` oscuro). Sin texto, para no depender de tipografías. Es provisional hasta que el club tenga escudo.
- **Iconos.** `public/icons/`: 192 y 512 (la marca al 68 % del lado), maskable 512 (al 56 %: la diagonal queda dentro del círculo del 80 %, comprobado con una máscara circular), apple-touch 180 y `public/favicon.ico` (32 y 48 px, PNG dentro de ICO). Todos con el fondo a sangre; el sistema aplica sus esquinas.
- **Imágenes de arranque.** 24 PNG en `public/splash/` (12 iPhone, vertical y horizontal), marca centrada al 30 % del lado corto sobre `#0d1626`. Nombres estables `<ancho>x<alto>-<orientación>.png`.
- **Página sin conexión.** `public/offline.html`, autocontenida, paleta oscura de Estadio, «Sin conexión» más «Reintentar» (objetivo táctil de 56 px) y márgenes de zona segura.
- **Zona segura.** El `body` se rellena con los cuatro `env(safe-area-inset-*)` (con `viewport-fit=cover` y barra de estado translúcida). El muestrario ya no duplica los márgenes verticales y su contenedor usa `flex-1`; fuera de la zona segura se ve el fondo del sistema, no el del tema forzado del muestrario.
- **Aviso de versión.** Barra fija inferior con sus propios márgenes de zona segura.
- **Revisión.** Iconos, máscara circular y una imagen de arranque revisados como imagen con las skills `impeccable` y `mobile-native`; datos ficticios. Falta la comprobación en un iPhone real (imagen de arranque, notch, vertical y horizontal).

## Interfaz del paso 4.3 · Sincronización

Consola `/directo`, `/entrar`, cierre de sesión, alineación e informe (cambio SDD `event-sync`, un PR de fase con `size:exception`). Decisión: D-50 (con PD-8). Aquí solo se anota lo visual.

**Sin componentes nuevos en `src/app/_components/`.** Reutiliza `ActionButton` y `LinkButton`. Todos los avisos siguen el patrón de aviso ya existente (`border-l-4` sobre `bg-board-2`, `px-3 py-2`, texto `type-body`): borde `border-magnet` cuando algo impide registrar o pide una decisión, y `border-line-strong` cuando solo informa. Usan los tokens de la consola de D.2 y D.3, sin tokens nuevos.

- **Puerta de reserva (`ClaimGate`).** Encima del registro, sin tapar el marcador, los minutos ni el informe, que siguen a la vista en todos los estados. «Reservando el partido en este dispositivo…» (`role="status"`, borde `line-strong`). Solo lectura (`role="alert"`, borde `magnet`): «Conéctate una vez para reservar este partido en este dispositivo» o el motivo del rechazo, con «Reintentar» (`ActionButton` con contorno) y la nota de sin conexión debajo. Reservado por otro dispositivo (`role="alert"`, borde `magnet`): «Otro dispositivo está registrando este partido.» con «Tomar el relevo», que se oculta mientras el diálogo está abierto y se sustituye por una línea de sin conexión cuando no hay red. Liberado (`role="status"`, borde `line-strong`): «El partido ha terminado y todo está subido.» solo sin pendientes; si queda algo, «El partido ha terminado. Queda 1 evento por subir.» o «Quedan N eventos por subir.», y debajo «Volver a abrir para corregir». Los controles de registro se desactivan en todos estos estados.
- **Diálogo de relevo (`TakeoverDialog`).** Sección en línea (no modal) con borde `magnet`: título «Tomar el relevo del partido», la hora de la última subida del otro dispositivo (o que no ha subido nada desde que reservó), qué pasa con lo que no subió y «Sí, tomar el relevo» (principal) y «Cancelar». El foco pasa al título al abrirse. Si la época cambió mientras estaba abierto, una línea en negrita lo dice y muestra los datos nuevos; un error va en `role="alert"`.
- **Chip de sincronización (`SyncChip`).** Texto, nunca solo color, en `type-label`: «Sincronizado», «N eventos sin subir», «Sin conexión · N eventos sin subir». Sesión caducada: una línea y «Entrar de nuevo» (`LinkButton`). Error al subir (borde `magnet`): «Error al subir», «El servidor no acepta este evento. Reinténtalo o descártalo.», «Reintentar» (principal) y «Descartar este evento», con una confirmación en el mismo bloque. Reserva perdida: «Error: otro dispositivo lleva el partido», sin botones.
- **Panel de huérfanos (`OrphanedEvents`).** Región «Eventos no subidos (N)» con borde `line-strong`, una frase que explica por qué no se suben y la lista de eventos en solo lectura; no entran en el marcador ni en los minutos.
- **Avisos de `/entrar` (`PurgeOnMount`).** Uno o dos avisos `role="status"` con borde `line-strong`, mostrados antes de borrar: lo que se conserva («Este dispositivo guarda 1 evento sin subir; se subirá…» / «N eventos… se subirán…») y lo que se borra («Se elimina de este dispositivo 1 evento que no se subió…» / «Se eliminan … N eventos que no se subieron…»).
- **Aviso al cerrar sesión (`LogoutButton`).** Con eventos sin subir, `role="alertdialog"` con borde `magnet` y el título «Hay eventos sin subir», que recibe el foco: cuántos eventos guarda el dispositivo, cuántos huérfanos se eliminarán al llegar a la entrada, «Salir no borra nada por sí mismo» y «Salir de todos modos» (principal) o «Cancelar».
- **Aviso de subida pendiente (`PendingUploadNotice`).** En alineación e informe, borde `magnet`: «Este dispositivo guarda N eventos de este partido sin subir: lo que ves aquí es lo que ya está en el servidor.» y «Se subirá» o «Se subirán» según la cifra. Vuelve a mirar al hacerse visible la página.
- **Reglas aplicadas.** Estado con texto y no solo con el color; singular y plural correctos en todas las cifras; objetivos de al menos 44 px; una sola acción principal por bloque.

**Comprobaciones automáticas.** Pruebas de componente de los siete elementos, de la puerta de reserva (incluido volver a leer la reserva local con el foco o al hacerse visible la pestaña) y de la consola, y los e2e `pwa-offline` y `live-match`.

**Revisión visual con el MCP de Playwright (regla 14): hecha el 2026-12-21**, después del cierre del paso. Ocho estados (solo lectura con «Reintentar»; reservado por otro dispositivo con el diálogo; «Volver a abrir para corregir»; panel de huérfanos; chip de sincronización; avisos de `/entrar`; aviso al cerrar sesión; aviso de subida pendiente) a 360 y 414 px, en tema claro y oscuro. Maquetación, objetivos de 44 px y contraste AA correctos.

Defectos encontrados y corregidos (`fix(directo)`, `fix(sync)`, `fix(pwa)`):

1. Con el mismo partido terminado abierto en dos pestañas, la que seguía abierta no veía la liberación hecha por la otra y aceptaba una corrección: ahora vuelve a leer su reserva local con el foco y al hacerse visible, y el aviso de liberado ya no dice «todo está subido» si queda algo pendiente.
2. «Tomar el relevo» seguía en el aviso con el diálogo abierto: ahora se oculta.
3. El error al subir usaba el mensaje genérico «El evento no es válido. Recarga la pantalla…», que no encaja con «Reintentar» y «Descartar este evento»: ahora es «El servidor no acepta este evento. Reinténtalo o descártalo.».
4. El aviso de huérfanos de `/entrar` decía «Se eliminan … 1 evento»: ahora va en singular.
5. El aviso de subida pendiente decía «Se subirán» con un evento: ahora «Se subirá».

## Interfaz del paso 5.1 · Enlace de familias

Página del entrenador `/equipos/[teamId]/familias`, botón en la página del equipo y página pública `/familias/[token]` (cambio SDD `family-link`, un PR de fase con `size:exception`). Decisión: D-51. Aquí solo se anota lo visual.

**Sin componentes nuevos en `src/app/_components/`.** Reutiliza `ActionButton`, `LinkButton` y `FormMessage`. `FamilyLinkPanel` y `FamilyCalendar` viven junto a sus páginas. `kickoffLabel` pasa a `src/app/_lib/` para que la fecha y la hora se lean igual en el calendario del entrenador y en el de familias. Sin tokens nuevos.

- **Botón del equipo.** «Enlace para familias» (`LinkButton` con contorno) en la navegación de la página del equipo, después de «Plantilla» y «Partidos» y antes de «Formato y reglas».
- **Página del entrenador.** Título «Enlace para familias» (`type-headline`), el nombre del equipo debajo (`text-ink-2`) y «Volver» al final.
  - **Sin enlace.** «Este equipo aún no tiene enlace.» y la explicación de lo que verán las familias (fecha, hora, rival, local o visitante, jornada y competición, desde el móvil y sin usuario ni contraseña), con «Crear enlace» como acción principal. Tras desactivar: «Este equipo no tiene enlace activo.» con el aviso «Enlace desactivado. Las familias que lo tenían ya no pueden verlo.».
  - **Enlace recién creado o regenerado.** Bloque «Enlace nuevo» con borde `ink`: campo de solo lectura «Enlace para compartir» (56 px, se selecciona entero al recibir el foco), «Cópialo ahora: por seguridad no se volverá a mostrar. Si lo pierdes, tendrás que regenerarlo.», «Copiar enlace» (principal) y, al copiar, «Enlace copiado.». Recargar la página lo hace desaparecer.
  - **Enlace activo.** «Enlace activo» (`type-title`), «Creado el …» y, si procede, «· Regenerado el …», la nota de que el enlace no se vuelve a mostrar y dos acciones con contorno: «Regenerar» y «Desactivar enlace».
  - **Confirmaciones.** En el propio panel, sin modal y sin cambiar la URL, con el patrón de aviso (`border-l-4 border-magnet` sobre `bg-board-2`): «¿Regenerar el enlace? El anterior dejará de funcionar de inmediato y tendrás que compartir el nuevo.» o «¿Desactivar el enlace? Las familias que lo tengan dejarán de ver el calendario de inmediato.», con «Sí, regenerar» o «Sí, desactivar» (`magnet`) y «Cancelar» (contorno) en dos columnas.
- **Página pública.** Sin nada de la app ni de la sesión, columna de 560 px como máximo: nombre del equipo (`type-headline`), «Calendario de partidos» y las secciones «Próximos» y «Jugados» (`type-title`). Cada partido es una tarjeta con borde `ink`: fecha y hora (o «Hora por confirmar»), el rival en `type-team` y una fila de etiquetas con «Local» o «Visitante», «Jornada N» y la competición. Estados vacíos: «No hay partidos próximos.» y «Todavía no se ha jugado ningún partido.». Sin equipación ni campo. En el 5.1 tampoco mostraba jugadores ni resultados; desde el paso 5.2 muestra el resultado de los partidos terminados y los goles de la temporada (ver «Interfaz del paso 5.2»).
- **404.** «Enlace no disponible» y «Este enlace no existe o ya no está activo. Pide uno nuevo al entrenador del equipo.», centrado y sin decir por qué; es el mismo para un enlace mal formado, desconocido, regenerado o desactivado.
- **Reglas aplicadas.** Una sola acción principal por bloque; los textos largos (nombre del equipo, rival y competición) parten palabras en lugar de desbordar; objetivos de al menos 44 px.

**Comprobaciones automáticas.** Pruebas de componente de `FamilyLinkPanel` (enlace solo desde el estado de la acción, confirmaciones, aviso de copiado reiniciado con un enlace nuevo) y de `FamilyCalendar`, pruebas de las dos páginas y el e2e `family-link` (con un contexto de navegador sin cookies).

**Revisión visual con el MCP de Playwright (regla 14): hecha el 2026-12-21** con `pnpm start` contra la pila local y un equipo desechable. Ocho estados (botón del equipo; página del entrenador sin enlace; enlace recién creado con «Copiar enlace»; confirmación de regenerar; confirmación de desactivar; página pública con próximos y jugados, incluida «Hora por confirmar»; página pública vacía; 404 «Enlace no disponible») a 360 y 414 px, en tema claro y oscuro: 32 capturas. Sin desplazamiento horizontal, con objetivos de 44 px y contraste AA medidos. La página pública no muestra jugadores, resultados, equipación ni partidos archivados, y sin cookies responde 200 sin crear ninguna.

Defectos encontrados y corregidos (`138afa3`, con prueba en rojo y luego en verde):

1. «Enlace copiado.» seguía visible tras regenerar y se refería al enlace que ya no funciona: el bloque del enlace va ahora con el token como clave y empieza sin el aviso.
2. Tras desactivar, el panel decía «Este equipo aún no tiene enlace», como si nunca hubiera tenido uno: ahora dice «Este equipo no tiene enlace activo.».
3. La explicación de «Crear enlace» no enumeraba todo lo que se muestra: ahora nombra fecha, hora, rival, local o visitante, jornada y competición.

## Interfaz del paso 5.2 · Estadísticas del equipo

Página del entrenador `/equipos/[teamId]/estadisticas`, botón en la página del equipo y resultados y goles en la página pública `/familias/[token]` (cambio SDD `team-stats`, en el mismo PR de fase con `size:exception`). Decisiones: D-16 y D-52. Aquí solo se anota lo visual.

**Sin componentes nuevos en `src/app/_components/`.** Reutiliza `LinkButton` y `FormMessage`. `SeasonStatsTable` y `ScrollRegion` viven junto a la página de estadísticas, y el marcador (`ResultBoard`, `ScoreRow`) y la lista de goles van dentro de `FamilyCalendar`. Sin tokens nuevos: el marcador usa `type-team` para los nombres, `type-headline` para los goles y bordes `line`; la tabla, `ink`, `line`, `line-strong`, `board` y `ink-2`.

- **Botón del equipo.** «Estadísticas» (`LinkButton` principal) en la navegación de la página del equipo, después de «Plantilla» y «Partidos» y antes de «Enlace para familias».
- **Página del entrenador.** Título «Estadísticas» (`type-headline`), el nombre del equipo y «Partidos terminados: N» debajo (`text-ink-2`), y «Volver al equipo» al final (también en la página de error).
  - **Tabla.** Columnas «Nombre», «Partidos», «Minutos», «Media», «Goles» y «Números», en ese orden: los dorsales van los últimos y, sin dorsal, muestran «—»; la media sin partidos también es «—». Cifras alineadas a la derecha con `tabular-nums`; los goles en negrita. Cabecera con borde inferior `ink` de 2 px y filas separadas por `line`.
  - **Cabeceras ordenables.** Todas menos «Números» son botones de al menos 44 px de un único formulario: la columna ordenada va subrayada con ▲ o ▼ y su `th` lleva `aria-sort`. Funciona sin JavaScript (cada toque recarga la tabla con el orden en la URL).
  - **Columna del nombre fija.** El nombre (`th scope="row"`) se queda a la izquierda al desplazar la tabla, con fondo `board` y un borde derecho `line-strong` que lo separa de las cifras. Los invitados llevan debajo la etiqueta «Invitado» y los archivados «Archivado» (`type-label`, `text-ink-2`).
  - **Desplazamiento horizontal.** La tabla va en una región con nombre («Estadísticas de la temporada») que se puede enfocar y se desplaza en horizontal en un móvil estrecho; el anillo de foco de los botones queda dentro de la región. Tras ordenar, la cabecera ordenada se trae a la vista junto a la columna fija, sin animación. Mientras quedan columnas a la derecha, un degradado de 40 px hacia `board` en el borde derecho lo indica; desaparece al llegar al final y no se anima con `prefers-reduced-motion`.
  - **Estado vacío.** Sin partidos terminados, solo el mensaje «Todavía no hay partidos terminados. Las estadísticas aparecen cuando termina el primero.», sin tabla.
  - **Partidos que no se han podido contar.** Aviso (`FormMessage`) bajo la cabecera: «1 partido no se ha podido contar.» o «N partidos no se han podido contar.».
- **Página pública.**
  - **Resultado.** En «Jugados», un partido terminado muestra un marcador de dos filas con borde `line` y separador: el local arriba y el visitante abajo, cada fila con el nombre del equipo a la izquierda (`type-team`, parte palabras) y sus goles a la derecha (`type-headline`). El dibujo se oculta a los lectores de pantalla y lo sustituye una frase, «Resultado: Local n, Visitante m», en el mismo orden. Con marcador, la línea del rival se oculta (ya está en el marcador). Un partido pasado sin resultado conocido muestra «Resultado pendiente» (`type-label`, `text-ink-2`).
  - **Goles de la temporada.** Sección propia (`type-title`) después de «Jugados». Una tarjeta por jugador con borde `ink`: nombre, la etiqueta «Invitado» si lo es y «Dorsal 7» o «Dorsales 7 / 10» (para que el dorsal no se lea como goles), con los goles a la derecha en `type-headline` y «gol» o «goles» solo para lectores de pantalla. Los archivados no llevan marca. Sin goles registrados: «Todavía no hay goles registrados.».
  - **Nunca se muestran** minutos, partidos jugados, alineación, campo, equipación, identificadores internos ni ningún acceso al informe de minutos.
- **Reglas aplicadas.** Objetivos de al menos 44 px; los nombres largos parten palabras; texto siempre, nunca solo color o icono (▲ y ▼ van con `aria-sort`).

**Comprobaciones automáticas.** Pruebas de componente de `SeasonStatsTable` (columnas, «—», marcas, valores de los botones, `aria-sort`, región, estados vacíos y orden de columnas), `ScrollRegion` (cabecera ordenada a la vista y degradado) y `FamilyCalendar` (orientación del marcador, pendiente, lista de goles, «Dorsal» y «Dorsales», nada de minutos), pruebas de las dos páginas y los e2e `team-stats` (con la maquetación a 360 px y la cabecera ordenada a la vista) y `family-link`.

**Revisión visual con el MCP de Playwright (regla 14): hecha dos veces el 2026-12-22** con datos de la pila local. La primera revisó la tabla del entrenador (con datos, con orden, vacía y con un partido que no se puede contar) y la página de familias (marcador, «Resultado pendiente» y goles de la temporada) en un móvil estrecho. Defectos encontrados y corregidos (`b89b29e` y `6c7f5a0`, con prueba en rojo y luego en verde):

1. Un solo partido con un registro ilegible tumbaba la página entera, tanto la del entrenador como la de familias: ahora se salta ese partido, con aviso al entrenador y «Resultado pendiente» para las familias. La página de error de estadísticas no tenía salida: ahora lleva «Volver al equipo».
2. «Números» pasa a ser la última columna, con «—» cuando no hay dorsal, para que las cifras queden junto al nombre.
3. Al ordenar por una columna que quedaba fuera de la pantalla, la recarga volvía al principio de la región y la columna ordenada no se veía: ahora se trae a la vista.
4. El anillo de foco de las cabeceras se dibuja hacia dentro, para que quede dentro de la región que se desplaza.
5. La columna fija del nombre gana un borde derecho `line-strong` (con `border-separate` en la tabla) que la separa de las cifras al desplazar.
6. Sin partidos terminados se veía una tabla de ceros junto al mensaje: ahora solo el mensaje.
7. El resultado de familias pasa de una línea de texto a un marcador de dos filas, local arriba, con una frase para lectores de pantalla.
8. Los dorsales de la lista de goles se podían confundir con los goles: ahora van con «Dorsal» o «Dorsales».

La segunda pasada confirmó todas las correcciones y encontró un hallazgo leve: a 414 px nada indicaba que la tabla se desplaza en horizontal, porque los móviles ocultan la barra. Se corrigió en `832e6ff` con el degradado del borde derecho.

El degradado se revisó dos veces más el mismo día, a 360 y 414 px en claro y oscuro y a 1280 px. La primera vez cumplía como pista (visible mientras quedan columnas a la derecha, oculto al final del desplazamiento, también con posiciones fraccionarias, y ausente cuando la tabla cabe), pero al ordenar tapaba la columna recién ordenada y dejaba su flecha y sus cifras casi ilegibles. Se corrigió en `ce65118`: al traer a la vista la cabecera ordenada se reserva el ancho medido del degradado siempre que haya columnas detrás de ella. La última pasada midió, en cada orden y en los dos temas, que ni la flecha ni las cifras de la columna ordenada quedan bajo el degradado visible.

**Limitación conocida, aceptada.** Con algunas posiciones de desplazamiento fraccionarias (por ejemplo, tras ordenar por «Goles» a 360 px) asoma una franja de 1 px del contenido desplazado justo a la izquierda de la columna fija del nombre. Es un efecto de subpíxel, apenas visible a tamaño normal.

## Cierre de la Fase 5 · Entrada desde la raíz y acceso del administrador

- **Raíz.** `/` ya no muestra la portada provisional: redirige (307, en `next.config.ts`) a «Mis equipos», y sin sesión se pasa por «Entrar».
- **«Administración».** En «Mis equipos», el administrador del club ve un `LinkButton` con tono `outline` que lleva a `/admin/equipos`. Va al final, agrupado con «Salir» en un bloque de acciones de la cuenta (`gap-3`), y no junto a la lista: con el mismo alto y borde que las tarjetas de equipo, debajo de ellas parecía un equipo más. Los entrenadores no lo ven.
- **Revisión visual con el MCP de Playwright (regla 14), 2026-12-22**, a 360 y 414 px en claro y oscuro y a 1280 px: redirección con y sin sesión, objetivo de 64 px, anillo de foco visible, sin desplazamiento horizontal y sin el enlace para un entrenador. Su único hallazgo, el parecido con las tarjetas de equipo, se corrigió en `309e57e` agrupando el enlace con «Salir».

---

# Registro de desviaciones

| Fecha | Paso | Qué cambió | Por qué |
|---|---|---|---|
| 2026-12-09 | D.1 | La pantalla de referencia es un prototipo interactivo (reloj, cambios, goles, deshacer y acta), no una maqueta estática. Además de los entregables pedidos, añade una tabla de minutos y el acta del partido (bajo el campo en el móvil y en columna lateral en escritorio). | El usuario eligió una referencia interactiva para probar el pulgar a pie de campo. La tabla y el acta muestran el modelo de eventos (D-11). |
| 2026-12-09 | D.1 | Las comprobaciones de 390 px se hicieron con una ventana de 405 px, porque el navegador de escritorio de Playwright reserva 15 px para la barra de desplazamiento. También se comprobó que no hay desbordamiento a 360 px. | Así el contenido mide 390 px, como en un móvil, donde la barra de desplazamiento no ocupa sitio. |
| 2026-12-09 | D.1 | `PRODUCT.md` y `DESIGN.md` mantienen los encabezados del esquema de `impeccable` en inglés, con el contenido en español. | La herramienta lee esos encabezados. Es una excepción acotada a D-02. |
| 2026-12-09 | D.2 | Cambio con `size:exception`: unas 2.100 líneas añadidas frente al presupuesto de 800, en un solo PR con siete commits de unidad de trabajo. | Autorizado de antemano en `docs/ROADMAP.md`; los componentes, los tests y el muestrario forman una unidad que no se reparte bien. |
| 2026-12-09 | D.2 | `data-theme` se pone en un contenedor (`ThemeScope`) del muestrario y no en `html`, y el selector admite cualquier elemento. Es una desviación del texto de la especificación (R4 y R8-S2). | Así el servidor pinta el tema correcto sin parpadeo y sin script en línea. Las pruebas comprueban el contenedor. Advertencia aceptada en la verificación y anotada al archivar. |
| 2026-12-09 | D.2 | `MatchClock` incluye solo el botón de pausa y reanudar; el botón de fin de periodo (silbato) queda para el paso 1.6. | El conjunto de iconos de D.2 es balón, cambio, pausa, reproducir y aspa. |
| 2026-12-09 | D.2 | Ajustes de la lista de contraste: se quitaron «foco sobre `primary`» y «`ink` sobre `marker`» (no son superficies adyacentes al anillo) y se añadieron pares de foco blanco sobre campo e imanes, `line-strong`, marcas de estado y minutos como texto grande. El aro del banquillo en oscuro queda fuera por decisión (señal de apoyo + «PT»). | Reflejan lo que ve el usuario; sin mecanismo de fallo esperado porque todos los arreglos entran en D.2. |
| 2026-12-09 | D.2 | Añadidos fuera del diseño: utilidad `type-team`, prop `goalkeeper` en `PlayerRow`, props `disabled` y `data` en `ActionButton`. El `onClick` de `ActionButton` no usa una función en línea. | Nombres de equipo, marca «PT» en la tabla, estado desactivado (R6-S4) y render desde un componente de servidor. |
| 2026-12-09 | D.2 | Observación de la revisión: a 1440 px el marcador del muestrario se estira por toda la fila y el muestrario usa solo la mitad izquierda. | No es un fallo de componente; se resuelve con la maquetación de la pantalla en el paso 1.6. |
| 2026-12-10 | 1.5 | Componentes nuevos fuera de la lista de D.2, creados al construir las pantallas de acceso y administración: `TextField` y `LinkButton` en `src/app/_components/` (campo de formulario y enlace con aspecto de botón), `AdminNav` y `PresetField` en `src/app/admin/_components/` (navegación de la administración y selector de formato F7, F8 o F11), más `ActionButton` con la propiedad `submit`. `AdminNav` desbordaba un móvil de 390 px y se corrigió tras la revisión con el MCP de Playwright (`1f9de15`). | Las pantallas del paso 1.5 los necesitaban; todos usan los tokens de D.2 y se revisaron a 390 px en tema claro y oscuro. |
| 2026-12-10 | 1.6 | Componentes nuevos fuera de la lista de D.2: `NumberField`, `SwitchField`, `LimitField`, `ChoiceField` (`PresetField` movido y renombrado a `src/app/_components/`), `FormMessage` (promovido desde `src/app/admin/_components/`), `SquadRow`, `SortControl` y `PlayerForm`, además de `ActionButton` con `ariaLabel`. | Las pantallas de equipo y plantilla los necesitaban y varios se comparten con la administración. Todos usan los tokens de D.2. |
| 2026-12-10 | 1.6 | `NumberField` es un campo de texto numérico (`inputMode="numeric"`), no `type="number"`. | Sin flechas, sin separadores decimales de cada idioma y el servidor sigue siendo quien valida el entero. |
| 2026-12-10 | 1.6 | Los botones de la plantilla («Subir», «Bajar», órdenes, «Editar») miden 56 px, no los 64 px de los botones de la barra de pulgar; los formularios usan 56 px (campos y radios). | Son controles de gestión en lista, no acciones a pie de campo con el partido en marcha; 56 px supera el mínimo de 44 px del muestrario y cabe en una fila de 390 px. |
| 2026-12-10 | 1.6 | Reordenar con «Subir» y «Bajar» (formularios), sin arrastrar y soltar. | Funciona sin JavaScript, con nombre accesible por jugador y sin dependencias nuevas (D-36). |
| 2026-12-10 | 1.6 | Tras un rechazo, los formularios recargan los valores guardados en lugar de conservar lo escrito; el error es un único código cerrado en la URL. | Formularios de componente de servidor con redirección tras el envío (patrón de 1.5) y sin `useActionState`. |
| 2026-12-10 | 1.6 | Los componentes `SquadRow` y `SortControl` no están en el muestrario `/muestrario`. | Sus botones miden 56 px y la prueba del muestrario exige 64 px a todo `[data-tone]`; se comprueban en `team-management.spec.ts` sobre las pantallas reales. |
| 2026-12-10 | 1.6 | `ActionButton` gana la propiedad `hug` (relleno lateral de 12 px) en lugar de subir el relleno de todos los botones `.action`. | Con 12 px en todos, «Gol rival» se partía en dos líneas en la barra de pulgar del muestrario; solo los botones que miden lo que su etiqueta necesitan el relleno extra. |
| 2026-12-11 | 1.7 | `TextField` admite `type="date"` y `type="time"` y la fecha y la hora usan los controles nativos del navegador, sin selector propio. | Sin dependencias ni JavaScript; el teclado y el selector del sistema son los que el entrenador ya conoce, y el servidor valida el formato. |
| 2026-12-11 | 1.7 | Observación de la revisión, sin corregir: tras un guardado rechazado, el formulario del partido vuelve vacío (al crear) o con los valores guardados (al editar) y no conserva lo escrito. | Mismo patrón que `PlayerForm` en el paso 1.6 (formularios de servidor con redirección, sin `useActionState`); se mantiene por coherencia entre pantallas. |
| 2026-12-11 | 1.8 | La comprobación con el MCP de Playwright no se pudo hacer: el servidor no conectó (tiempo de espera agotado). Se sustituyó por capturas de la prueba E2E revisadas a mano en `docs/design/evidence/`. | Es una herramienta externa a la que el cambio no puede obligar. Antes del cierre, la comprobación interactiva (teclado, toques, arrastre y consola) se hizo con Playwright directo porque el MCP siguió sin conectar; encontró y se corrigió un error de hidratación (`b4a807c`). |
| 2026-12-11 | 1.8 | El texto «necesita minutos» queda solo para lectores de pantalla en las fichas y filas (contorno discontinuo y diferencia visibles), y la tabla de minutos añade una leyenda visible. | Igual que el prototipo `reference.html`; el usuario confirmó mantenerlo como está. |
| 2026-12-11 | 1.8 | Terminar periodo y «Deshacer» viven en `PeriodControls`, no en `MatchClock`, que solo gana la propiedad `disabled`. | `MatchClock` sigue siendo una vista pura del reloj (D.2); la confirmación y el aviso de deshacer son estado de la pantalla. |
| 2026-12-11 | 1.8 | Componentes nuevos fuera de la lista de D.2: `LineupEditor`, `GuestForm`, `LiveConsole`, `PeriodControls`, `SubstitutionBar` y `LiveStatus`; `Magnet` y `PlayerRow` admiten dorsal nulo. | Las pantallas del paso 1.8 los necesitaban; usan los tokens de D.2. |
| 2026-12-11 | 1.9 | La comprobación con el MCP de Playwright no se pudo hacer: el servidor no conectó. Se usó Playwright directo con las capturas del e2e revisadas una a una. | Herramienta externa fuera del control del cambio (como en el paso 1.8). |
| 2026-12-11 | 1.9 | La comprobación a 360 px encontró que la etiqueta de «Anular» y «Recuperar» se recortaba en `CorrectionList` cuando la descripción ocupaba dos líneas (el botón se comprimía en la fila flex). Se corrigió con un contenedor `shrink-0` y una comprobación en el e2e. | Defecto real de diseño detectado en la revisión visual; no estaba en el diseño ni en las pruebas de jsdom, que no miden el diseño. |
| 2026-12-11 | 1.9 | Componentes y utilidades nuevos fuera de la lista de D.2: `GoalButtons`, `ScorerPicker`, `LateSubstitutionForm`, `LateGoalForm`, `CorrectionList` y `WhenFields`; `SubstitutionBar` admite una línea opcional con el periodo y el minuto. | Las pantallas del paso 1.9 los necesitaban; usan los tokens de D.2. |
| 2026-12-14 | 1.10 | El informe no lleva goleadores ni lista de goles: solo resultado y minutos por jugador y periodo. | Decisión del usuario al diseñar el paso (2026-12-14); cambia el alcance del paso 1.10 y enmienda D-14 (ver `docs/ROADMAP.md`). |
| 2026-12-14 | 1.10 | La página del partido no tiene marcador, así que el informe va en una sección propia bajo la cabecera, con el resultado en una línea, y no «bajo el marcador». | El diseño suponía un marcador que esa página nunca tuvo; se mantuvo la intención (el informe sigue lo primero que se ve en el partido terminado). |
| 2026-12-14 | 1.10 | La comprobación con el MCP de Playwright no se pudo hacer desde la ejecución del agente. Se usaron las pruebas de diseño del e2e a 360 y 390 px y las capturas revisadas una a una; el PDF solo se comprobó por contenido. | Herramienta externa fuera del control del cambio (como en los pasos 1.8 y 1.9). La pasada con el MCP la hizo después el orquestador (capturas y PDF dibujado con pdf.js). Pendiente: abrir el PDF en el móvil. |
| 2026-12-14 | 1.10 | `ReportButton` no usa iconos y no sigue la lista de D.2; se añade como componente de pantalla. | D.2 no tiene iconos de compartir ni descargar y no se justificaba ampliar el conjunto por dos botones con etiqueta clara. |
| 2026-12-15 | D.3 | Se añade el paso D.3 (paleta deportiva) antes de cerrar la Fase 1. Entra en el PR `-closeout` de la Fase 1, no en la rama de la Fase D. | Al usuario le gusta el diseño, pero no los colores: no pegan con la app ni parecen deportivos. Así se revisan antes de cerrar la fase. |
| 2026-12-15 | D.3 | El amarillo `marker` pasa a ser exclusivo de «necesita minutos» en todo el código: 15 avisos y la insignia «Dorsal repetido» dejan de usarlo, con una prueba de guarda. | Amplía el alcance del paso (solo paleta) por decisión del diseño: con un acento llamativo, el amarillo en avisos le quitaba el significado. Cambio de una palabra por aviso, sin tokens nuevos ni cambios de diseño. |
| 2026-12-15 | D.3 | El cambio supera el presupuesto de revisión de 800 líneas (documentos y capturas binarias) y va en un único PR. | Excepción de tamaño autorizada de antemano (`exception-ok`): los cambios de código son pocos (unas 250 líneas) y lo demás es documentación y 20 capturas; dividirlo no ayudaba a revisarlo. |
| 2026-12-15 | D.3 | Las capturas se llaman `d3-<pantalla>-<ancho en px>-<tema>.png` (por ejemplo `d3-equipos-390-dark.png`), no con `mobile` ni `desktop` como en D.2 y en la especificación del cambio. | Los nombres indican el ancho exacto y se pueden emparejar con las capturas de D.2. Las pantallas reales se tomaron con el MCP de Playwright y `emulateMedia` (no con el e2e). |
| 2026-12-15 | D.3 | Las rampas tonales de `colorMeta` se derivaron de cada color con factores de croma fijos (0,42; 0,79; 1; 1; 1; 0,84; 0,47; 0,16) y no con el recorte de gama de la herramienta original. Los valores canónicos coinciden con los que da la herramienta. | El JSON ya se mantenía a mano desde D.2; así la conversión es reproducible y sin dependencias. |
| 2026-12-15 | D.4 | Se añade el paso D.4 (campo por formación) para la nueva Fase 2 «Táctica en el campo». Se hace en la rama `feature-2-tactics`, después del paso 2.1 y antes de la interfaz del 2.2, no en la rama de la Fase D. | Decisión del usuario (D-43): formaciones e intercambio de posiciones necesitan un diseño propio del campo antes de su interfaz, como D.1 y D.2 antes del paso 1.6. |
| 2026-12-15 | D.4 | El cambio supera el presupuesto de revisión de 800 líneas (unas 2500 líneas modificadas). | Excepción de tamaño autorizada de antemano (D-01, `exception-ok`): va en un único PR con un commit por unidad de trabajo (reducer, disposición, componentes, estilos, muestrario, e2e y documentos), legible commit a commit. |
| 2026-12-15 | D.4 | Se ajustaron las coordenadas del catálogo de formaciones (paso 2.1): filas densas de F11 (`ROW_Y[4]` y reparto de borde a borde), `ROW_Y[3]` en 0,68, 0,44 y 0,20, tres en línea en x 0,17, 0,5 y 0,83 y el portero en y 0,94. Los identificadores no cambian. | Las pruebas e2e y la revisión visual mostraron imanes solapados o fuera del campo. Las coordenadas no son contrato (D-43), solo los identificadores. |
| 2026-12-15 | D.4 | La densidad compacta pasa de «siempre en F11» a «solo en un campo estrecho» (consulta de contenedor de 479 px o menos), y el imán compacto se queda en 44 px. | La revisión con el MCP de Playwright mostró que a 1440 px el imán normal cabe y es mejor para el partido. Enmienda la regla de 64 px de `DESIGN.md` solo para formaciones densas en un campo estrecho (D-44). |
| 2026-12-15 | D.4 | En un campo estrecho, las filas de 5 o 6 jugadores se dibujan como dos subfilas alineadas, con imanes compactos y las franjas repartidas por todo el alto. Es solo disposición, sin cambios en el catálogo. | Añadido tras la revisión visual: con imanes normales las franjas medían unos 67 px frente a 84 px de imán y se solapaban. El usuario confirmó los imanes compactos y después pidió columnas alineadas en lugar de zigzag. |
| 2026-12-15 | D.4 | El paso no cablea nada en la alineación ni en la consola en vivo: solo componentes y muestrario. | Alcance acordado: la interfaz real llega en los pasos 2.3 y 2.4, que heredan los componentes. |
| 2026-12-15 | D.4 | Se reinició el registro de intentos de `gentle-ai` (ledger de intentos) del cambio durante la aplicación. | Aprobado por el usuario; es una incidencia de la herramienta de orquestación, sin efecto en el código. |
| 2026-12-16 | D.4 | Entrega de D.4 al paso 2.3: los huecos libres admiten `onPressSlot` (opt-in), `Magnet` gana el lugar «no viene», `note` y `bare` y el editor añade la barra «Colocar a …», no previstos en D.4 (el muestrario no cambia). | Lo pidieron el editor con listas y arrastre y las decisiones del usuario del paso 2.3 (D-44, Nota del paso 2.3). |
| 2026-12-16 | D.4 | La comprobación visual del 2.3 detectó dos defectos del primer lote: minutos «0'» y «en su reparto» en los imanes del editor antes del inicio, y «Cancelar» de la barra «Colocar a …» desbordando su botón a 390 px. Corregidos (`bare` y una fila propia para «Cancelar»). | Revisión con Playwright directo, porque el MCP no estaba disponible para el agente. El orquestador la repitió con el MCP el 2026-12-17 (claro y oscuro, 390 y 1440 px), sin defectos nuevos: capturas `mcp-lineup-*` y `mcp-console-*`. |
| 2026-12-17 | D.4 | La interfaz del paso 2.4 cablea el campo interactivo en la consola en vivo con el gesto de D-44, añade `FormationChangeBar` (no prevista en D.4) y dibuja los huecos libres como botones siempre que haya alguno libre, no solo con un jugador levantado. | Un arrastre necesita los huecos libres como destino, y el cambio de formación necesita una barra de confirmación propia (decisiones del usuario del paso 2.4). |
| 2026-12-17 | D.4 | La comprobación visual del 2.4 detectó un defecto: la indicación para lectores de pantalla del campo no mencionaba el movimiento a un hueco libre. Corregido en `26539d6`. | Revisión del orquestador con el MCP de Playwright (claro y oscuro, 390 y 1440 px): capturas `mcp-tactics-*`. |
| 2026-12-17 | 3.1 | La revisión visual con el MCP de Playwright la hizo el orquestador y es parcial: tema oscuro a 390 px, estados en reposo, error y enlace no válido, sin defectos. El tema claro y los estados de consulta, vista previa y confirmación quedan para la revisión del usuario. El tamaño del PR (`size:exception`) se anota en `docs/ROADMAP.md`. | El agente de implementación no tenía el MCP. La vista previa real exige consultar rfaf.es, y eso se deja a la revisión manual del paso («Revisar», punto 1). |
| 2026-12-17 | 3.2 | La revisión visual con el MCP de Playwright de la sección de importación la hizo el orquestador, porque el agente de implementación no tenía el MCP. Cubre 390 px en tema oscuro y claro, con los estados en reposo, confirmación, enlace no válido, error y cancelar, y no encontró defectos que bloqueen. También vio que al cancelar seguía visible el error anterior, ya corregido. El resumen de éxito requiere una importación real y se revisa a mano al cerrar la Fase 3. El tamaño del PR (`size:exception`) se anota en `docs/ROADMAP.md`. | Regla 14: lo visual se comprueba con el MCP de Playwright; la importación real exige consultar `rfaf.es`. |
| 2026-12-18 | 3.3 | La revisión visual con el MCP de Playwright de la sección «Actualizar desde la RFAF» no se hizo: el MCP no conectó (`CONNECT_TIMEOUT`). La interfaz solo tiene comprobación automática (componente y e2e sin red) y queda para la revisión manual del cierre de la Fase 3. | Herramienta no disponible; no se simula. |
| 2026-12-18 | 3.3 | La revisión visual se hizo después con el MCP de Playwright (390 y 1440 px, claro y oscuro, más 360 px) y encontró cinco defectos, ya corregidos: foco perdido tras cada consulta, resultado sin acción («Volver a actualizar»), «Cancelar» sin cambios (ahora «Volver»), «Se añadirán» sin separar jugadores y partidos (ahora con subgrupos y cifras) y la línea de explicación de los añadidos, que el diseño prometía y no existía. Los grupos «Se vincularán» y «Avisos» no se vieron y las capturas de la vista previa no se guardan. | Los grupos sin comprobar exigían nombres reales de menores y las capturas los mostrarían (D-17); como mucho una vista previa y una confirmación reales (D-06). |
| 2026-12-18 | 4.1 | La revisión visual se hizo con Chromium de Playwright y lectura de las imágenes generadas, no con el MCP de Playwright (no disponible para el agente de implementación). Los márgenes de zona segura no son emulables en escritorio: queda la prueba manual en dispositivo. | Herramienta no disponible; el orquestador puede repetir el pase visual. |
| 2026-12-18 | 4.1 | El muestrario pasa de `min-h-dvh` a `flex-1` para no desbordar con el `body` ya relleno de las zonas seguras. | Evita un doble desplazamiento; sin cambio visible. |
| 2026-12-21 | 4.3 | Componentes de pantalla nuevos fuera de la lista de D.2: `ClaimGate`, `TakeoverDialog`, `SyncChip` y `OrphanedEvents` en la consola, más `PurgeOnMount` (avisos), `LogoutButton` (aviso) y `PendingUploadNotice`. El diálogo de relevo es una sección en línea, no un modal. La revisión con el MCP de Playwright se hizo después del cierre y corrigió cinco defectos (sección del paso 4.3). | Los pedía la sincronización (D-50). Reutilizan el patrón de aviso existente (`border-l-4` sobre `bg-board-2`) y los tokens de la consola, sin tokens nuevos; en línea, el diálogo no tapa el marcador ni los minutos. |
| 2026-12-21 | 5.1 | Pantallas nuevas sin componentes nuevos en `src/app/_components/`: `FamilyLinkPanel` (página del entrenador) y `FamilyCalendar` (página pública) viven junto a sus páginas, y `kickoffLabel` pasa a `src/app/_lib/`. Las confirmaciones de regenerar y desactivar van en el propio panel, no en un modal ni en la URL. La revisión con el MCP de Playwright corrigió tres defectos de texto y estado (sección del paso 5.1). | La confirmación en la URL desmontaría el panel y perdería el enlace recién mostrado (D-51). Reutilizan `ActionButton`, `LinkButton`, `FormMessage` y el patrón de aviso existente, sin tokens nuevos. |
| 2026-12-22 | 5.2 | Pantallas nuevas sin componentes nuevos en `src/app/_components/`: `SeasonStatsTable` y `ScrollRegion` viven junto a la página de estadísticas, y el marcador y la lista de goles dentro de `FamilyCalendar`. Además del diseño: la marca «Archivado» en la tabla del entrenador, «Números» como última columna, el estado vacío sin tabla, el marcador de dos filas en lugar de una línea de texto, las etiquetas «Dorsal» y «Dorsales» y el degradado del borde derecho. | Salieron de las dos revisiones con el MCP de Playwright (sección del paso 5.2) y de la petición del usuario de no mostrar una tabla de ceros. Reutilizan `LinkButton`, `FormMessage` y los tokens existentes, sin tokens nuevos. |
