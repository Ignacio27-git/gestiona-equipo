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

## [ ] D.1 · Dirección visual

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
