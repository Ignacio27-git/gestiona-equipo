@AGENTS.md

# Gestiona Equipo — guía para Claude Code

App web instalable (PWA, primero el móvil) para entrenadores de fútbol: controla los minutos que juega cada jugador para repartirlos de forma equilibrada, lleva el marcador y los goles, y genera al final del partido un informe de minutos para el club. Uso cerrado dentro de un club; equipo de origen: Benjamín, fútbol 7, 4ª Andaluza Grupo 4 (RFAF, delegación de Granada).

## Antes de empezar

1. Leer `docs/ROADMAP.md` (paso actual y «Cómo trabajamos»), `docs/ARCHITECTURE.md` y `docs/DECISIONS.md`.
2. Un paso por sesión, con su ciclo SDD completo.

## Stack

Next.js 16 (App Router) + React 19 + TypeScript estricto + Tailwind 4 · pnpm · Node 22 · Supabase (Postgres, Auth, RLS, migraciones en el repositorio; región UE) · PWA con IndexedDB (p. ej., Dexie) · Vercel (funciones en región UE). Herramientas: ESLint, Vitest + Testing Library, Playwright (y su MCP) y las skills de diseño (D-03).

## Reglas no negociables

1. Cada paso de código es un ciclo SDD (`/gentle-sdd-new <cambio>`) con Strict TDD en cuanto exista el runner de tests (paso 0.2). Artefactos SDD solo en Engram. Preflight por defecto en «Cómo trabajamos» de `docs/ROADMAP.md` (D-01).
2. Idioma: documentación en español; código, identificadores, nombres de archivo, artefactos SDD y commits en inglés (D-02).
3. Git:
   - Una rama ASCII `feature-N-nombre` por fase, declarada bajo el título de cada fase.
   - Un PR por fase y, como mucho, un PR `-closeout` adicional.
   - Commits convencionales en inglés con ámbito; los de documentación, como `docs(roadmap): ...` o `docs(decisions): ...`.
   - Sin atribución a IA. El `push` lo hace el usuario.
4. Ante una ambigüedad o una decisión abierta, preguntar antes de decidir.
5. El dominio es TypeScript puro, sin dependencias de React, Next.js, Supabase, IndexedDB ni relojes: los instantes llegan como datos (D-04).
6. El núcleo de gestión no conoce el origen de los datos. Nada de la RFAF sale del adaptador del importador (D-04, D-06).
7. El partido se guarda como eventos que solo se añaden. Una corrección es un evento nuevo; los minutos y el marcador se derivan de los eventos y el reloj se calcula a partir de instantes guardados (D-11).
8. El partido en vivo funciona sin conexión: nunca espera a la red (D-12).
9. Solo el código de servidor habla con la RFAF: bajo demanda, por equipo, sin rastreo, a ritmo bajo y con un User-Agent honesto (D-06).
10. Ninguna clave llega al cliente ni al repositorio: `.env.local` se ignora y `.env.example` solo lleva nombres.
11. Datos de menores: solo los campos imprescindibles, alojamiento en la UE y nada de fotos ni documentos hasta cerrar D-17.
12. Ningún código de `gestorMinutosRFAF` (sin licencia): solo ideas (D-15).
13. Cada paso de `docs/ROADMAP.md` y `docs/DESIGN-ROADMAP.md` tiene su propio **Prompt de arranque** listo para pegar, también los pasos que se añadan más adelante. Si el paso cambia, su prompt se actualiza en el mismo commit.
14. D.1 y D.2 terminados antes de la primera interfaz (paso 1.6). Lo visual usa las skills de diseño y se comprueba con el MCP de Playwright.
15. Al cerrar un paso, el agente indica qué documentos ha actualizado.

## Comandos

| Comando | Estado |
|---|---|
| `pnpm dev` | disponible |
| `pnpm build` | disponible |
| `pnpm lint` | disponible |
| `pnpm typecheck` | disponible |
| `pnpm test` | disponible |
| `pnpm test:e2e` | disponible |
| `pnpm test:smoke` | disponible (solo las pruebas `@smoke`; con `BASE_URL` apunta a una URL desplegada) |
| `pnpm db:start` / `pnpm db:stop` | disponible (requiere Docker) |
| `pnpm db:reset` / `pnpm db:status` | disponible (requiere Docker) |
| `pnpm test:db` | disponible (pruebas pgTAP de la base; requiere Docker y una base recién reiniciada con `pnpm db:reset`; lo ejecuta la CI) |
| `pnpm test:integration` | disponible (pruebas de integración contra el Supabase local; requiere Docker) |

## Registro obligatorio

Al terminar cada tarea, actualizar el documento que corresponda y decir cuáles se han actualizado:

| Tipo de trabajo | Documento a actualizar |
|---|---|
| Progreso del paso, notas, desviaciones del plan | `docs/ROADMAP.md` (campo Notas del paso y registro de desviaciones) |
| Decisión de arquitectura, de stack o de producto | `docs/DECISIONS.md` |
| Cambio visual o de diseño | `docs/DESIGN-ROADMAP.md` (y su registro de desviaciones) |
| Cambio estructural (capas, carpetas, acceso a servicios) | `docs/ARCHITECTURE.md` |
| Lección aprendida de un prompt (opcional) | `docs/PROMPTS.md` |

Lo que el agente hizo mal sin darse cuenta lo anotan las personas tras la revisión.

## Documentos

- [`docs/ROADMAP.md`](docs/ROADMAP.md): método, fases, pasos y registro de desviaciones.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): capas, flujo del partido, sincronización e importación.
- [`docs/DECISIONS.md`](docs/DECISIONS.md): decisiones tomadas y abiertas.
- [`docs/DESIGN-ROADMAP.md`](docs/DESIGN-ROADMAP.md): plan de diseño (pasos `D.n`).
- [`docs/PROMPTS.md`](docs/PROMPTS.md): opcional, solo lecciones aprendidas de prompts.
- [`docs/PRUEBAS-MANUALES.md`](docs/PRUEBAS-MANUALES.md): pruebas manuales con la app real, con su estado y comentarios.
