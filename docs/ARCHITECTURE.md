# Arquitectura

Arquitectura hexagonal: núcleo de gestión puro en el centro, independiente de la fuente de los datos; los adaptadores de importación (entrada manual, RFAF) y de persistencia (Supabase, IndexedDB) quedan fuera. Fuente de verdad del plan: `docs/ROADMAP.md`.

> **Estado (paso 0.3).** Existe el esqueleto Next.js con las cuatro carpetas de capas y las reglas de dependencia comprobadas por ESLint, y el stack local de Supabase con su primera migración (sin tablas de dominio). Todavía no hay lógica de negocio: lo demás de este documento está **planificado** y se confirma (o se corrige) en el paso que lo construye.

## Capas y reglas de dependencia

Las dependencias apuntan hacia dentro. Estas reglas son vinculantes.

| Capa | Contiene | Puede importar | No puede |
|---|---|---|---|
| Dominio | Equipo, formato, reglas de cambios, jugadores, eventos del partido, reloj, minutos, goles | Nada externo | React, Next.js, Supabase, IndexedDB, RFAF, E/S, relojes |
| Aplicación | Casos de uso y puertos (almacén de eventos, repositorios, importador, generador de informes) | Dominio | Adaptadores concretos, UI |
| Infraestructura | Adaptadores: Supabase, IndexedDB, importador RFAF, PDF | Aplicación, Dominio | UI |
| UI | Páginas y componentes de Next.js | Aplicación; tipos del dominio | Adaptadores de servidor, claves secretas |

- El dominio no lee el reloj: recibe los instantes como datos (D-04, D-11). ESLint prohíbe `Date.now()` y `new Date()` sin argumentos en `src/domain/`.
- Ningún tipo de la RFAF sale de su adaptador; el importador entrega modelos del dominio (D-04, D-06).

## Mapa de carpetas (confirmado en los pasos 0.2 y 0.3)

