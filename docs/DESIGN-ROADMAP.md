# Hoja de ruta de diseño

Pasos de diseño `D.n` de la Fase D de `docs/ROADMAP.md`. Aquí se anota el progreso visual y sus desviaciones.

**Rama:** `feature-d-design`

> **Dependencia.** D.1 y D.2 tienen que estar terminados antes de la primera interfaz (paso 1.6).

**Estados:** `[ ]` pendiente · `[~]` en curso · `[x]` hecho · `[-]` descartado

**Plantilla de paso.** La misma que en `docs/ROADMAP.md`: Objetivo · Cambio SDD · Entregables · Depende de · Revisar · Prompt de arranque · Notas.

## Principios

- **Primero el móvil y a pie de campo.** Se usa de pie, con una mano, a pleno sol y con prisa: botones grandes, alto contraste y acciones clave a un toque.
- **El tiempo de cada jugador se lee de un vistazo.** Los colores de «menos minutos» no dependen solo del color (también orden o texto).
- **Skills.** `impeccable` (dirección y sistema), `mobile-native` (sensación nativa y PWA), `apple-design` (gestos y movimiento), `animate` y `emil-design-eng` (pulido).
- **Comprobación visual.** Cada cambio visual se revisa con el MCP de Playwright, en tema claro y oscuro y en anchos de móvil (390 px) y escritorio (1440 px), con capturas como evidencia.

---

## [~] D.1 · Dirección visual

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
- Pendiente para el paso 1.8: el umbral de «necesita minutos» (provisional: 40 % del reparto justo, mínimo 2') y si el cambio admite arrastrar o pulsación larga.
- Pendiente de la revisión del usuario: abrir la referencia en el móvil a pleno sol y confirmar la dirección en `DESIGN.md`.

---

## [ ] D.2 · Sistema de diseño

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

---

# Registro de desviaciones

| Fecha | Paso | Qué cambió | Por qué |
|---|---|---|---|
| 2026-12-09 | D.1 | La pantalla de referencia es un prototipo interactivo (reloj, cambios, goles, deshacer y acta), no una maqueta estática. Además de los entregables pedidos, añade una tabla de minutos y el acta del partido (bajo el campo en el móvil y en columna lateral en escritorio). | El usuario eligió una referencia interactiva para probar el pulgar a pie de campo. La tabla y el acta muestran el modelo de eventos (D-11). |
| 2026-12-09 | D.1 | Las comprobaciones de 390 px se hicieron con una ventana de 405 px, porque el navegador de escritorio de Playwright reserva 15 px para la barra de desplazamiento. También se comprobó que no hay desbordamiento a 360 px. | Así el contenido mide 390 px, como en un móvil, donde la barra de desplazamiento no ocupa sitio. |
| 2026-12-09 | D.1 | `PRODUCT.md` y `DESIGN.md` mantienen los encabezados del esquema de `impeccable` en inglés, con el contenido en español. | La herramienta lee esos encabezados. Es una excepción acotada a D-02. |
