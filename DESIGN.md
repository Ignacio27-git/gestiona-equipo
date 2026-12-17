---
name: Gestiona Equipo
description: Pizarra táctica magnética para repartir minutos desde la banda.
colors:
  board: "#f5f8fb"
  board-2: "#e2e9f1"
  ink: "#0d1421"
  ink-2: "#46546a"
  line: "#c6d0dc"
  line-strong: "#707e94"
  edge: "#ffffff"
  felt: "#10853a"
  felt-2: "#0d7632"
  felt-line: "rgba(255,255,255,.7)"
  on-felt: "#ffffff"
  magnet: "#d7192a"
  magnet-gk: "#1b4fd6"
  on-magnet: "#ffffff"
  marker: "#ffd21f"
  on-marker: "#0d1421"
  primary: "#0d1421"
  on-primary: "#f5f8fb"
  focus: "#1b4fd6"
  board-dark: "#0d1626"
  board-2-dark: "#162238"
  ink-dark: "#eef3fa"
  ink-2-dark: "#a8b5c9"
  line-dark: "#28374f"
  line-strong-dark: "#6d7f9b"
  edge-dark: "#2c3d59"
  felt-dark: "#0f7031"
  felt-2-dark: "#0c612a"
  felt-line-dark: "rgba(255,255,255,.55)"
  primary-dark: "#eef3fa"
  on-primary-dark: "#0d1626"
  focus-dark: "#8fb4ff"
typography:
  display:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "76px"
    fontWeight: 850
    lineHeight: 0.9
    letterSpacing: "-0.02em"
    fontFeature: "\"tnum\""
    fontVariation: "\"wdth\" 72"
  headline:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "-0.01em"
    fontFeature: "\"tnum\""
    fontVariation: "\"wdth\" 70"
  magnet-number:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 900
    lineHeight: 0.95
    fontFeature: "\"tnum\""
    fontVariation: "\"wdth\" 75"
  magnet-minutes:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 800
    lineHeight: 1
    fontFeature: "\"tnum\""
  title:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 800
    letterSpacing: "0.04em"
    fontVariation: "\"wdth\" 85"
  action:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 800
    letterSpacing: "0.02em"
    fontVariation: "\"wdth\" 80"
  body:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.35
    fontFeature: "\"tnum\""
  name:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 650
    lineHeight: 1.1
  label:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    letterSpacing: "0.06em"
rounded:
  badge: "4px"
  sm: "8px"
  md: "10px"
  lg: "12px"
  sheet: "16px"
  pill: "11px"
  magnet: "50%"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  magnet:
    backgroundColor: "{colors.magnet}"
    textColor: "{colors.on-magnet}"
    rounded: "{rounded.magnet}"
    size: "64px"
  magnet-gk:
    backgroundColor: "{colors.magnet-gk}"
    textColor: "{colors.on-magnet}"
    rounded: "{rounded.magnet}"
    size: "64px"
  magnet-bench:
    backgroundColor: "{colors.board}"
    textColor: "{colors.ink}"
    rounded: "{rounded.magnet}"
    size: "56px"
  delta-badge:
    backgroundColor: "{colors.board}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "22px"
    padding: "0 5px"
  delta-badge-owed:
    backgroundColor: "{colors.marker}"
    textColor: "{colors.on-marker}"
    rounded: "{rounded.pill}"
    height: "22px"
    padding: "0 5px"
  action-goal:
    backgroundColor: "{colors.magnet}"
    textColor: "{colors.on-magnet}"
    typography: "{typography.action}"
    rounded: "{rounded.lg}"
    height: "64px"
  action-opp:
    backgroundColor: "{colors.board}"
    textColor: "{colors.ink}"
    typography: "{typography.action}"
    rounded: "{rounded.lg}"
    height: "64px"
  action-sub:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.action}"
    rounded: "{rounded.lg}"
    height: "64px"
  action-pressed:
    backgroundColor: "{colors.board-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "64px"
  clock-button:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.magnet}"
    size: "64px"
  clock-button-paused:
    backgroundColor: "{colors.magnet}"
    textColor: "{colors.on-magnet}"
    rounded: "{rounded.magnet}"
    size: "64px"
  clock-button-secondary:
    backgroundColor: "{colors.board-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.magnet}"
    size: "48px"
  hint:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    height: "44px"
    padding: "0 12px"
  toast:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    padding: "6px 6px 6px 14px"
  sheet:
    backgroundColor: "{colors.board}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "16px"
  pick-option:
    backgroundColor: "{colors.board}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "56px"
    padding: "0 12px"