| Ruta | Contenido |
|---|---|
| `src/domain/` | Núcleo de gestión, TypeScript puro |
| `src/domain/shared/` | Utilidades puras compartidas por el dominio: `result.ts` (`Result`, `ok`, `err`), `deep-freeze.ts`, `field-error.ts` (`FieldError`, `FieldPath`, `ErrorCode`: el modelo de errores común, antes en `team/errors.ts`) y `text-fields.ts` (`trimmedOrNull`, `validateId`, `validateName`, `NAME_MAX_LENGTH`) |
| `src/domain/team/` | Equipo, formato de partido y reglas de cambios (paso 1.1, D-31; equipaciones en el paso 1.2, D-32): `kit.ts` (`Kit`, `validateKits`, `addKit`, `renameKit`, `removeKit`), `match-format.ts` (tipos, `FORMAT_BOUNDS`, `validateMatchFormat`), `presets.ts` (F7, F8, F11), `resolve-match-format.ts`, `team.ts` y el punto de entrada `index.ts`; cada archivo con su `*.test.ts`; ya no define los errores (viven en `shared`) |
| `src/domain/player/` | Jugadores, dorsales por equipación e invitados (paso 1.2, D-32): `shirt-number.ts` (`SHIRT_NUMBER_BOUNDS`, `validateShirtNumber`), `player.ts` (`createPlayer`, `renamePlayer`, `setShirtNumber`, `clearShirtNumber`, `pruneKitNumbers`, `removeKitAndPrune`), `guest.ts` (`GuestPlayer`, `createGuest` y operaciones) y `index.ts`; cada archivo con su `*.test.ts`. Depende de `@/domain/team` y `@/domain/shared`; el equipo nunca importa de `player` |
| `src/application/` | Casos de uso y puertos |
| `src/infrastructure/` | Adaptadores: `supabase/`, `local-store/` (IndexedDB), `rfaf/` (solo servidor), `pdf/` |
| `src/app/` | Rutas y UI (App Router) |
| `src/app/globals.css` | Tokens del sistema de diseño (paso D.2, D-30): `@font-face`, variables CSS de tema claro y oscuro con los nombres de `DESIGN.md`, `@theme inline` para Tailwind, utilidades `type-*` y los estilos de `.pitch`, `.action` y `.magnet` |
| `src/app/_components/<nombre>/` | Componentes base presentacionales (reloj, marcador, imán, fila de jugador, botones, insignia, iconos): reciben datos simples por props, sin reloj, sin dominio y sin RFAF; cada uno con su `*.test.tsx` |
| `src/app/_design/` | Herramientas de contraste: `wcag.ts` (ratio WCAG 2.x), `tokens-css.ts` (lee bloques de `globals.css`) y `contrast-pairs.ts` (lista de pares que comprueba `src/app/globals.contrast.test.ts` en los dos temas) |
| `src/app/muestrario/` | Ruta pública `/muestrario` (`noindex`, datos ficticios) que enseña todos los componentes con selector de tema automático, claro u oscuro; `ThemeScope` pone `data-theme` en un contenedor, sin guardar la elección |
| `public/fonts/` | Archivo variable alojada en el propio proyecto (`archivo-latin.woff2`, `archivo-latin-ext.woff2`) y su aviso de licencia OFL; `layout.tsx` precarga solo la latina |
| `supabase/config.toml` | Configuración del stack local (Postgres 17, puertos por defecto, registro público desactivado; D-25) |
| `supabase/migrations/` | Migraciones versionadas `<14 dígitos UTC>_<nombre>.sql`; hoy solo `baseline` (esquema `app_private` y `set_updated_at()`) |
| `tests/e2e/` | Pruebas E2E con Playwright (proyecto móvil de Chromium) |
| `tests/architecture/` | Pruebas de las reglas de capas: ejecutan ESLint sobre código de ejemplo en memoria |
| `PRODUCT.md`, `DESIGN.md` | Contexto de producto y dirección visual (paso D.1, D-29); los leen las skills de diseño |
| `docs/design/` | Pantalla de referencia (`reference.html`), fuentes (`fonts/`) y capturas de verificación (`evidence/`); no forma parte de la aplicación |
| `.impeccable/` | Ficha de superficie de la skill `impeccable` (`surfaces/`) y su sistema de diseño en JSON (`design.json`); las carpetas de trabajo se ignoran solas |
| `tests/infra/` | Pruebas estáticas de la infraestructura local (`.env.example`, `.gitignore`, scripts, `config.toml`, migraciones, secretos): leen archivos, sin Docker ni red |

Los tests unitarios viven junto al código (`*.test.ts(x)`). En el paso 0.2 solo existen `src/app/` y las carpetas vacías (`.gitkeep`) de las tres capas; `supabase/` y `tests/infra/` llegan en el paso 0.3.

## Reglas de importación comprobadas

- Entre carpetas se importa siempre con el alias `@/` (`@/domain/...`). Las rutas relativas con `../` están prohibidas en `src/`; `./` solo sirve dentro de la misma carpeta.
- Las reglas viven en `eslint.config.mjs` y fallan en `pnpm lint`. `tests/architecture/layer-boundaries.test.ts` las prueba con casos permitidos y prohibidos, de modo que quitar una regla hace fallar `pnpm test`.

| Carpeta | Prohibido importar |
|---|---|
| `src/domain/` | `react`, `react-dom`, `next`, SDK de almacenamiento (`@supabase/*`, `dexie`, `idb`), `@/application`, `@/infrastructure`, `@/app`, rutas con `../`; también el reloj (`Date.now()`, `new Date()`) |
| `src/application/` | `react`, `next`, SDK de almacenamiento, `@/infrastructure`, `@/app`, rutas con `../` |
| `src/infrastructure/` | `react`, `react-dom`, `@/app`, rutas con `../` (`next/*` se permite: los adaptadores de servidor usarán `next/headers`) |
| `src/app/` | `@/infrastructure`, rutas con `../`; de `@/domain` solo `import type` |

`src/app/` no puede importar `@/infrastructure`: dónde se ensamblan los adaptadores (raíz de composición) es una decisión abierta (D-23, ver «Abierto»).

## Equipo y formato de partido (paso 1.1)

