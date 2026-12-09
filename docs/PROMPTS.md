# Registro de prompts

Documento opcional: solo lecciones aprendidas de prompts que funcionaron o enseñaron algo. Los prompts de arranque de cada paso viven en `docs/ROADMAP.md` y `docs/DESIGN-ROADMAP.md`.

## Formato de entrada

```markdown
### AAAA-MM-DD · Paso X.Y · título breve

**Prompt:** texto o resumen del prompt.

**Resultado:** qué produjo.

**Lección:** qué se aprendió o qué ajustar la próxima vez.
```

## Entradas

### 2026-12-03 · Paso 0.1 · nuevo proyecto con el mismo método

**Prompt:** Empezar el proyecto como los anteriores: SDD, Strict TDD, Engram y documentación en `docs/`.

**Resultado:** Método fijado en D-01 y en «Cómo trabajamos» del ROADMAP.

**Lección:** Reutilizar la estructura de documentos acelera el arranque; el contenido se escribe desde cero.

### 2026-12-03 · Paso 0.1 · descripción del producto y del equipo

**Prompt:** App para controlar los minutos de cada jugador, el marcador y los goles, con informe para el club; equipo Benjamín de fútbol 7 de la RFAF (Granada), compartida con otros equipos del club.

**Resultado:** D-05 y D-08 a D-14.

**Lección:** Los detalles finos (dorsal por equipación, reentrada, cambios olvidados) salieron preguntando caso a caso.

### 2026-12-03 · Paso 0.1 · investigación de la RFAF

**Prompt:** Investigar cómo obtener plantilla y calendario de la web de la RFAF.

**Resultado:** D-06: importador de servidor con riesgo legal aceptado y mitigaciones; D-15: la referencia `gestorMinutosRFAF` solo aporta ideas.

**Lección:** Revisar `robots.txt`, aviso legal y licencias antes de elegir una fuente o reutilizar código.

### 2026-12-03 · Paso 0.1 · documentos de planificación

**Prompt:** Escribir los documentos base con el formato de los proyectos anteriores.

**Resultado:** `CLAUDE.md` y los documentos de `docs/` (este paso).

**Lección:** Pendiente de la revisión de las personas.