---

<!-- Los encabezados siguen el esquema de la skill `impeccable` (en inglés, porque la herramienta los lee); el contenido está en español (D-02). Los nombres de tokens e identificadores CSS se quedan en inglés. -->

# Design System: Gestiona Equipo

> **Estado.** El paso D.3 sustituyó los valores de color por la paleta deportiva «Estadio» (D-42) sin cambiar nombres de tokens, tipografía ni disposición; el resto de este párrafo describe el sistema que D.2 construyó. El paso D.2 convirtió estos tokens en el sistema de diseño real: viven en `src/app/globals.css` (variables CSS de `:root`, tema claro y oscuro, expuestas a Tailwind con `@theme inline`) y los componentes base están en `src/app/_components/`. El contraste AA lo vigila un test de Vitest (`src/app/globals.contrast.test.ts`) que lee este documento y `globals.css`. La referencia `docs/design/reference.html` queda como prototipo histórico de D.1: **ya no manda**; si la aplicación y este documento discrepan, se corrige este documento o el código, nunca se vuelve a la referencia. El muestrario público `/muestrario` enseña todos los componentes en ambos temas.

## Overview

**Creative North Star: "La pizarra táctica"**

El partido en vivo es una pizarra táctica magnética: los jugadores son imanes que pasan del banquillo al campo con un toque. Fondo de pizarra esmaltada blanca, una zona de fieltro verde que ocupa el centro de la pantalla, imanes rojos (el portero en azul), tinta de rotulador negro para las cifras y amarillo fosforito reservado solo para «necesita minutos». Una sola tipografía variable (Archivo) recorre todos los anchos, siempre con cifras tabulares. El tema oscuro es la misma pizarra de noche: azul marino nocturno en lugar de gris verdoso, fieltro más profundo, los mismos imanes.

**Por qué esta dirección.** La escena es una banda soleada: el entrenador lee de pie, con una mano y a pleno sol, quién juega, cuánto lleva y a quién le faltan minutos. Una pizarra es un objeto que ya conoce y que se lee a distancia; el imán hace visible el gesto del cambio (tocar un imán del banquillo, tocar uno del campo, intercambian sitio con un movimiento físico corto). Por eso el tema claro es el predeterminado; el oscuro existe para partidos al atardecer o con focos. La dirección rechaza el estándar de la categoría: listas de tarjetas oscuras con barras de progreso en lima.

Densidad alta pero jerárquica: el reloj es el elemento más grande de la pantalla, el marcador va en la misma franja, el campo con los siete imanes manda en el centro y el banquillo, ordenado por quien menos lleva, queda justo encima de la barra del pulgar (Gol, Gol rival, Cambio).

**Key Characteristics:**
- Pizarra clara por defecto, fieltro verde como zona dominante, imanes con sombra física.
- Archivo variable con anchos estrechos (70–85 %) para cifras y rótulos, cifras tabulares en todo.
- Minutos jugados como dato principal y diferencia con el reparto justo como dato secundario, siempre en minutos enteros mostrados.
- Amarillo fosforito exclusivo para «necesita minutos», nunca solo: anillo discontinuo, orden y cifra lo acompañan.
- Objetivos táctiles grandes (44 px mínimo, 64 px en acciones del partido; los imanes compactos del campo denso y estrecho, 44 px).

## Colors

Pizarra esmaltada de blanco azulado y fieltro verde de césped como neutros de materia, rojo imán como único acento de acción, azul para el portero y amarillo de rotulador como señal reservada.