Todo el código vive en `src/domain/team/` y se usa solo a través de `@/domain/team`.

1. El administrador elige un preset (`getFormatPreset`) o escribe un formato y llama a `createTeam({ id, name, format, kits })`. El formato y las equipaciones (al menos una) son obligatorios: no hay valor por defecto.
2. `createTeam`, `renameTeam` y `changeTeamFormat` devuelven `Result<Team, FieldError[]>`: o el equipo nuevo o todos los errores de campo. Nunca lanzan ni modifican sus argumentos.
3. Para un partido, `resolveMatchFormat(team.format, cambios?)` combina los cambios puntuales con el formato del equipo, valida el resultado con `validateMatchFormat` y devuelve una instantánea congelada. El paso 1.7 la guarda con el partido, así que editar el equipo después no cambia partidos ya creados.

## Jugadores, dorsales e invitados (paso 1.2)

El código vive en `src/domain/player/` (se usa a través de `@/domain/player`) y en `src/domain/team/kit.ts`. La dependencia va en un solo sentido: `player` importa de `team` y de `shared`; `team` no conoce a los jugadores.

1. El equipo guarda sus equipaciones (`Team.kits`: al menos una, sin máximo, con `id` y nombre únicos). `addKit`, `renameKit` y `removeKit` devuelven un equipo nuevo.
2. `createPlayer(team, { id, name, shirtNumbers? })` toma el `teamId` del equipo y valida cada dorsal (entero de 1 a 99, opcional) contra las equipaciones del equipo. Los dorsales son un `Record` de id de equipación a número; una clave ausente significa «sin dorsal». No se comprueba que sean únicos.
3. `setShirtNumber` y `clearShirtNumber` reciben el equipo y rechazan a un jugador de otro equipo (`teamId` / `mismatch`).
4. El equipo no guarda jugadores, así que quitar una equipación es una operación atómica del módulo `player`: `removeKitAndPrune(team, players, kitId)` devuelve el equipo sin la equipación y los jugadores de ese equipo sin su dorsal; los de otros equipos no cambian. Si falla, nada cambia.
5. El invitado (`GuestPlayer`) es otro tipo: lleva `matchId` y un dorsal opcional sin equipación, no tiene equipo ni origen, y ninguna operación cambia su `matchId`. `MatchId` es un alias de `string` hasta el paso 1.7.
6. Todas las operaciones devuelven `Result` con todos los errores de campo y no modifican sus argumentos. Los errores por equipación llevan `kitId` y los de `createTeam` sobre equipaciones llevan `index`.

## Partido en vivo (planificado)

El partido es una secuencia de eventos que solo se añaden (D-11).

1. El entrenador fija la alineación inicial (evento).
2. Inicio, pausa, reanudación y fin de periodo se guardan como eventos con su instante.
3. El reloj se calcula a partir de esos instantes, así que sobrevive a recargas y al bloqueo de pantalla; un wake lock mantiene la pantalla encendida.
4. Cambios y goles son eventos; los olvidados se añaden después con un minuto manual. Una corrección es otro evento, nunca una edición.
5. El dominio convierte los eventos en intervalos en el campo y estos en minutos por jugador y marcador. Las reglas de cambios generan avisos, no bloqueos (D-10).
6. El informe PDF se genera en el cliente a partir de los mismos datos derivados (D-14).

## Sin conexión y sincronización (planificado)

1. Los eventos se escriben primero en IndexedDB; el partido nunca espera a la red (D-12).
2. Al volver la conexión, una cola idempotente sube los eventos pendientes a Supabase.
3. Un único dispositivo registra cada partido, así que no hay fusiones.
4. Hasta la Fase 3 (sin conexión y PWA), el puerto del almacén de eventos usa directamente Supabase y el partido en vivo necesita conexión; la Fase 3 solo cambia el adaptador.

## Importación desde la RFAF (planificado)

El spike del paso 0.6 crea el adaptador aislado (`src/infrastructure/rfaf/`); la Fase 2 lo reutiliza. El puerto `TeamImporter` (`src/application/importer/`) solo tiene `importTeam(source)`, donde `source` lleva las dos URLs como valores opacos; no hay navegación por listas (D-28).

1. El administrador pega las URLs de la RFAF del calendario (`NFG_VisCalendario_Vis`) y del equipo (`NFG_VisEquipos`). El adaptador las valida antes de pedir nada: solo `https://www.rfaf.es` y esas dos páginas, sin credenciales (D-28).
2. El adaptador abre sesión (cookie en memoria), decodifica ISO-8859-15 y pide primero la página del equipo y después la del calendario, a ritmo bajo (3 s entre peticiones, máximo 15, sin reintentos), con un User-Agent honesto y solo desde código de servidor. Una importación mide 4 peticiones: 2 páginas y 2 redirecciones dentro del mismo host.
3. Traduce la plantilla (nombre; el dorsal no figura en esta página, así que es `null`) y el calendario (jornada, fecha ISO, rival, local o visitante; sin hora) a modelos del dominio y los guarda una vez en nuestra base de datos. La página del calendario trae toda la temporada.
4. Después la app solo lee nuestra base de datos. Las URLs se guardan para refrescar; «Actualizar desde la RFAF» repite el proceso a petición del usuario (quién puede pulsarlo se decide en la Fase 2).
5. Si el importador falla (bloqueo, captcha, página inesperada, límite de peticiones), la entrada manual sigue disponible (D-06).
6. Los tests usan fixtures HTML anonimizados (`src/infrastructure/rfaf/__fixtures__/`, ISO-8859-15 real); las capturas en bruto viven en `.rfaf-captures/` (ignorada por git) y nunca se suben. Un transporte de fixtures hace que el modo por defecto del script no pueda llegar a la red.

## Quién puede llamar a servicios externos

| Servicio | Navegador | Código de servidor | Dominio |
|---|---|---|---|
| RFAF (`www.rfaf.es`) | No | Sí, solo en importar y actualizar | No |
| Supabase Auth | A definir en el paso 1.5 | Sí | No |
| Supabase (datos) | Según RLS, a definir en el paso 1.5 | Sí | No |
| Web Share API | Sí (informe PDF) | No | No |

## Acceso y roles (planificado)

- Administrador: da acceso a mano; sin registro público (D-05).
- Entrenadores: gestionan sus equipos y partidos; RLS por equipo.
- Familias: sin cuenta; enlace `/familias/<token>` de solo lectura por equipo, con token largo, aleatorio y regenerable (D-07).

## Base de datos local (paso 0.3)

- El CLI de Supabase es una `devDependency` con versión exacta; los scripts son `pnpm db:start`, `db:stop`, `db:reset` y `db:status` y necesitan Docker.
- Puertos por defecto: API 54321, base de datos 54322, Studio 54323, correo de pruebas 54324 (sección `[local_smtp]` del CLI 3.5). Postgres 17. Registro público, `analytics`, `storage` y semilla desactivados (D-25).
- `app_private` es un esquema interno que la API no expone (no figura en `[api] schemas`). Toda tabla de `public` debe activar RLS en su migración; una prueba estática lo vigila.
- Solo puede estar levantado un stack de Supabase local con los puertos por defecto: hay que parar el de otro proyecto (`supabase stop` en su carpeta) antes de `pnpm db:start`.

## Integración continua (paso 0.4)

- Flujo: `.github/workflows/ci.yml`, estándar de CI compartido con otros proyectos del usuario (D-26). Dos trabajos paralelos, `checks` y `e2e`, sin dependencia entre sí. Se ejecuta en `pull_request` y `push` a `main` y en `workflow_dispatch`, con permisos `contents: read` y cancelación de ejecuciones superadas.
- `checks`, en orden: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
- `e2e`: instala Chromium con `playwright install --with-deps chromium` (con caché de `~/.cache/ms-playwright`), ejecuta `pnpm test:e2e` y, si falla, sube `test-results/` como artefacto. `playwright.config.ts` activa `retries: 2` y `trace: "on-first-retry"` en CI.
- Versiones: Node sale de `.nvmrc` y pnpm de `packageManager` en `package.json`; el flujo no repite ninguna.
- Fuera de la CI: Supabase y Docker, y cualquier secreto.
- Guardia: `tests/infra/ci-workflow.test.ts` (con `tests/infra/helpers/workflow.ts`) comprueba el contrato del flujo sin red.