### Primary
- **Rojo imán** (`magnet`): el jugador de campo y la acción de marcar. Relleno de los imanes en el campo, aro interior de los imanes del banquillo, botón «Gol» y botón de reloj en pausa (la pausa es un estado que debe saltar a la vista).
- **Tinta de rotulador** (`primary` / `ink`): cifras, textos y superficies de mando (botón de reloj en marcha, «Cambio», aviso de cambio, aviso con «Deshacer»). Tinta azul marino casi negra; en oscuro se invierte a tiza azulada (`primary-dark`).

### Secondary
- **Azul portero** (`magnet-gk`): solo el imán del portero (relleno en el campo, aro en el banquillo). Comparte valor con el foco en claro (`focus`), pero son papeles distintos.

### Tertiary
- **Amarillo fosforito** (`marker`, texto `on-marker`): única marca de «necesita minutos». Anillo alrededor del imán y fondo de la insignia de diferencia; en la tabla, fondo de la cifra de diferencia.

### Neutral
- **Pizarra esmaltada** (`board`): fondo de la página, de la barra del pulgar, del panel inferior y de las insignias de diferencia. Oscuro: `board-dark`.
- **Pizarra en sombra** (`board-2`): bandeja del banquillo, botón secundario del reloj, «Cancelar» y pulsado de opciones. Oscuro: `board-2-dark`.
- **Tinta secundaria** (`ink-2`): equipo rival, periodo, subtítulos y cabeceras de tabla. Oscuro: `ink-2-dark`.
- **Raya de pizarra** (`line`): separadores de filas y marco del campo; decorativa, no marca controles. Oscuro: `line-dark`.
- **Raya de control** (`line-strong`, claro `#707e94`, oscuro `#6d7f9b`): contorno de opciones, selector de tema y campos; también la raya lateral de los avisos. Llega a 3:1 contra `board` y `board-2` en ambos temas (3,86 y 3,36 en claro; 4,45 y 3,91 en oscuro), que `line` (1,5:1) no alcanzaba.
- **Canto** (`edge`): marco blanco de 4 px alrededor del campo, como el borde de la pizarra. Oscuro: `edge-dark`.
- **Fieltro** (`felt`, `felt-2` como segundo tono, texto `on-felt`): el campo. Las líneas del terreno usan `felt-line` (blanco translúcido). Oscuro: `felt-dark`, `felt-2-dark`, `felt-line-dark`.

### Tema oscuro
El tema oscuro cambia la materia, no los objetos: pizarra, tinta, rayas, canto, fieltro, superficies de mando y foco tienen variante `-dark`; `magnet`, `magnet-gk`, `on-magnet`, `marker`, `on-marker` y `on-felt` no cambian. Se activa con `prefers-color-scheme: dark` salvo que se fije el tema claro, o con `data-theme="dark"`; `[data-theme]` funciona en cualquier elemento, no solo en `html` (el muestrario lo pone en un contenedor). El selector de tema recorre automático, claro y oscuro y no guarda la elección (se decidirá en el paso de ajustes). Además de los colores, cambian las sombras (`--shadow`, `--lift`). El fondo oscuro es un azul marino de noche (`board-dark`, `#0d1626`), no el gris verdoso de D.2.

### Named Rules
**The Highlighter Rule.** El amarillo `marker` significa «necesita minutos» y nada más. Nunca decora, nunca marca selección, nunca avisa de otra cosa: ni avisos, ni errores, ni insignias de otro tipo (los avisos usan la raya `line-strong` y texto de tinta; «Dorsal repetido» va con contorno de tinta), y nunca aparece sin una señal que no sea de color: anillo discontinuo alrededor del imán, posición en el orden (quien menos lleva, primero) y la diferencia escrita en cifras.

**The Same Magnets Rule.** Los imanes son objetos, no superficie: rojo, azul y amarillo mantienen el mismo valor en claro y en oscuro.

**The One Accent Rule.** El rojo imán es el único color de acción. Una acción que no sea marcar o una pausa del reloj usa la tinta (`primary`) o un contorno de tinta.