## Despliegue (paso 0.5)

- Vercel (plan Hobby) despliega desde `main` con su Git integration; `vercel.json` fija las funciones en `fra1`. Supabase (plan Free) está en `eu-central-1`. Decisión: D-27.
- Flujo tras fusionar en `main`: Vercel construye y publica en producción y emite `repository_dispatch` `vercel.deployment.success`; `smoke.yml` (si `environment == 'production'`) ejecuta `pnpm test:smoke` contra `vars.PRODUCTION_URL`. En paralelo, si cambian `supabase/migrations/**` o `migrations.yml`, `migrations.yml` aplica `supabase link` y `supabase db push --remote` con el Environment `production`.
- Como migraciones y despliegue corren en paralelo, las migraciones deben ser compatibles hacia atrás con el código desplegado (ampliar y después contraer).
- Los secretos de Supabase (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_ID`) solo existen como secretos del Environment `production` (rama `main`) y solo los ven los pasos `link` y `db push`. La CI (`ci.yml`) no usa secretos ni ejecuta migraciones, y no define `BASE_URL`.
- `playwright.config.ts` usa `BASE_URL` (no vacío) como destino remoto y entonces no arranca servidor local; sin `BASE_URL` conserva el servidor local de siempre. Un `BASE_URL` vacío falla (`tests/e2e/support/e2e-target.ts`).
- Guardias: `tests/infra/vercel-config.test.ts`, `smoke-workflow.test.ts`, `migrations-workflow.test.ts`, `workflows-security.test.ts` (invariantes de todos los flujos) y `no-secrets.test.ts`.

## Secretos y datos personales

- Las claves solo existen en el entorno del servidor y nunca usan el prefijo `NEXT_PUBLIC_`.
- `.env.local` se ignora en git y `.env.example` solo contiene nombres de variables.

| Variable (nuestro nombre) | Qué es | Origen en local |
|---|---|---|
| `SUPABASE_URL` | URL de la API del proyecto | `API_URL` |
| `SUPABASE_PUBLISHABLE_KEY` | Clave publicable (`sb_publishable_...`), solo servidor hasta cerrar el paso 1.5 | `PUBLISHABLE_KEY` |
| `SUPABASE_SECRET_KEY` | Clave secreta (`sb_secret_...`), nunca sale del servidor | `SECRET_KEY` |

`pnpm exec supabase status -o env` (CLI 3.5.0) imprime estos nombres: `ANON_KEY`, `API_URL`, `DB_URL`, `FUNCTIONS_URL`, `GRAPHQL_URL`, `JWT_SECRET`, `MAILPIT_URL`, `MCP_URL`, `PUBLISHABLE_KEY`, `REST_URL`, `SECRET_KEY`, `SERVICE_ROLE_KEY` y `STUDIO_URL`. Solo se copian a mano los tres de la tabla a `.env.local`; los valores no se escriben en documentos ni en el repositorio.
- Datos de menores: campos mínimos y alojamiento en la UE (Supabase y funciones de Vercel). Fotos y documentos, bloqueados hasta cerrar D-17.

## Abierto

Nada de esto está decidido. No se adelanta en ningún documento.

| Tema | Se decide en |
|---|---|
| Acceso del navegador a Supabase (RLS, cliente o solo servidor) y cuentas de entrenadores (D-18) | Paso 1.5 |
| Librería de PDF | Paso 1.10 |
| Estrategia de caché del service worker | Paso 3.1 |
| Raíz de composición (D-23): dónde `src/app/` ensambla los adaptadores sin importar `@/infrastructure` | Paso 1.5 |
| Cache Components de Next.js (D-22, desactivado de momento) | Fase de familias |
| Si limitar la UI a tipos del dominio es demasiado estricto para ayudas de formato (D-24) | Paso 1.6 |

Ver también `docs/DECISIONS.md`.