## Typography

**Display Font:** Archivo variable, autoalojada (`docs/design/fonts/`, pesos 100–900, ancho 62–125 %, SIL OFL), con `system-ui, sans-serif` de reserva.
**Body Font:** Archivo (la misma familia).

**Character:** Una sola grotesca que se estrecha para las cifras grandes y los rótulos y se abre para el texto corrido: aspecto de cartel deportivo y de rotulador sobre pizarra, sin mezclar familias.

### Hierarchy
- **Display** (850, 76 px; 64 px por debajo de 390 px; 112 px en escritorio; ancho 72 %, interlineado 0,9): el reloj de juego. Siempre el elemento más grande de la pantalla.
- **Headline** (900, 44 px; 64 px en escritorio; ancho 70 %): los goles del marcador.
- **Magnet number** (900, 28 px; 24 px en banquillo; ancho 75 %): el dorsal dentro del imán.
- **Magnet minutes** (800, 19 px): los minutos jugados dentro del imán.
- **Title** (800, 17 px; 15 px en el banquillo; ancho 85 %, mayúsculas, espaciado 0,04em): títulos de bloque (Banquillo, Minutos, Acta del partido). Los nombres de equipo usan 700, 15 px (19 px en escritorio), ancho 80 %, mayúsculas.
- **Action** (800, 19 px, ancho 80 %, mayúsculas, espaciado 0,02em): rótulos de la barra del pulgar.
- **Body** (400, 16 px, interlineado 1,35): texto general, filas de tabla y acta.
- **Name** (650, 13 px): nombre bajo el imán, recortado con puntos suspensivos.
- **Label** (700, 12 px, mayúsculas, espaciado 0,06em): cabeceras de tabla y estado (Campo, Banquillo).

### Named Rules
**The Tabular Rule.** Todo el documento usa cifras tabulares (`font-variant-numeric: tabular-nums`) para que el reloj y los minutos no bailen al cambiar.

**The Narrow Figures Rule.** Las cifras de mando (reloj, goles, dorsales) se estrechan con el eje de ancho (70–75 %) en lugar de bajar de tamaño; el ancho libera sitio, el tamaño mantiene la lectura a pleno sol.

## Contraste

Medido con WCAG 2.x por `src/app/_design/contrast-pairs.ts` (la lista de pares) y comprobado en los dos temas por `src/app/globals.contrast.test.ts`. Texto normal ≥ 4,5:1; texto grande y elementos no textuales (iconos, contornos de control, foco, marcas de estado) ≥ 3:1. Si un cambio de token baja un par del umbral, el test falla y nombra el par, el tema y la razón.

| Par | Umbral | Claro | Oscuro |
|---|---|---|---|
| `ink` sobre `board` | 4,5 | 17,30 | 16,24 |
| `ink` sobre `board-2` | 4,5 | 15,06 | 14,27 |
| `ink-2` sobre `board` | 4,5 | 7,20 | 8,72 |
| `ink-2` sobre `board-2` | 4,5 | 6,27 | 7,66 |
| `on-primary` sobre `primary` | 4,5 | 17,30 | 16,24 |
| `on-felt` sobre `felt` / `felt-2` | 4,5 | 4,73 / 5,75 | 6,21 / 7,61 |
| `on-magnet` sobre `magnet` | 4,5 | 5,17 | 5,17 |
| `on-magnet` sobre `magnet-gk` | 4,5 | 6,70 | 6,70 |
| `on-marker` sobre `marker` | 4,5 | 12,72 | 12,72 |
| Minutos del imán como texto grande | 3 | 5,17 / 6,70 | 5,17 / 6,70 |
| Foco `focus` sobre `board` / `board-2` | 3 | 6,28 / 5,47 | 8,74 / 7,68 |
| Foco blanco sobre `felt` / `felt-2` | 3 | 4,73 / 5,75 | 6,21 / 7,61 |
| Foco blanco sobre `magnet` / `magnet-gk` | 3 | 5,17 / 6,70 | 5,17 / 6,70 |
| `line-strong` sobre `board` / `board-2` | 3 | 3,86 / 3,36 | 4,45 / 3,91 |
| `ink` sobre `board` / `board-2` (iconos, doble anillo, contorno de «Dorsal repetido») | 3 | 17,30 / 15,06 | 16,24 / 14,27 |
| `marker` sobre `felt` (anillo de «necesita minutos») | 3 | 3,26 | 4,28 |
| `on-felt` sobre `felt` (contorno discontinuo) | 3 | 4,73 | 6,21 |

Fuera de la lista, a propósito: el aro azul de los imanes del banquillo en oscuro (2,70; el rojo llega a 3,50), que es una señal de apoyo (véase «Imán»).

## Layout

Primero el móvil (390 px). Una columna: franja del partido (reloj con periodo y botones de reloj, marcador en la misma franja), pizarra (campo y bajo él la bandeja del banquillo), y por debajo del pliegue la tabla de minutos y el acta. La barra del pulgar es fija abajo, con tres botones en proporción 1 : 1 : 1,25 («Cambio» es el más ancho) y respeta `safe-area-inset-bottom`; la franja superior respeta `safe-area-inset-top`.

Márgenes laterales de 16 px en la franja y el panel inferior, 12 px alrededor de la pizarra. El ritmo de espaciado usa 4, 8, 12, 16 y 24 px. El campo coloca a los jugadores por líneas de formación (portero abajo, ataque arriba) repartidas con espacio uniforme; el banquillo es una sola fila sin saltos de línea.

Por debajo de 390 px el reloj baja a 64 px y los botones redondos a 56 y 44 px. En pantallas bajas por debajo de 1024 px de ancho (alto máximo 900 px) el campo se compacta: imanes de 58 px con dorsal de 26 px, 8 px entre líneas y el contorno de «necesita minutos» separado 4 px en lugar de 6 px, para que campo, banquillo y barra del pulgar quepan en la primera vista. Desde 1024 px: dos columnas (pizarra de 560 px y panel lateral con minutos y acta), contenedor máximo de 1240 px, franja del partido a todo el ancho cerrada por una raya de tinta de 3 px, y la barra del pulgar se ancla bajo la columna de la pizarra con esquinas superiores redondeadas.

## Elevation & Depth

Profundidad física y corta: los imanes y los botones redondos proyectan una sombra pequeña porque son objetos sobre la pizarra; las superficies (pizarra, bandeja, tabla) son planas. Un imán seleccionado se levanta (sube 3 px y gana una sombra más larga). El tema oscuro oscurece las sombras en lugar de quitarlas.

### Shadow Vocabulary
- **Imán apoyado** (`box-shadow: 0 2px 4px rgba(8,16,32,.32)`; oscuro `rgba(0,0,0,.6)`): imanes, botón de reloj principal, insignias de diferencia.
- **Imán levantado** (`box-shadow: 0 10px 18px rgba(8,16,32,.32)`; oscuro `rgba(0,0,0,.6)`): imán seleccionado y aviso con «Deshacer».
- **Marco de la pizarra** (`box-shadow: 0 0 0 4px edge, 0 0 0 5px line, inset 0 0 0 3px felt-line`): el contorno del campo; no es elevación, es el canto de la pizarra.

### Named Rules
**The Objects Cast Shadows Rule.** Solo lo que se coge con la mano (imanes, botones redondos, insignias, el aviso flotante) tiene sombra. Las superficies no.

## Shapes

**Campo por formación (D.4, D-44).** Con formación, cada imán se coloca en el hueco que le toca por sus coordenadas (`x` de izquierda a derecha, `y` con la portería propia en 1), en un campo de proporción 4:5 y 560 px como máximo. El portero va en y 0,94. En un campo estrecho (el ancho de los huecos, 479 px o menos, medido con una consulta de contenedor y no con el ancho de la pantalla) las filas de 5 o 6 jugadores se dibujan como dos subfilas alineadas en las mismas columnas (6 como 3 + 3 en x 0,17, 0,5 y 0,83, apilando cada pareja de izquierda a derecha en una columna, con el de la izquierda delante; 5 como 3 delante en las columnas y 2 detrás, centrados entre columnas) y las franjas se reparten por igual desde y 0,08 (la franja más adelantada) hasta el portero. Es solo disposición: el catálogo no cambia.

Los imanes y los botones de reloj son círculos perfectos. El resto son rectángulos de esquina suave: 10 px para el campo, la bandeja y las opciones; 12 px para los botones de la barra del pulgar; 8 px para el aviso de cambio y los botones internos; 16 px solo en las esquinas superiores de la hoja inferior; 4 px para la cifra marcada en la tabla. La insignia de diferencia es una píldora (radio 11 px sobre 22 px de alto). Los contornos se dibujan con sombras interiores de 2–3 px, no con bordes. El campo lleva sus marcas de terreno (línea central, círculo central, áreas) con líneas de 2 px de `felt-line`.

## Components

### Imán (signature)
Un botón con forma de imán: círculo con dorsal y minutos, nombre debajo e insignia de diferencia en la esquina superior derecha.
- **Campo:** relleno `magnet` (portero `magnet-gk` y marca «PT»), 64 px (58 px en pantallas bajas, 68 px en escritorio), texto `on-magnet`, sombra de imán apoyado; el nombre en `on-felt`.
- **Banquillo:** relleno `board`, texto `ink`, aro interior de 3 px en `magnet` (portero `magnet-gk`), 56 px; nombre en `ink`. En el tema oscuro el aro azul queda por debajo de 3:1 (2,70; el rojo llega a 3,50): es solo una señal de apoyo; el dorsal, el rótulo accesible, el título del banquillo y la marca «PT» identifican al jugador y al portero.
- **Marca «PT»:** el portero lleva siempre el texto «PT» en una etiqueta sobre el imán (campo y banquillo) y en la tabla de minutos; el azul no es la única señal.
- **Minutos:** blanco sobre `magnet` da 5,17:1 y sobre `magnet-gk` 6,70:1. A 19 px y peso 800 son texto grande WCAG (≥ 18,66 px en negrita), donde el AAA exige 4,5:1, así que se cumple; el AAA de texto normal (7:1) no. Un test bloquea `type-magnet-minutes` en ≥ 19 px y peso ≥ 700.
- **Necesita minutos:** anillo de 4 px en `marker` más un contorno discontinuo de 3 px separado 6 px (`on-felt` en el campo, `ink` en el banquillo); la insignia pasa a `marker`.
- **Seleccionado:** sube 3 px, doble anillo (pizarra y tinta) y sombra de imán levantado. Mientras hay un imán del banquillo seleccionado, los imanes del campo laten suavemente (escala 1,04, 1 s, alterno) para pedir el segundo toque.
- **Cambio:** los imanes intercambian sitio con un deslizamiento FLIP de 220 ms (`cubic-bezier(.2,.9,.3,1)`).
- **Compacto (campo denso y estrecho, D-44):** enmienda la regla de 64 px para las acciones del partido. En un campo estrecho (ancho de huecos de 479 px o menos) con formación densa (alguna fila de 4 o más jugadores, o cuatro filas, es decir toda F11), el imán del campo es un disco de 44 px (el mínimo táctil) en una caja de 48 px, con dorsal de 20 px, minutos de 13 px y nombre de 11 px. La insignia de diferencia va al lado del disco, sin tapar el dorsal; el anillo de «necesita minutos» se separa 3 px. En un campo ancho (por ejemplo F11 a 1440 px) se usa el imán normal. Los imanes de las subfilas también son compactos: los normales no caben (franjas de unos 67 px frente a 84 px). Se activa con `data-density="dense"` y la consulta de contenedor; no hay tokens de tipografía compactos aparte.
- **Candidato:** con un imán del campo seleccionado para intercambiar, los otros jugadores del campo laten (escala 1,06, 1,2 s, solo transformación y sin color) para pedir el segundo toque. Se apaga con movimiento reducido.

### Hueco libre
Anillo discontinuo de 2 px en `felt-line` (56 px; 44 px en un campo denso y estrecho) con el rol en texto `on-felt`: POR, DEF, MED o DEL (12 px, peso 700). Solo los huecos libres llevan el rol; un imán ocupado no lo muestra. Para lectores de pantalla: «Puesto libre: defensa». No es un objetivo táctil y no captura el desplazamiento de la página; moverle un jugador queda para el paso 2.3.

### Barra de intercambio
Banda en `primary` bajo el campo, como el aviso de cambio. Grupo «Confirmar el intercambio» con «X ↔ Y» (la flecha es decorativa; para lectores de pantalla, «intercambia con»), «Cancelar» subrayado e «Intercambiar» como botón primario con el icono `exchange` (dos flechas opuestas). Al abrirse el foco va a «Intercambiar»; Escape cancela y devuelve el foco al imán seleccionado. Con un solo imán seleccionado no hay barra. Nunca se muestra a la vez que el aviso de cambio: si se toca un imán del banquillo, pasa a «Sale B · Entra …». No usa `marker` (D-42).

### Selector de formación
Un `<select>` nativo de 16 px (evita el zoom de iOS) y 56 px de alto, con las formaciones del formato del partido en el orden del catálogo.

### Insignia de diferencia
Píldora de 22 px de alto con la diferencia frente al reparto justo en minutos enteros (+3, 0, −4; el signo menos es U+2212). Fondo `board`, texto `ink`; en «necesita minutos», fondo `marker`.

### Avisos e insignias neutras
Los avisos (banda con raya lateral de 4 px sobre `board-2`, o solo la raya) usan `line-strong` para la raya y tinta (`ink`) para el texto: el significado lo llevan el texto y la estructura, nunca el amarillo. La insignia «Dorsal repetido» de la plantilla no lleva relleno: texto de tinta y contorno interior de 1,5 px de tinta (sombra interior, para que no cambie de tamaño). Un test (`src/app/marker-exclusivity.test.ts`) impide que `marker` aparezca fuera de los componentes de «necesita minutos».

### Barra del pulgar
- **Gol:** relleno `magnet`, icono de balón.
- **Gol rival:** contorno de tinta de 2 px sin relleno.
- **Cambio:** relleno `primary`, icono de intercambio. El rótulo es siempre «Cambio». Armado (`aria-pressed="true"`): pasa a `board-2` con contorno de tinta de 3 px; un segundo toque cancela el cambio. El aviso de cambio ofrece además su propio «Cancelar».
- 64 px de alto, radio 12 px, 6 px entre icono y rótulo, 6 px de relleno lateral; al pulsar, escala 0,97 en 100 ms.

### Botones del reloj
Círculo de 64 px en `primary` para pausar/reanudar; en pausa pasa a `magnet`. Botón secundario de 48 px en `board-2` para terminar el periodo.

### Aviso de cambio y aviso con deshacer
- **Aviso de cambio:** banda de 44 px en `primary` bajo el campo con la instrucción («Toca quién entra desde el banquillo») y «Cancelar» subrayado.
- **Aviso con deshacer:** banda flotante en `primary` sobre la barra del pulgar, sombra de imán levantado, botón «Deshacer» en `board`; aparece subiendo 12 px en 180 ms y se oculta a los 6 s.

### Hoja inferior (elegir goleador)
Diálogo anclado abajo, máximo 520 px, radio 16 px arriba, fondo `board`, velo `rgba(5,10,6,.55)`. Opciones en rejilla de dos columnas, 56 px de alto, contorno de raya de 2 px, dorsal en cifra estrecha. «Cancelar» a todo el ancho en `board-2`.

### Tabla de minutos y acta
Filas de 44 px separadas por raya de 1 px, ordenadas por quien menos lleva. Columnas: dorsal (cifra estrecha), jugador con estado en etiqueta, minutos y diferencia. En «necesita minutos», la diferencia va sobre `marker` con contorno discontinuo de tinta. El acta es una lista inversa con minuto y texto; las correcciones van en `ink-2`.

### Foco
Contorno de 3 px en `focus` separado 3 px en todos los controles. Dentro del campo (`.pitch` y los imanes del campo) el anillo es blanco (`on-felt`): el azul de `focus` mide 1:1 contra el fieltro claro. Blanco da 4,73:1 sobre `felt` y 5,17:1 sobre `magnet` (claro) y 6,21:1 sobre `felt` (oscuro).

## Do's and Don'ts

### Do:
- **Do** mostrar minutos jugados y diferencia en minutos enteros mostrados. El reparto justo es tiempo transcurrido × jugadores en el campo ÷ plantilla.
- **Do** acompañar siempre el amarillo `marker` con el anillo discontinuo, el orden (quien menos lleva, primero) y la cifra de diferencia. El umbral de «necesita minutos» (40 % del reparto justo, mínimo 2') es provisional y se decide en el paso 1.8.
- **Do** mantener el reloj como el elemento más grande de la pantalla en todos los anchos.
- **Do** usar cifras tabulares y el eje de ancho de Archivo para las cifras de mando.
- **Do** dar a todo control táctil al menos 44 px; las acciones del partido, 64 px (salvo los imanes compactos del campo denso y estrecho, que mantienen los 44 px).
- **Do** respetar `prefers-reduced-motion`: sin transiciones ni animaciones.

### Don't:
- **Don't** usar el amarillo `marker` para nada que no sea «necesita minutos»: ni avisos, ni errores, ni insignias de otro tipo.
- **Don't** volver al estándar de la categoría: listas de tarjetas oscuras con barras de progreso o acentos en lima.
- **Don't** cambiar el color de los imanes entre temas ni usar el rojo imán como decoración.
- **Don't** añadir una segunda familia tipográfica.
- **Don't** usar colores, escudo ni elementos de la RFAF o del club en la interfaz.

## Por qué esta paleta

D.3 (paleta «Estadio», D-42) busca un aire más deportivo sin tocar la dirección «pizarra táctica»: pizarra de blanco azulado, tinta azul marino casi negra, fieltro de césped más vivo, rojo imán y azul portero algo más saturados y, en oscuro, un azul marino de noche en lugar del gris verdoso de D.2. El amarillo `marker` se queda en `#ffd21f` y pasa a ser exclusivo de «necesita minutos»: avisos y errores usan raya `line-strong` y tinta, así que cuando aparece el amarillo siempre significa que a alguien le faltan minutos. Los 24 pares de contraste cumplen su umbral en los dos temas (margen mínimo +0,23 en claro y +0,67 en oscuro); el par más justo es `on-felt` sobre `felt` en claro (4,73:1 frente a 4,5). Un test comprueba que los colores de este documento coinciden con `globals.css`.

## Direcciones descartadas

En la ronda de decisión se ofrecieron estas alternativas; el usuario eligió «Pizarra táctica». Cada motivo explica qué resuelve mejor la pizarra para la escena de la banda.

- **«Ficha técnica».** Estética de sorteo y de crónica del lunes de la prensa deportiva. Se descartó porque es un lenguaje de lectura posterior, no de mando en directo: no hace visible el gesto del cambio.
- **«Talonario de cupones».** Billetero de avión, matrices troqueladas y sello de ANULADO. Se descartó porque la metáfora del papel que se arranca encaja con eventos sueltos, no con una plantilla que se lee entera de un vistazo.
- **«Panel de salidas».** Panel de paletas de estación. Se descartó porque convierte los minutos en una lista y aleja la idea de equipo sobre el campo.
- **Estándar de la categoría.** App deportiva oscura de tarjetas con acento lima. Se descartó por genérica y porque una base oscura rinde peor a pleno sol, que es la escena principal.
- **Retadores no elegidos:** plano de metro, atlas estelar, muestrario bitmap y manual de acetatos. Se ofrecieron como alternativas más lejanas y no se eligieron frente a una metáfora que el entrenador ya usa en la banda.
