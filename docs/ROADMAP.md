# Hoja de ruta

Secuencia de pasos para desarrollar Gestiona Equipo con Claude Code: objetivo de cada paso,
cambio SDD, entregables, dependencias, cómo revisarlo, prompt de arranque y espacio para
anotar lo ocurrido.

Es un documento vivo. Los pasos se reordenan, se parten o se descartan según avance el
desarrollo. Cuando eso pase, se anota el motivo en la propia entrada y en el registro de
desviaciones del final.

**Estados:** `[ ]` pendiente · `[~]` en curso · `[x]` hecho · `[-]` descartado

**Plantilla de paso.** Campos en este orden: Objetivo · Cambio SDD · Entregables · Depende de ·
Revisar · Prompt de arranque · Notas.

**Diseño.** El plan visual (pasos `D.n`) vive en `docs/DESIGN-ROADMAP.md`, con su propio
registro de desviaciones.

> **Orden de las fases.** Aprobado por el usuario el 2026-12-03: despliegue y spike del
> importador en la Fase 0, importador antes que el modo sin conexión (ver el registro de
> desviaciones). El 2026-12-15 el usuario insertó la Fase 2 (táctica en el campo) tras la
> Fase 1 y las fases siguientes se renumeraron (D-43).

---

# Contexto

**El producto.** App web instalable (PWA, primero el móvil) para entrenadores de fútbol.
Controla los minutos de cada jugador para repartir el tiempo de juego, lleva marcador y
goles y genera al final del partido un informe de minutos en PDF para el club (D-11, D-13,
D-14). Equipo de origen: Benjamín, fútbol 7, 4ª Andaluza Grupo 4 (RFAF, delegación de
Granada). Uso cerrado dentro del club.

**Usuarios.** Administrador (da acceso a mano), entrenadores invitados y familias con un
enlace secreto de solo lectura (D-05, D-07).

**Datos.** Núcleo de gestión independiente de la fuente; los datos llegan a mano o con el
importador de la RFAF, que copia plantilla y calendario una vez a nuestra base de datos
(D-04, D-06).

**Partido.** Formato y reglas de cambios configurables (D-09, D-10). El partido se guarda
como eventos y funciona sin conexión (D-11, D-12).

**Stack.** Next.js + React + TypeScript + Tailwind, Supabase en la UE, PWA con IndexedDB y
Vercel (D-03).

---

# Cómo trabajamos

Metodología unificada de todos los proyectos (D-01).

- **Un paso por sesión**, con su ciclo SDD completo (`/gentle-sdd-new <cambio>`).
- **Preflight SDD por defecto:** modo de ejecución `auto`, almacén de artefactos `engram`,
  entrega `single-pr` y presupuesto de revisión de 800 líneas. La excepción de tamaño está
  autorizada de antemano: no se pregunta y se anota en el registro de desviaciones.
- **Preguntas bloqueantes** con `AskUserQuestion`, antes de la propuesta y después del diseño.
- **Strict TDD** en cuanto exista el runner (paso 0.2). En la verificación es obligatoria la
  tabla de evidencias RED→GREEN.
- **Estados:** un paso pasa a `[x]` cuando su cambio SDD está archivado. Una fase se cierra
  cuando su PR está fusionado.
- **Ramas y commits:** una rama ASCII `feature-N-nombre` por fase (indicada bajo el título de
  cada fase), un PR por fase y, como mucho, un PR `-closeout`. Commits convencionales en
  inglés con ámbito (`docs(roadmap): ...`, `docs(decisions): ...`), sin atribución a IA. El
  `push` lo hace el usuario.
- **Despliegue continuo:** desde el paso 0.5, cada fusión en `main` se despliega, así que cada
  fase se prueba en una URL real.
- **Prompts de arranque:** cada paso lleva el suyo, listo para pegar en una sesión nueva,
  también los pasos que se añadan más adelante. Si el paso cambia, se actualiza su prompt en
  el mismo commit. Una candidata que pasa a paso recibe su prompt de arranque.
- **Revisar:** cada paso indica las comprobaciones que hace el usuario para aceptarlo.
- **Documentos:** al terminar cada paso, el agente actualiza los documentos según el registro
  obligatorio de `CLAUDE.md` y dice cuáles ha actualizado. Lo que hizo mal sin darse cuenta lo
  anotan las personas tras la revisión.
- **Orden:** el dominio (pasos 1.1–1.4) va antes que la interfaz para que las reglas de
  minutos queden probadas con TDD sin red.

---

# Fase 0 — Cimientos

**Rama:** `feature-0-foundations`

## [x] 0.1 · Documentos de planificación

**Objetivo.** Escribir la documentación que Claude Code leerá antes de cada sesión. Sin código.

**Cambio SDD.** Ninguno: solo documentación.

**Entregables.**
- `CLAUDE.md`, `README.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`,
  `docs/DESIGN-ROADMAP.md` y `docs/PROMPTS.md` (opcional).
- Las decisiones confirmadas quedan como «Tomada» y las pendientes como «Abierta» con su paso.

**Depende de.** Nada.

**Revisar.**
- Leer `docs/DECISIONS.md` y confirmar que cada decisión refleja lo acordado.
- Revisar el orden de las fases y los nombres de las ramas.
- Comprobar que cada paso tiene Revisar y Prompt de arranque.

**Prompt de arranque.** Ya ejecutado (2026-12-03); se conserva como referencia.

```text
Paso 0.1 de docs/ROADMAP.md: documentos de planificación de Gestiona Equipo. Sin código.
Sigue el formato de los proyectos anteriores (worth4team): CLAUDE.md con registro obligatorio,
docs/ROADMAP.md con fases y pasos numerados, docs/ARCHITECTURE.md, docs/DECISIONS.md (D-NN),
docs/DESIGN-ROADMAP.md y docs/PROMPTS.md (opcional). Documentación en español; código en
inglés (D-02). Las decisiones confirmadas quedan como «Tomada» y las pendientes como «Abierta»
con su paso.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:** 2026-12-03 · Documentos redactados; orden de las fases aprobado por el usuario
(despliegue y spike de la RFAF adelantados). Pendiente de la revisión final de las personas.

---

## [x] 0.2 · Esqueleto Next.js y herramientas

**Objetivo.** Proyecto Next.js con TypeScript estricto, ESLint, Vitest y Playwright, sin
lógica de negocio.

**Cambio SDD.** `app-skeleton`

**Entregables.**
- Next.js 16 (App Router) + React 19 + Tailwind 4 con pnpm y Node 22 (`.nvmrc`,
  `packageManager`); carpetas de capas según `docs/ARCHITECTURE.md`.
- Un test de ejemplo de Vitest y otro de Playwright en verde.
- `dev`, `build`, `lint`, `typecheck` y `test` pasan en limpio.
- Cierra D-20 (versionar o no `AGENTS.md`).
- Después: ejecutar `/gentle-sdd-init` para activar Strict TDD con las herramientas ya
  instaladas.

**Depende de.** 0.1.

**Revisar.**
- Ejecutar `pnpm dev` y abrir la página de inicio en el navegador.
- Ejecutar `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm test:e2e` y verlos en verde.
- Comprobar que existen las carpetas `src/domain`, `src/application`, `src/infrastructure` y `src/app`.

**Prompt de arranque.**

```text
/gentle-sdd-new app-skeleton
Paso 0.2 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Trabaja en la rama de la Fase 0: feature-0-foundations.
Objetivo: esqueleto Next.js 16 (App Router) + React 19 + TypeScript estricto + Tailwind 4 con
pnpm y Node 22 (.nvmrc y packageManager), ESLint, Vitest + Testing Library y Playwright, sin
lógica de negocio (D-03).
Entregables: carpetas de capas src/{domain,application,infrastructure,app} según
docs/ARCHITECTURE.md; un test de ejemplo de Vitest y otro de Playwright en verde; dev, build,
lint, typecheck y test en limpio. Al acabar, recuérdame ejecutar /gentle-sdd-init.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:** 2026-12-03 · Implementado en `feature-0-foundations` (cambio SDD `app-skeleton`, 6 commits, un PR).
- Versiones: `create-next-app@16.5.0` (Next 16.5.0, React 19.3.1, Tailwind 4.3.3, TypeScript 6.0.3, ESLint 10.16, Vitest 5.1.2, Playwright 1.65.2). `create-next-app` acepta `--skip-install`, `--no-agent-feedback`, `--no-cache-components` y `--no-react-compiler`, y escribe `pnpm-workspace.yaml` con `allowBuilds`.
- `allowBuilds`: `sharp` y `unrs-resolver` en `false` (la instalación no los necesita). `pnpm install --frozen-lockfile` termina en 0. `minimumReleaseAge` queda por defecto; pnpm añadió solo las versiones exactas de Next 16.5.0 a `minimumReleaseAgeExclude`.
- Tailwind: el esqueleto de 16.5 usa `@tailwindcss/turbopack` (reglas en `next.config.ts`), no `@tailwindcss/postcss`. Se mantiene tal cual y la compilación genera las clases.
- `next typegen` existe y genera `next-env.d.ts` y los tipos de rutas, por eso `typecheck` es `next typegen && tsc --noEmit`.
- `next dev` no modifica `AGENTS.md` tras el puntero a `CLAUDE.md`. Responde 200 en `/`.
- RED→GREEN: `page.test.tsx` falló contra la página de ejemplo y pasó tras reescribirla; `home.spec.ts` se vio fallar con un texto incorrecto y luego pasar; las 14 reglas prohibidas de `layer-boundaries.test.ts` fallaron sin reglas en ESLint y pasaron al añadirlas. Quitar una regla hace fallar `pnpm test`.
- Tamaño: unas 660 líneas añadidas sin contar `pnpm-lock.yaml`; supera el umbral de 400 líneas (excepción de D-01).
- Decisiones: D-20 cerrada; abiertas D-22 (Cache Components), D-23 (raíz de composición) y D-24 (interfaz solo con tipos del dominio).
- ~~Pendiente para la persona: ejecutar `/gentle-sdd-init` para activar Strict TDD con las herramientas ya instaladas.~~ **Hecho** (Strict TDD activo desde el paso 0.2).

---

## [x] 0.3 · Supabase local y migraciones versionadas

**Objetivo.** Stack local de Supabase y primera migración versionada en el repositorio.

**Cambio SDD.** `supabase-local`

**Entregables.**
- `supabase/config.toml` y `supabase/migrations/`.
- Comandos `db:start`, `db:stop` y `db:reset`.
- `.env.example` solo con nombres de variables.

**Depende de.** 0.2.

**Revisar.**
- Con Docker en marcha, ejecutar `pnpm db:start` y luego `pnpm db:reset` sin errores.
- Abrir Supabase Studio local y ver la migración aplicada.
- Comprobar que `.env.example` solo tiene nombres y que `.env.local` no está en git.

**Prompt de arranque.**

Antes, en la misma sesión: `/gentle-sdd-init` para activar Strict TDD (ver Notas de 0.2).

```text
/gentle-sdd-new supabase-local
Paso 0.3 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: stack local de Supabase y primera migración versionada en el repositorio.
Entregables: supabase/config.toml, supabase/migrations/ con la primera migración, scripts
db:start, db:stop y db:reset en package.json y .env.example solo con nombres de variables.
Ninguna clave llega al repositorio (.env.local se ignora). El proyecto alojado irá en la UE (D-03).
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:** 2026-12-03 · Implementado en `feature-0-foundations` (cambio SDD `supabase-local`, 9 commits, un PR). Decisión: D-25 (D-23 pasa al paso 1.5). Antes de subir la rama se reescribió el historial para quitar de un fixture de prueba una clave publicable por defecto del entorno local; la clave real ya no aparece en el historial de la rama.
- Versiones: `supabase@3.5.0` (CLI, versión exacta, `devDependency`); Postgres 17 (imagen `supabase/postgres:17.12.0.006`). `pnpm add -D -E supabase` terminó sin pedir aprobación de builds y sin tocar `minimumReleaseAgeExclude`.
- `supabase init` en 3.5.0 genera `config.jsonc`; se convirtió con `supabase config convert --to toml` y se borró la copia `.bak`. Se recortó el `config.toml` generado (433 → 190 líneas): sin bloques comentados de plantilla. La sección del correo de pruebas se llama `[local_smtp]` (antes `[inbucket]`); puertos por defecto 54321 (API), 54322 (base de datos), 54323 (Studio) y 54324 (correo).
- Primera migración `supabase/migrations/20261203144830_baseline.sql`: esquema `app_private` y `set_updated_at()`. Se aplicó (dos veces, para comprobar que es idempotente) en un contenedor desechable con la misma imagen de Postgres 17 que usa el CLI: el esquema existe, la función devuelve `trigger` con `search_path` vacío, `public` no tiene tablas y `anon` no tiene `EXECUTE` ni `USAGE`.
- Variables de entorno: `.env.example` con `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` (solo nombres, ver `docs/ARCHITECTURE.md`). Nombres que imprime `supabase status -o env` (solo nombres): `ANON_KEY`, `API_URL`, `DB_URL`, `FUNCTIONS_URL`, `GRAPHQL_URL`, `JWT_SECRET`, `MAILPIT_URL`, `MCP_URL`, `PUBLISHABLE_KEY`, `REST_URL`, `SECRET_KEY`, `SERVICE_ROLE_KEY` y `STUDIO_URL`; correspondencia: `SUPABASE_URL`←`API_URL`, `SUPABASE_PUBLISHABLE_KEY`←`PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`←`SECRET_KEY`.
- RED→GREEN (Strict TDD, `tests/infra/`, 12 archivos de prueba en total con los anteriores): `toml.test.ts` falló por helper inexistente y pasó con `readTomlValue`; `env-example` y `gitignore` fallaron (archivo y reglas ausentes) y pasaron al crearlos; `package-scripts` falló 6 de 7 (sin scripts, sin dependencia, sin lockfile) y pasó tras instalar el CLI y añadir los scripts; `supabase-config` falló 11 de 11 (sin `config.toml`) y pasó tras `init` y ajustes; `rls-guard` falló 7 de 12 contra el helper vacío y pasó con `findPublicTablesWithoutRls`; `migrations` y `baseline-migration` fallaron 9 de 9 sin migración y pasaron con `baseline.sql`; `no-secrets` falló por módulo inexistente y por un falso positivo de la expresión (el `s` cruzaba líneas) y pasó tras corregirlo. 99 tests en verde en total; `pnpm lint` y `pnpm typecheck` limpios.
- Tamaño: unas 1000 líneas añadidas sin contar `pnpm-lock.yaml` (pruebas y ayudantes unas 760); supera el umbral de 400 líneas y el presupuesto de revisión de 800 (excepción `size:exception` autorizada de antemano por D-01, un único PR).
- Desviaciones: sección `[local_smtp]` en lugar de `[inbucket]` (ver registro); se desactivaron también `storage.s3_protocol` y `storage.vector` por coherencia con `storage` desactivado; La instalación del CLI reordenó en `pnpm-lock.yaml` las variantes de pares de jsdom y vitest (`@noble/hashes`, dependencia de `supabase`); `pnpm test` sigue en verde.
- Comprobación manual con Docker (2026-12-03): `pnpm db:start` levanta el stack (API 54321, base de datos 54322, Studio 54323 que responde, correo 54324); `pnpm db:status` muestra esas URLs; `pnpm db:reset` aplica `20261203144830_baseline.sql` sin errores; `supabase migration list` la muestra aplicada en local; en la base existen `app_private` y `set_updated_at` y `public` no tiene tablas; `.env.local` y `supabase/.temp` quedan ignorados y `git ls-files .env.local` está vacío; `pnpm db:stop` termina limpio. Solo puede haber un stack de Supabase local con puertos por defecto a la vez: hay que parar el de otro proyecto antes de `pnpm db:start`.
- **Pendiente de la persona.** La comprobación visual de la migración en Studio (http://127.0.0.1:54323) forma parte de «Revisar».
- **Postgres alojado.** La versión por defecto de Supabase es la 17, según el changelog de Supabase (https://supabase.com/changelog/46080-self-hosted-supabase-upgrading-from-pg-15-to-17-breaking-change), igual que `[db] major_version`. El paso 0.5 ejecuta igualmente `SHOW server_version;` sobre el proyecto alojado como comprobación final.

---

## [x] 0.4 · Integración continua

**Objetivo.** GitHub Actions que ejecuta lint, typecheck, tests, build y e2e en cada PR (dos trabajos, `checks` y `e2e`).

**Cambio SDD.** `ci-pipeline`

**Entregables.**
- Flujo de CI en `.github/workflows/` en verde.

**Depende de.** 0.2.

**Revisar.**
- Abrir el PR de la fase en GitHub y ver la CI en verde.
- Comprobar en el registro de la CI que `checks` ejecuta lint, typecheck, test y build, y que `e2e` ejecuta Playwright.

**Prompt de arranque.**

```text
/gentle-sdd-new ci-pipeline
Paso 0.4 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: flujo de GitHub Actions en .github/workflows/ que siga el estándar de CI común:
trabajos `checks` (pnpm lint, typecheck, test y build) y `e2e` (pnpm test:e2e) en cada PR a main,
con Node 22 y la versión de pnpm fijada (.nvmrc y packageManager).
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:** 2026-12-03 · Implementado en `feature-0-foundations` (cambio SDD `ci-pipeline`, un PR). Decisión: D-26. El alcance cambió tras la verificación (ver el registro de desviaciones): el flujo final tiene dos trabajos, `checks` y `e2e`.
- Construido: `.github/workflows/ci.yml` con los trabajos `checks` (instalación con `--frozen-lockfile`, lint, typecheck, test y build) y `e2e` (Playwright con caché del navegador y artefacto `test-results/` si falla), disparados en `pull_request` a `main`, `push` a `main` y `workflow_dispatch`; `playwright.config.ts` añade `retries: 2` y `trace: "on-first-retry"` en CI; prueba estática `tests/infra/ci-workflow.test.ts` con `tests/infra/helpers/workflow.ts` (lee el YAML como texto, sin dependencias nuevas).
- Versiones de las acciones comprobadas el 2026-12-03 contra sus últimas publicaciones: `actions/checkout` v7 (7.0.1), `actions/setup-node` v7 (7.2.0), `pnpm/action-setup` v6 (6.1.1); tras el cambio de alcance, también `actions/cache` v6 (6.1.0) y `actions/upload-artifact` v7 (7.0.2). Son mayores más nuevas que las previstas en el diseño (v6, v6 y v4). `pnpm/action-setup` v6 admite pnpm 11 leído de `packageManager` sin `version`.
- Node se lee de `.nvmrc` (22); `engines` de `package.json` no se toca. `NEXT_TELEMETRY_DISABLED: "1"` en ambos trabajos.
- RED→GREEN (Strict TDD): sin `ci.yml`, `tests/infra/ci-workflow.test.ts` falló 3 pruebas (existencia y dos sobre el flujo real; las de fixtures pasaron); tras crear el flujo pasaron las 15. Con el flujo creado, `pnpm lint`, `pnpm typecheck`, `pnpm test` (114 pruebas) y `pnpm build` en verde en local. Una ejecución de `pnpm test` en paralelo con la suite nueva falló un test de `layer-boundaries` (ESLint) y pasó al repetirlo solo; parece un agotamiento de tiempo intermitente, no relacionado.
- CI en verde en GitHub: PR #1 (`feature-0-foundations` → `main`), commit `b0d393a`, trabajos `checks` y `e2e` en éxito; comprobado el 2026-12-09.
- Ruleset de `main` configurada (comprobado el 2026-12-09): restringe borrados, bloquea `force push`, exige PR con 0 aprobaciones y exige los comprobantes `checks` y `e2e` con la rama al día antes de fusionar.
- RED→GREEN del cambio de alcance: la prueba ampliada falló 2 pruebas contra el `verify` anterior (las del flujo real) y pasaron las 19 tras adoptar `checks` y `e2e`; `pnpm lint`, `pnpm typecheck`, `pnpm test` (118 pruebas), `pnpm build` y `pnpm test:e2e` en verde en local.
- Fuera de alcance, para el paso 0.5 o posterior: `dependabot` y fijado por SHA.



---

## [x] 0.5 · Despliegue en Vercel y Supabase (UE)

**Objetivo.** Publicar la app, todavía vacía, con datos y funciones en la UE y despliegue
continuo desde `main`, para probar cada fase en una URL real.

**Cambio SDD.** `deploy`

**Entregables.**
- Proyecto de Vercel con funciones en región UE y despliegue continuo desde `main`.
- Proyecto de Supabase en región UE con las migraciones aplicadas desde el repositorio.
- Variables solo de servidor; límites de los planes comprobados.
- Prueba de humo de Playwright contra la URL desplegada (sustituye al antiguo paso de E2E de
  humo).

**Depende de.** 0.3, 0.4.

**Revisar.**
- Abrir la URL de producción en el móvil y ver la página de inicio.
- Comprobar en los paneles de Vercel y Supabase que la región es de la UE.
- Fusionar un cambio trivial en `main` y ver que se despliega solo.
- Ver en verde la prueba de humo contra la URL desplegada.

**Prompt de arranque.**

```text
/gentle-sdd-new deploy
Paso 0.5 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: publicar la app (todavía vacía) en Vercel y Supabase con datos y funciones en la UE
y despliegue continuo desde main (D-03).
Antes de nada, comprueba los límites y condiciones actuales de los planes que vayamos a usar y
cuéntamelos.
Entregables: proyecto de Vercel con funciones en región UE y despliegue continuo desde main;
proyecto de Supabase en región UE con las migraciones aplicadas desde el repositorio;
variables solo de servidor; y una prueba de humo de Playwright contra la URL desplegada.
Plantéame si la prueba de humo corre en la CI tras cada despliegue o a mano. No crees cuentas,
proyectos ni despliegues sin mi confirmación.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:** 2026-12-09 · Implementado en `feature-0-foundations` (cambio SDD `deploy`, PR #2 con `size:exception`). Decisión: D-27. Pasos manuales hechos por la persona y paso cerrado el 2026-12-09. El prompt de arranque no cambia.
- Cierre comprobado el 2026-12-09: funciones de Vercel en `fra1`; la URL de producción carga en el móvil; Supabase con Postgres 17 (`SHOW server_version;`); flujo `Migrations` en verde (migración base aplicada); `Smoke` en verde lanzado a mano y también disparado solo por `vercel.deployment.success` tras un redespliegue, lo que confirma que Vercel envía `environment == 'production'`.
- Construido: `vercel.json` (`regions: ["fra1"]`); `playwright.config.ts` con destino remoto por `BASE_URL` (`tests/e2e/support/e2e-target.ts`, un valor vacío falla); prueba de inicio etiquetada `@smoke` y script `pnpm test:smoke`; `.github/workflows/smoke.yml` y `.github/workflows/migrations.yml`; ayudantes de flujos generalizados y contratos estáticos en `tests/infra/` (`vercel-config`, `e2e-target`, `smoke-workflow`, `migrations-workflow`, `workflows-security`, `workflow-helpers`; `no-secrets` ahora también escanea `vercel.json` y los flujos).
- Comprobado en local el 2026-12-09: `pnpm exec supabase link --help` y `db push --help` (CLI 3.5.0), y `pnpm test:smoke` contra el servidor local en verde. Context7 no estaba disponible durante la implementación; el valor `production` de `client_payload.environment` quedó confirmado después en la ejecución real (ver arriba). El alcance de la protección Standard no se comprobó; el diseño no depende de él porque el destino es `PRODUCTION_URL`.
- Límites de los planes (a confirmar por la persona en los paneles): Vercel Hobby, uso no comercial; Supabase Free, pausa por inactividad y sin copias de seguridad (D-27).
- Pasos manuales de la persona (el agente no los hace):
  1. Supabase Free en `eu-central-1` (corregido 2026-12-14: el proyecto estaba en `eu-west-2`; recreado en `eu-central-1`); ejecutar `SHOW server_version;` (se espera 17); anotar la referencia del proyecto y la contraseña de la base de datos; crear un token de acceso con permisos acotados al proyecto y de lectura en Project Settings, API Keys, API Key Secrets, Projects y **Connection pooling** (sin este último la CLI usa la conexión directa IPv6 y falla desde GitHub Actions).
  2. GitHub, Environment `production`: regla de rama solo `main`, sin revisores; secretos `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_ID`; variable **de repositorio** (no del Environment ni secreto) `PRODUCTION_URL`.
  3. Vercel Hobby: importar el repositorio, rama de producción `main`, región `fra1`, protección Standard; variables `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` (sin `NEXT_PUBLIC_`).
  4. Hacer `push` y fusionar el PR solo después del paso 2.
  5. Verificar: URL en ventana privada del móvil; migraciones en verde; prueba de humo en verde (si no, `workflow_dispatch`); regiones en ambos paneles; un cambio trivial se despliega solo.
- RED→GREEN (Strict TDD): cada unidad con su contrato estático en rojo antes del artefacto (`vercel.json`, resolutor de `BASE_URL`, `smoke.yml`, `migrations.yml`); `pnpm test` (170 pruebas), `pnpm lint` y `pnpm typecheck` en verde.

---

## [x] 0.6 · Spike del importador de la RFAF

**Objetivo.** Demostrar con un script y un adaptador aislados la importación de un equipo a
partir de las dos URLs de la RFAF que pega el administrador (calendario y equipo) y la extracción de
su plantilla y su calendario, con el equipo del usuario (Granada, Benjamín, 4ª Andaluza Grupo 4)
como caso de prueba (D-06, D-28). El importador no navega delegación → competición → grupo.

**Cambio SDD.** `rfaf-spike`

**Entregables.**
- Adaptador aislado en `src/infrastructure/rfaf/` y script de prueba solo de servidor.
- Sesión (cookie), decodificación ISO-8859-15 y las dos páginas `NFG_*` necesarias (`NFG_VisEquipos` y `NFG_VisCalendario_Vis`) resueltas a partir de las URLs pegadas (D-28).
- Plantilla (nombre; dorsal si la página lo muestra) y calendario del equipo extraídos y traducidos a modelos propios.
- Fixtures HTML anonimizados guardados para los tests; número de peticiones por importación.
- Cierra D-19.

**Depende de.** 0.2.

**Revisar.**
- Leer en `docs/DECISIONS.md` cómo quedó D-19.
- Ejecutar el script y comparar plantilla y calendario con la web de la RFAF.
- Abrir un fixture guardado y ver acentos y eñes bien decodificados.
- Comprobar el número de peticiones por importación anotado en las Notas.

**Prompt de arranque.**

```text
/gentle-sdd-new rfaf-spike
Paso 0.6 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Trabaja en la rama de la Fase 0: feature-0-foundations.
Antes de nada, pídeme que cierre D-19 (si se solicita permiso a la RFAF y cómo) y regístralo en
docs/DECISIONS.md con mi respuesta; no hagas ninguna petición a rfaf.es sin ella.
Objetivo: script y adaptador aislados (src/infrastructure/rfaf/) que, a partir de las dos URLs de
la RFAF que pega el administrador (calendario NFG_VisCalendario_Vis y equipo NFG_VisEquipos),
extraigan plantilla (nombre; dorsal si la página lo muestra) y calendario del equipo, con mi
equipo como caso de prueba: Granada, Benjamín, 4ª Andaluza Grupo 4 (D-06, D-28). No navegues por
delegación, competición ni grupo (D-28). Resuelve la cookie de sesión y la codificación
ISO-8859-15. La Fase 2 reutilizará este adaptador.
Mitigaciones obligatorias: solo bajo demanda y para un equipo, sin rastreo, ritmo bajo, User-Agent
honesto y campos mínimos; solo código de servidor; ningún tipo de la RFAF sale del adaptador (D-04).
Entregables: fixtures HTML anonimizados guardados para los tests y número de peticiones por
importación. Ningún dato real de personas en el repositorio.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:** 2026-12-09 · Implementado en `feature-0-foundations` (cambio SDD `rfaf-spike`, un único PR con `size:exception`); pendiente de la verificación y del archivo del cambio, por eso el paso sigue sin cerrar. Decisiones: D-19 (no se solicita permiso) y D-28 (el administrador pega las URLs; no hay navegación). El prompt de arranque se actualizó al nuevo alcance.
- Construido: puerto `TeamImporter` en `src/application/importer/` con `importTeam(source)`, donde `source` lleva las dos URLs como valores opacos; adaptador en `src/infrastructure/rfaf/` con cliente protegido (host único `www.rfaf.es`, https, 3 s entre peticiones, máximo 15, sin reintentos, aborta ante 403, 429, captcha o 5xx, cookie solo en memoria, decodificación ISO-8859-15), validación de las URLs (host y rutas `NFG_VisEquipos` y `NFG_VisCalendario_Vis`, código de equipo numérico), parsers de plantilla y calendario con `node-html-parser`, anonimizador y script `pnpm rfaf:spike`.
- Captura real (2026-12-09, con permiso expreso del usuario y las URLs que copió a mano): 2 páginas, **4 peticiones por importación** (cada página pasa por una redirección dentro del mismo host), 9 s, todo 200 y sin captcha. El host canónico es `www.rfaf.es`. La página del calendario trae **todas las jornadas de la temporada** (26 en este grupo, 13 equipos), da igual qué `CodJornada` se pida. Una importación completa cabe de sobra en el límite de 15.
- Qué da cada página: la del equipo da el nombre del equipo y la lista de jugadores, técnicos y delegados solo por nombre, **sin dorsal**; por eso `shirtNumber` es siempre `null` con esta fuente y el dorsal tendrá que ser entrada manual o venir de otra página (decisión para la Fase 2, paso 2.2). La del calendario da, por jornada, la fecha (`dd-mm-aaaa`, pasada a ISO sin usar el reloj) y los cruces local-visitante; **no da hora de inicio** (`time` siempre `null`) y marca los descansos con el rival «Descansa» (se omiten esas jornadas). El equipo se localiza en el calendario por nombre normalizado (mayúsculas, acentos y comillas); si no aparece, el importador falla con una página inesperada.
- Anonimización: los fixtures `calendar.html` y `team.html` en `src/infrastructure/rfaf/__fixtures__/` son las páginas completas, generadas con `pnpm rfaf:spike --anonymize <carpeta de capturas>` y guardadas en ISO-8859-15 real (`.gitattributes` evita conversiones de saltos de línea). Jugadores, técnicos y delegados pasan a `Player NN` y `Staff NN`; se conservan los nombres de clubes y equipos. La página del equipo lleva además datos de contacto (correo, teléfonos, domicilio de correspondencia): se sustituyen por valores ficticios. En las páginas de este paso no aparecen árbitros. Las capturas en bruto viven en `.rfaf-captures/` (ignorada por git) y no se suben nunca.
- Pruebas de fuga: en CI, una prueba estructural comprueba que todos los nombres son marcadores, que no hay identificadores de sesión, correos ni teléfonos reales y que los acentos siguen en ISO-8859-15; solo en local, si existe `.rfaf-captures/`, otra comprueba que ningún nombre ni fragmento de nombre de 4 letras o más de las capturas en bruto aparece en los fixtures (sin imprimir nunca el nombre).
- Detector de captcha afinado con las páginas reales: solo marcadores de widget o de desafío (`g-recaptcha`, `h-captcha`, `cf-turnstile`, scripts de reCAPTCHA, hCaptcha o Cloudflare, título con «captcha»); la palabra «captcha» suelta en el texto ya no aborta una importación.
- Modo por defecto del script: sin `--live` usa solo los fixtures, imprime recuentos (nunca nombres) y `requests N/15` (2 en fixtures, 4 en vivo) y no hace ninguna petición de red. `--live` exige `RFAF_CONTACT` en `.env.local`; `--save-fixtures` solo funciona junto con `--live` y guarda en `.rfaf-captures/`.
- Para la persona: ejecutar `pnpm rfaf:spike`, comparar la plantilla y el calendario con la web de la RFAF y abrir un fixture para ver acentos y eñes. El resto de «Revisar» no cambia.
- RED→GREEN (Strict TDD): cada unidad con su prueba en rojo antes del código (cliente, política, cookie, decodificación, anonimizador, captura sembrada, puerto sin navegación, parsers, adaptador, script); `pnpm lint`, `pnpm typecheck`, `pnpm test` (361 pruebas) y `pnpm build` en verde.

---

# Fase D — Diseño

**Rama:** `feature-d-design` (declarada en `docs/DESIGN-ROADMAP.md`)

El detalle de cada paso, con su Revisar y su prompt de arranque, está en
`docs/DESIGN-ROADMAP.md`.

- [x] **D.1 · Dirección visual.** Personalidad, referencias, tipografía y color. Elegida «Pizarra táctica» (D-29).
- [x] **D.2 · Sistema de diseño.** Tokens, componentes base, tema claro y oscuro y muestrario `/muestrario`. Sistema de diseño cerrado (D-30).
- [x] **D.3 · Paleta deportiva.** Paleta «Estadio» en el PR `-closeout` de la Fase 1 (D-42).
- [x] **D.4 · Campo por formación.** Imanes en los huecos de la formación, selector de formación e intercambio de posiciones, en componentes y muestrario (D-43, D-44).

D.1 y D.2 tienen que estar terminados antes de la primera interfaz (paso 1.6). D.4 tiene que
estar terminado antes de la interfaz del paso 2.3.

---

# Fase 1 — Núcleo (MVP)

**Rama:** `feature-1-core`

Al terminar esta fase un entrenador puede gestionar su equipo, registrar un partido completo
con conexión y compartir el informe de minutos. Antes de cargar datos reales de menores en
producción tienen que estar hechos el acceso con RLS (1.5) y las copias de seguridad (1.11).

Antes de cerrar la fase se hace el paso D.3 de `docs/DESIGN-ROADMAP.md` (paleta deportiva), en el PR
`-closeout` de la Fase 1 (rama `feature-1-core-closeout`). Hecho el 2026-12-15 (paleta «Estadio», D-42): solo cambia la paleta y el amarillo `marker` queda exclusivo de «necesita minutos»; los pasos de la Fase 1 no cambian.

El PR `-closeout` de la Fase 1 lleva también la planificación de la nueva Fase 2 (táctica en el campo) y la renumeración de las fases siguientes (D-43, 2026-12-15), solo en documentos; la Fase 1 se cierra tal como está.

## [x] 1.1 · Equipo, formato y reglas de cambios

**Objetivo.** Modelo puro del equipo con su formato de partido y sus reglas de cambios
(D-09, D-10).

**Cambio SDD.** `team-domain`

**Entregables.**
- Formato (jugadores en el campo, periodos, duración) con sugerencias F7, F8 y F11, validado con límites (1–11 jugadores, 1–4 periodos, 1–60 minutos; los jugadores en el campo pasan a ser solo 7, 8 u 11 en el paso 2.2).
- Reglas de cambios (reentrada, máximo) con sus valores por defecto; el límite puede ser ilimitado, un máximo o «sin fijar».
- Equipo con nombre (máximo 60 caracteres) y formato explícito, sin formato por defecto; renombrar y cambiar el formato devuelven un equipo nuevo.
- `resolveMatchFormat`: instantánea del formato de un partido (formato del equipo más cambios puntuales) para que el paso 1.7 la guarde.
- Tests unitarios del dominio.

**Depende de.** 0.2.

**Revisar.**
- Ejecutar `pnpm test` y ver en verde los tests del dominio del equipo.
- Leer los nombres de los tests y confirmar los valores por defecto de F7, F8 y F11.
- Comprobar que `src/domain/` no importa React, Next.js ni Supabase.

**Prompt de arranque.**

```text
/gentle-sdd-new team-domain
Paso 1.1 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Es el primer paso de la Fase 1: trabaja en una rama nueva de fase, feature-1-core.
Objetivo: modelo puro del equipo con su formato de partido y sus reglas de cambios (D-09, D-10).
Entregables: formato configurable (jugadores en el campo, periodos, duración) con sugerencias
F7 = 7 jugadores 2×30', F8 = 8 jugadores 2×30' y F11 = 11 jugadores 2×45', modificable por partido
(instantánea con resolveMatchFormat); reglas de cambios (reentrada sí/no, máximo o ilimitado) con
valores por defecto F7 y F8 (reentrada, ilimitados) y F11 (sin reentrada, límite del entrenador sin
fijar). Dominio en TypeScript puro, sin dependencias externas.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- Cambio SDD `team-domain` implementado en `src/domain/team/` y `src/domain/shared/` (`Result` y `deepFreeze`). Los errores del dominio son valores (`Result`), nunca excepciones.
- El formato del equipo es obligatorio al crearlo (lo elige el administrador del club); no hay formato por defecto. Los presets F7, F8 y F11 son solo sugerencias congeladas.
- F8 se añadió a los presets además de los F7 y F11 del plan original (ver D-31).
- `resolveMatchFormat` devuelve una instantánea congelada; guardarla con el partido es trabajo del paso 1.7.
- Cambio SDD `team-domain` archivado. Verificación: PASS WITH WARNINGS, 0 críticos, 38/38 escenarios conformes y 116 tests del dominio en verde. Seguimiento en un cambio aparte: añadir `.gitattributes` con `eol=lf` para `DESIGN.md`, porque el test `src/app/globals.contrast.test.ts` falla en Windows cuando `core.autocrlf` deja ese archivo con CRLF (fallo previo y ambiental, reproducido en `main`).

---

## [x] 1.2 · Jugadores, dorsales e invitados

**Objetivo.** Modelo puro del jugador con dorsal por equipación e invitados por partido
(D-08).

**Cambio SDD.** `player-domain`

**Entregables.**
- Equipaciones en el equipo (al menos una; añadir, renombrar y quitar), con dorsales que se podan al quitar una.
- Jugador con nombre obligatorio y dorsal opcional (1–99) por equipación; sin posiciones.
- Invitado ligado a un único partido, sin equipo.

**Depende de.** 1.1.

**Revisar.**
- Ejecutar `pnpm test` y ver en verde los tests del jugador.
- Confirmar en los tests que un jugador tiene un dorsal distinto en cada equipación.
- Confirmar que un invitado solo existe en su partido.

**Prompt de arranque.**

```text
/gentle-sdd-new player-domain
Paso 1.2 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: modelo puro del jugador con dorsal por equipación e invitados por partido (D-08).
Entregables: equipaciones en el equipo (al menos una; `createTeam` las exige); jugador con nombre
obligatorio y un dorsal opcional por cada equipación del equipo, sin posiciones; jugador invitado
(de otro equipo) ligado a un único partido. Sin foto ni ficha
federativa (D-17 abierta). Datos de menores: solo los campos imprescindibles.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- Cambio SDD `player-domain` implementado en `src/domain/player/` y `src/domain/team/kit.ts`, en la rama `feature-1-core` (7 commits por unidad de trabajo). Decisión: D-32.
- Entregables del dominio: equipaciones en el equipo (`Team.kits`, `addKit`, `renameKit`, `removeKit`), jugador con dorsal opcional por equipación (1–99, no único), poda atómica de dorsales al quitar una equipación (`removeKitAndPrune`) e invitados de un solo partido sin equipo.
- `createTeam` ahora exige `kits` (cambio incompatible respecto al 1.1; sin consumidores externos). El modelo de errores pasó a `src/domain/shared/field-error.ts` y los ayudantes de texto a `src/domain/shared/text-fields.ts`.
- Tests: 266 del dominio en verde (771 en total con `pnpm test`); `pnpm lint`, `pnpm typecheck` y `pnpm build` en verde. Cada operación se probó antes de escribirse (Strict TDD).
- Los nombres de equipación son únicos en el equipo sin distinguir mayúsculas (decisión del usuario tras el diseño; ver D-32).
- Cambio SDD `player-domain` archivado. Verificación: PASS WITH WARNINGS, 0 críticos, 266 tests del dominio en verde (771 en total). Avisos: los nombres de algunas funciones difieren del texto del spec (se siguió el diseño).

---

## [x] 1.3 · Motor de minutos basado en eventos

**Objetivo.** Derivar reloj, intervalos y minutos a partir de los eventos del partido
(D-11).

**Cambio SDD.** `match-events`

**Entregables.**
- Eventos: alineación, inicio/pausa/reanudación/fin de periodo, cambio y correcciones.
- Reloj calculado desde instantes recibidos como datos; deshacer fin de periodo.
- Minutos por jugador y orden de menos a más tiempo.
- Avisos de reglas de cambios que nunca bloquean.
- Puerto del almacén de eventos, para que la Fase 3 solo cambie el adaptador.

**Depende de.** 1.1, 1.2.

**Revisar.**
- Ejecutar `pnpm test` y ver en verde los tests del motor de minutos.
- Revisar un test de un partido completo con pausas y cambios y comprobar a mano los minutos.
- Confirmar que un cambio fuera de las reglas genera un aviso y no un error.

**Prompt de arranque.**

```text
/gentle-sdd-new match-events
Paso 1.3 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: derivar reloj, intervalos y minutos a partir de los eventos del partido (D-11).
Entregables: eventos que solo se añaden (alineación, inicio, pausa, reanudación y fin de
periodo, cambio y correcciones como eventos nuevos); reloj calculado desde instantes recibidos
como datos (el dominio no lee relojes), cada periodo empieza en 0 y se puede deshacer un fin de
periodo; minutos solo con el reloj en marcha y orden de menos a más tiempo; avisos de las
reglas de cambios que nunca bloquean (D-10); y el puerto del almacén de eventos, para que la
Fase 3 solo cambie el adaptador (D-12). Referencia de ideas, nunca código: gestorMinutosRFAF (D-15).
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- Cambio SDD `match-events` implementado en `src/domain/match/`, `src/application/match/` y `src/infrastructure/memory/`, en la rama `feature-1-core` (9 commits de código por unidad de trabajo y 3 de documentación, sin subir). Decisión: D-33.
- Entregables: eventos que solo se añaden con anulaciones (`void`), orden canónico y reloj por periodo calculado desde instantes recibidos como datos, con deshacer fin de periodo; minutos por jugador solo con el reloj en marcha, orden de menos a más tiempo y reparto equitativo (`fairShareSeconds`); avisos de las reglas de cambios que nunca bloquean; `checkAppend` y `projectMatch`; puerto `MatchEventStore` con su suite de contrato y el caso de uso `recordMatchEvent` (que entra en este paso y no en el 1.7).
- El dominio solo devuelve errores al añadir un evento imposible (`checkAppend`); la proyección nunca falla con un registro estructuralmente válido y convierte lo que ya esté guardado y no cumpla una regla en avisos (`void-ignored`, `lineup-after-start`).
- El adaptador en memoria vive en `src/infrastructure/memory/` y no en `application` (ver el registro de desviaciones). Una excepción acotada de ESLint deja que los tests de `src/application/**` lo importen.
- Interpretaciones del diseño que se fijaron al aplicar: el aviso `reentry` solo salta cuando el formato tiene `reentry === false`; un jugador quitado de la convocatoria que ya jugó conserva sus minutos; el aviso `period-over-duration` usa el id del evento `period-started` de ese periodo.
- Los avisos `max-substitutions` solo existen en modo `limited` (D-31). Con 0 convocados el reparto equitativo es 0.
- Tests: 935 en total con `pnpm test`; `pnpm lint` y `pnpm typecheck` en verde. Cada comportamiento se probó antes de escribirse (Strict TDD) con al menos dos casos; el partido completo (dos periodos, una pausa y tres cambios) se comprueba contra segundos calculados a mano.
- Cambio SDD `match-events` archivado. Verificación: PASS WITH WARNINGS, 0 críticos; 74 ficheros y 935 tests en verde, y `pnpm lint`, `pnpm typecheck` y `pnpm build` con código de salida 0 en `e381a71`.
- Remediación tras la primera verificación (commit `e381a71`, solo tests): los tests de las tareas 1.1 y 8.3 pasan a demostrar que fallan con mutaciones del código. La primera verificación se dio por fallida por un error de proceso (el informe tenía valores de muestra; el código estaba bien); con autorización del usuario se reinició su registro y se repitió sobre `e381a71`. La especificación se reformateó con encabezados `### Requirement:` y `#### Scenario:` sin cambiar su contenido.
- Aviso que queda abierto: la evidencia RED de las demás tareas la declaró la aplicación y no se volvió a observar en la verificación.

---

## [x] 1.4 · Goles y marcador

**Objetivo.** Goles propios y del rival y marcador derivado (D-13).

**Cambio SDD.** `goals`

**Entregables.**
- Gol propio con goleador (también invitados) y minuto; gol rival solo con minuto.

**Depende de.** 1.3.

**Revisar.**
- Ejecutar `pnpm test` y ver en verde los tests de goles.
- Confirmar en los tests que el marcador sale de los eventos y que un invitado puede marcar.

**Prompt de arranque.**

```text
/gentle-sdd-new goals
Paso 1.4 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: goles como eventos del partido y marcador derivado (D-13).
Entregables: gol propio con goleador (también invitados) y minuto; gol rival solo con minuto;
marcador calculado desde los eventos, nunca guardado. Sin asistencias.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- Cambio SDD `goals` implementado en `src/domain/match/` (con una prueba nueva en `src/application/match/`), en la rama `feature-1-core`: 4 commits de código por unidad de trabajo y 3 de documentación, sin subir. Decisión: D-34.
- Entregables: eventos `goal-scored` (goleador, también invitados, o gol en propia puerta del rival) y `opponent-goal-scored` (solo minuto), ambos anulables; `projectMatch` devuelve `score` y `goals` derivados de los eventos, nunca guardados, sin asistencias ni cuenta por jugador. Minuto calculado sin tope (reloj parado en 25:00 da 26) o manual, que manda sin avisar si difiere.
- `checkAppend` rechaza la atribución rota, el `minute` mal formado y el gol anterior al inicio del partido (`match-not-started`); la proyección avisa de lo demás (`clock-not-running`, `scorer-not-on-field`, `manual-minute-period`) y es total con registros guardados rotos (`goal-before-start` y `goal-ignored` ignoran el gol; `manual-minute-ignored` lo cuenta con el minuto calculado).
- Interpretaciones del diseño que se fijaron al aplicar: el aviso `scorer-not-on-field` solo lleva el `eventId` (el diseño, que prevalece sobre la especificación, lo deja sin carga); un indicador `opponentOwnGoal` guardado que no sea booleano se trata como atribución rota; los goles se ordenan por instante y, en empate, por `sequence`.
- Tests: 1001 en total con `pnpm test` (66 nuevos); `pnpm lint` y `pnpm typecheck` en verde. Cada comportamiento se probó antes de escribirse (Strict TDD). Los casos de gol guardado inválido se construyen directamente en el registro, porque `checkAppend` los hace inalcanzables.
- Cambio SDD `goals` archivado. Verificación: PASS WITH WARNINGS, 0 críticos; 1001 tests en verde (935 antes del cambio), y `pnpm lint`, `pnpm typecheck` y `pnpm build` con código de salida 0 en `38a2d7e`. Las especificaciones principales quedan en Engram como `sdd/specs/match-events` y `sdd/specs/match-goals`, con la reconciliación del diseño aplicada.
- Avisos que quedan abiertos (no son defectos): el escenario G2 (`at` no entero en un gol) solo lo cubre la validación común, sin prueba propia con un gol; y las pruebas de proyección de las tareas 3.5, 3.6 y 4.1 pasaron al llegar, sin fase RED observada.
- Pendiente (resuelto en el paso 1.8): el marcador no valida que el goleador sea del equipo o un invitado del partido; el validador existe desde el 1.8 en `src/application/match/participants.ts` (D-38) y lo usará el paso 1.9.

---

## [x] 1.5 · Acceso, roles y multiequipo

**Objetivo.** Auth de Supabase sin registro público, roles y aislamiento por equipo
(D-05).

**Cambio SDD.** `auth-teams`

**Entregables.**
- Administrador que invita a mano a los entrenadores; políticas RLS por equipo.
- Cierra D-18.

**Depende de.** 0.3.

**Revisar.**
- Entrar como administrador y dar acceso a un entrenador de prueba.
- Entrar como ese entrenador y comprobar que solo ve sus equipos.
- Comprobar que no existe ninguna página de registro público.

**Prompt de arranque.**

```text
/gentle-sdd-new auth-teams
Paso 1.5 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Antes de nada, pídeme que cierre D-18 (una cuenta por entrenador o una cuenta compartida del
club) y regístralo en docs/DECISIONS.md con mi respuesta; no sigas sin ella.
Objetivo: Auth de Supabase sin registro público, roles y aislamiento por equipo (D-05).
Entregables: administrador que da acceso a mano a los entrenadores; entrenadores que solo ven y
gestionan sus equipos; políticas RLS por equipo con tests; decisión de si el navegador habla con
Supabase o todo pasa por el servidor. Las familias no tienen cuenta (D-07).
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- Cambio SDD `auth-teams` implementado en `feature-1-core` (un PR con `size:exception`, tres grupos de commits por rebanada, sin subir). Rebanadas 1 (esquema, RLS, pgTAP y CI), 2 (cliente de servidor, composición, Proxy, inicio de sesión y mis equipos) y 3 (administración) y fase 4 (documentación y verificación final) aplicadas. Decisiones: D-35 (acceso, roles y aislamiento por equipo), D-23 (raíz de composición, cerrada) y enmienda de D-26 (la CI pasa a `checks`, `e2e` y `db`); D-18 ya estaba cerrada.
- Verificaciones de la fase 0 (2026-12-10, contra la pila local de Supabase y la documentación instalada): (0.1) `@supabase/ssr` 0.12 usa `createServerClient` con `cookies: { getAll, setAll(cookiesToSet, headers) }` y su README refresca la sesión con `getClaims()` antes de adjuntar las cookies a la respuesta; el Proxy de Next 16 usa el entorno Node.js por defecto y la documentación recomienda `server-only` en los módulos de servidor, así que el import en el bundle del Proxy se comprobará al implementar la tarea 2.4. (0.2) `auth.admin.updateUserById` con `ban_duration: '876000h'` bloquea el inicio de sesión (`user_banned`) y el refresco de un token existente; con `'none'` se reactiva (`banned_until` vuelve a vacío); cambiar la contraseña por el endpoint de administración revoca los refresh tokens existentes (`refresh_token_not_found`), así que no hace falta `auth.admin.signOut` y no hay desviación. El access token ya emitido sigue siendo válido hasta 1 h, por eso las funciones auxiliares de RLS comprueban además `banned_until`. (0.3) `supabase test db` (CLI 3.5) ejecuta pgTAP 1.3.3 contra la pila local; el contenedor de la base es `supabase_db_gestiona-equipo`.
- Desviación del diseño de la propuesta: las funciones auxiliares de RLS viven en un esquema nuevo `app_rls` (no en `app_private`), con `usage` y `execute` solo para `authenticated`, para mantener D-25 intacto (`app_private` sigue sin ningún grant a roles de la API; lo comprueba un test estático sobre todas las migraciones).
- Rebanada 1: migración `20261210160000_auth_teams.sql` (tablas `teams`, `memberships`, `profiles`, `app_private.club_admins`, disparador `handle_new_user`, políticas por equipo; borrar un equipo con membresías está restringido y borrar un usuario de Auth elimina en cascada membresías y perfil), 6 archivos pgTAP en `supabase/tests/database/` (97 aserciones), `pnpm test:db`, trabajo `db` en CI (D-26 ampliado: `checks`, `e2e`, `db`; el trabajo `e2e` pasa a 25 min y arranca Supabase local), `scripts/local-supabase-env.ts` y `minimum_password_length = 10` en `supabase/config.toml`.
- Rebanada 2 (2026-12-10): clientes de Supabase solo de servidor (`src/infrastructure/supabase/*`, todos con `import "server-only"`), raíz de composición `src/composition/` (cierra D-23 en código; la decisión se registra en la fase 4), casos de uso de acceso en `src/application/access/` con adaptador en memoria, `src/proxy.ts`, pantallas `/entrar` (inicio y cierre de sesión) y `/equipos` (mis equipos con estado vacío) y `tests/e2e/auth.spec.ts`. Resultado de la verificación pendiente de la fase 0: `server-only` se importa sin problema en el bundle del Proxy (`pnpm build` compila y el e2e ejecuta el Proxy real).
- Desviaciones de la rebanada 2: (a) el `matcher` del Proxy es estrecho (`/entrar`, `/equipos/:path*`, `/admin/:path*`) en lugar de «todo menos estáticos»: `/` y `/muestrario` quedan fuera del Proxy y la prueba de humo desplegada no depende de Supabase; (b) las cookies de sesión van `HttpOnly` (y `Secure` en producción) porque el navegador no tiene cliente de Supabase; (c) la verificación de sesión en páginas usa `getUser()` y no `getClaims()`, para ver los bloqueos al instante; el Proxy sí usa `getClaims()`; (d) `signOut` es de ámbito `local` (cerrar sesión en un móvil no la cierra en el resto); (e) `ActionButton` gana la propiedad `submit` y se añade `TextField` como componente de formulario.
- Los e2e con autenticación crean y banean cuentas ficticias con la clave secreta, así que `tests/e2e/support/supabase-env.ts` se niega a ejecutarse contra un proyecto que no sea local; en local, `playwright.config.ts` pasa al servidor las tres variables de la pila local (no las de `.env.local`). La comprobación visual de `/entrar` y `/equipos` se hizo con capturas de Playwright a 390 px en tema claro y oscuro (el MCP de Playwright no estaba disponible en la sesión de implementación).
- Rebanada 3 (2026-12-10): administración del club. Casos de uso en `src/application/access/{coach-accounts,team-admin,admin-guard,admin-ports,format-options}.ts` (cada uno comprueba el rol antes de tocar un puerto y convierte cualquier error del backend en `unavailable`, sin texto del proveedor), adaptadores `src/infrastructure/supabase/{admin,coach-accounts,memberships,team-catalog}.ts` (`admin.ts` es el único módulo que lee `SUPABASE_SECRET_KEY`; lo comprueba `tests/architecture/secret-key.test.ts`), cableado en `src/composition/admin.ts` (el cliente de clave secreta se crea una sola vez y solo cuando una petición de un administrador llega al adaptador de cuentas) y pantallas bajo `/admin`: `/admin/entrenadores` (lista con las cuentas desactivadas marcadas), `/admin/entrenadores/nuevo`, `/admin/entrenadores/[userId]` (cambiar contraseña, desactivar o reactivar), `/admin/equipos`, `/admin/equipos/nuevo` (formato F7, F8 o F11 validado con `validateMatchFormat`) y `/admin/equipos/[teamId]` (asignar y quitar entrenadores). `tests/e2e/admin.spec.ts` cubre S-CA-5, 6, 9, 10 y 16 contra la pila local; `globalSetup` crea el administrador ficticio y lo promueve con el SQL de arranque documentado a través de `docker exec`.
- Desviaciones de la rebanada 3: (a) nueva migración `20261210180000_admin_directory.sql` con `app_rls.club_admin_ids()` y su envoltorio `public.club_admin_ids()` (`security invoker`, solo `authenticated`; devuelve los administradores únicamente a un administrador activo): sin ella el servidor no podía saber si otra cuenta es administrador y, por tanto, no podía impedir desactivarla; `04_anon` pasa de tres a cuatro funciones en `app_rls` y se añade `07_admin_directory.test.sql`; (b) el administrador tampoco puede cambiar la contraseña de otra cuenta de administrador (el diseño solo hablaba de desactivar): evita que un administrador tome la cuenta de otro; (c) la lista de `/admin/entrenadores` incluye también las cuentas de administrador (marcadas), no solo las de entrenadores; (d) tras un error o un aviso, las acciones simples (desactivar, reactivar, asignar, quitar) redirigen con un código corto en la URL (`?aviso=`, `?error=`) que solo se traduce a texto si está en una lista cerrada; (e) las páginas de datos se apoyan en la comprobación del propio caso de uso y las que no leen datos (`/nuevo`) y el layout llaman a `requireAdmin()`, porque un layout no se vuelve a ejecutar en la navegación del cliente.
- Fallo encontrado por el e2e y corregido en esta rebanada: con la sesión de un entrenador revocada (cambio de contraseña o desactivación) el Proxy, que solo verifica el access token en local, seguía viendo al visitante como autenticado y la página, que consulta al servidor de Auth, lo mandaba a `/entrar`: bucle de redirecciones hasta que caducaba el token (hasta 1 h). Ahora las páginas redirigen a `/entrar?sesion=caducada`, el Proxy deja ver el inicio de sesión con esa marca exacta y la pantalla explica que la sesión ha caducado.
- Cada inicio de sesión cuenta para el límite de GoTrue (30 por 5 minutos por IP): `admin.spec.ts` hace 8 y reutiliza contextos de navegador para no agotarlo.
- Cierre del paso (fase 4, 2026-12-10). Documentos actualizados: `docs/DECISIONS.md` (D-35, D-23 pasa a «Tomadas», enmienda de D-26), `docs/ARCHITECTURE.md` (acceso y roles, capas, mapa de carpetas, SQL del primer administrador, CI y tabla «Abierto») y `docs/DESIGN-ROADMAP.md` (componentes nuevos). `.env.example` ya lleva los tres nombres de variables (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`) y no cambia.
- Revisión visual con el MCP de Playwright (hecha por el orquestador) a 390 px en tema claro y oscuro sobre todas las pantallas de administración: `AdminNav` desbordaba la pantalla y se corrigió en `1f9de15`.
- Cuestiones menores abiertas (no bloquean el paso): falta `favicon.ico` (el 404 ya existía antes de este paso); el e2e deja cuentas bloqueadas `baja-*` en la base local en cada ejecución; Chrome muestra un aviso detallado por no haber un campo de usuario en el formulario de cambio de contraseña.
- **Pasos manuales en producción (los hace la persona, antes de usar la administración desplegada):** (1) en el panel de Supabase alojado, `Authentication`: desactivar el registro público y fijar la longitud mínima de contraseña en 10 (`config.toml` solo vale en local); (2) en Vercel, añadir `SUPABASE_SECRET_KEY` como variable de entorno solo de servidor; (3) aplicar las migraciones (`migrations.yml` lo hace al fusionar en `main`); (4) crear el primer administrador con el SQL de `docs/ARCHITECTURE.md` (sección «Acceso y roles»). Añadir también el comprobante `db` a las reglas de protección de `main` (D-26).
- Verificación final de la fase 4 (2026-12-10): `pnpm lint`, `pnpm typecheck` y `pnpm build` con código de salida 0; `pnpm test` 127 archivos y 1323 tests en verde; `pnpm test:db` 7 archivos y 108 aserciones pgTAP en verde; `pnpm test:e2e` 35 de 35 en verde contra la pila local de Supabase.

---

## [x] 1.6 · Gestión de equipos y plantilla

**Objetivo.** Primera interfaz: crear equipos, configurar formato y reglas y gestionar
jugadores.

**Cambio SDD.** `team-management`

**Entregables.**
- Pantallas de equipo y plantilla con persistencia en Supabase.
- Equipaciones (añadir, renombrar, archivar y recuperar), posición opcional del jugador, orden de la plantilla (manual, por posición o por dorsal, recordado en el dispositivo) y archivo con recuperación (D-36; amplía D-08).
- Comprobación visual con el MCP de Playwright.

**Depende de.** 1.2, 1.5, D.1, D.2.

**Revisar.**
- Abrir la app en el móvil, crear un equipo de F7 y comprobar los valores sugeridos.
- Añadir jugadores con dorsales distintos en cada equipación.
- Recargar la página y comprobar que todo sigue guardado.

**Prompt de arranque.**

```text
/gentle-sdd-new team-management
Paso 1.6 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Antes de nada, comprueba que D.1 y D.2 están hechos en docs/DESIGN-ROADMAP.md; si no, para y avísame.
Objetivo: primera interfaz para crear equipos, configurar formato y reglas de cambios y
gestionar la plantilla (D-08, D-09, D-10).
Entregables: pantallas de equipo y plantilla (dorsal por equipación, posición opcional, orden
recordado en el dispositivo, archivo y recuperación de jugadores y equipaciones) con
persistencia en Supabase y RLS de 1.5. La interfaz usa el sistema de diseño de D.2, primero el
móvil, y se comprueba con el MCP de Playwright en tema claro y oscuro y en anchos de móvil y
escritorio.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- Cambio SDD `team-management` implementado en `feature-1-core` (un PR con `size:exception`, tres grupos de commits por unidad de trabajo, sin subir). El paso **sigue en `[ ]`**: pasa a `[x]` cuando el cambio esté archivado. Decisiones: D-36 (datos, permisos, archivo, recuperación y orden recordado), enmienda de D-08 (posición opcional), cierre de D-24 (la interfaz recibe los valores del dominio por `src/application/team/presentation.ts`) y enmienda de D-32 (desaparece la poda de dorsales).
- Respuestas del usuario durante el diseño (2026-12-10): el administrador edita las plantillas de todos los equipos; archivar es reversible y la pantalla de recuperación entra en este paso; posiciones PT, DEF, MED y DEL; orden manual por defecto y el último orden elegido se recuerda por dispositivo (cookie `squad-sort`, sin guardarlo en la cuenta); el dorsal repetido avisa y no bloquea; el equipo nace con su primera equipación y un equipo anterior sin equipaciones recibe un aviso permanente.
- Unidad 1 (`e630a47`..`e5c8cd5`, 8 commits): migración `20261211090000_team_squad.sql` (tablas `kits`, `players` y `player_kit_numbers` con RLS, cuatro funciones `security invoker`), pgTAP 08, 09 y 10, dominio (posición, `sortSquad`, `moveInOrder`, `numberClashes`, `archiveKit`), capa `src/application/team/`, almacenes de Supabase y en memoria, y cableado en `src/composition/team.ts`.
- Unidad 2 (`67b3ba3`..`39ea7b6`, 4 commits): campos de formulario compartidos, alta de equipo con la primera equipación, página del equipo con sus equipaciones, pantalla `/formato` solo para administradores y «Archivados» con «Recuperar» para equipaciones.
- Unidad 3 (`ddeef63`..`fc4e672` y el commit de documentación): plantilla (`/equipos/[teamId]/plantilla`, `nuevo` y `[playerId]`) con orden recordado, «Subir» y «Bajar», aviso de dorsal repetido y «Archivados» con «Recuperar» para jugadores; `tests/e2e/team-management.spec.ts` (8 pruebas: flujo del entrenador, orden recordado tras recargar, archivar y recuperar, `/formato` denegado a un entrenador, 404 de otro equipo, y tamaño de objetivos y desbordamiento en 390 y 1440 px, claro y oscuro).
- Desviaciones y detalles de la unidad 2: (a) se añade el renombrado de equipaciones, que la lista de tareas no pedía de forma explícita; (b) `PresetField` pasa a `ChoiceField` en `src/app/_components/` y `FormMessage` se promueve a componente compartido; (c) las pantallas del equipo usan formularios de componente de servidor con redirección tras el envío (sin `useActionState`): un único código cerrado en `?error=` (el primer error) y valores no conservados tras un rechazo (la página recarga los guardados); los códigos viven en `src/app/equipos/[teamId]/_messages.ts`; (d) un entrenador que abre `/formato` no llega a leer nada: vuelve al equipo con `?error=sin-permiso`, un identificador mal formado da 404; (e) la confirmación de archivar una equipación vive en la URL (`?confirmar=archivar&equipacion=<id>`) y solo se ofrece si hay más de una activa (con una sola, el texto «Es la única equipación activa: no se puede archivar.»); (f) la nota de `/formato` es fija: «Los partidos ya creados conservan el formato con el que se crearon.»; (g) la página `/admin/equipos/[teamId]` gana enlaces a Plantilla, Formato y reglas y Equipaciones, y cada equipo de `TeamList` enlaza a `/equipos/{id}`; (h) el muestrario gana la sección «Campos de formulario».
- Desviaciones y detalles de la unidad 3: (a) `ActionButton` gana `ariaLabel` para que cada «Recuperar» de una lista tenga nombre propio; (b) los códigos nuevos son `jugador-nombre-obligatorio`, `jugador-nombre-largo`, `posicion-invalida`, `dorsal-invalido` y el aviso `dorsal-repetido` (`failureCode` recibe el sujeto: equipo o jugador, porque el campo `name` vale para los dos); (c) archivar un jugador es directo (sin confirmación) porque es reversible; (d) los botones de la plantilla miden 56 px; (e) el e2e de la plantilla se escribió después de las pantallas (las páginas ya tenían pruebas unitarias en rojo antes de implementarlas): no hay RED del e2e, que pasó a la primera.
- Tarea 3.8 (comprobación visual con el MCP de Playwright, 390 y 1440 px, claro y oscuro, de `NumberField`, el selector de límite, `SquadRow` y las cuatro pantallas): hecha por el orquestador el 2026-12-10. Encontró cuatro defectos visuales menores (margen lateral de los botones ajustados al texto, columna de dorsal de ancho variable, grupos de orden sin título visible y sangría de la pista del interruptor), corregidos en `b5b997a` con la opción `hug` de `ActionButton`, el ancho fijo del dorsal y leyendas visibles; las capturas se repitieron y los resultados están en `docs/DESIGN-ROADMAP.md` (commit `6a81b81`). La parte automática (desbordamiento y tamaño de objetivos) está en el e2e.
- Verificación final (2026-12-10, `sdd-verify`: PASS con avisos, sin críticos): `pnpm lint` y `pnpm typecheck` limpios; `pnpm test` 157 archivos y 1564 tests en verde; `pnpm test:e2e` 43 de 43 en verde contra la pila local; `pnpm test:db` 10 archivos y 167 aserciones pgTAP en verde. Una ejecución completa previa de `pnpm test` falló una vez en `layer-boundaries.test.ts` («domain cannot import react») y pasó al repetirla: inestable con carga.
- Tamaño: el cambio entero (unidades 1 a 3 y las correcciones visuales) añade unas 6200 líneas y borra unas 170 en 118 archivos, casi todo pruebas, pgTAP y especificaciones. Ver el registro de desviaciones.
- Documentos actualizados en la unidad 3: `docs/ROADMAP.md` (esta nota, el alcance y el prompt del paso, y el registro de desviaciones), `docs/DECISIONS.md` (D-08 enmendada, D-24 cerrada, D-32 enmendada, D-36 nueva e índice), `docs/ARCHITECTURE.md` (capa `application/team`, almacenes, funciones, rutas y mapa de carpetas) y `docs/DESIGN-ROADMAP.md` (componentes nuevos, desviaciones y resultados de la revisión visual con el MCP de Playwright).
- Cambio SDD `team-management` archivado el 2026-12-10.

---

## [x] 1.7 · Partidos y calendario manual

**Objetivo.** Crear partidos a mano (rival, fecha, local/visitante, equipación) y ver el
calendario.

**Cambio SDD.** `match-calendar`

**Entregables.**
- Calendario del equipo con partidos próximos y jugados.
- Formato del partido heredado del equipo y modificable.
- Hora de inicio opcional en hora de Madrid, equipación opcional, jornada y competición opcionales, y archivo con recuperación (D-37).

**Depende de.** 1.6.

**Revisar.**
- Abrir la app en el móvil y crear dos partidos, uno pasado y otro futuro.
- Ver cada uno en su lista (próximos o jugados) del calendario.
- Cambiar la duración de un partido y comprobar que el equipo conserva la suya.

**Prompt de arranque.**

```text
/gentle-sdd-new match-calendar
Paso 1.7 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: crear partidos a mano y ver el calendario del equipo.
Entregables: partido con rival, fecha, local o visitante y equipación; formato heredado del
equipo y modificable en el partido (D-09); calendario con partidos próximos y jugados; hora
opcional en hora de Madrid, jornada y competición opcionales, y archivo con recuperación. El
modelo no depende de la RFAF: el importador (Fase 2) solo será otra fuente (D-04).
Comprobación visual con el MCP de Playwright en móvil y escritorio.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- Cambio SDD `match-calendar` implementado en `feature-1-core` (un PR con `size:exception`, 10 commits de código por unidad de trabajo más los de documentación, sin subir). El paso **sigue en `[ ]`**: pasa a `[x]` cuando el cambio esté archivado. Decisión: D-37 (modelo del partido, hora de Madrid, formato congelado, equipación, archivo y permisos).
- Respuestas del usuario (2026-12-10): equipación opcional (preseleccionada si hay exactamente una activa; se admiten equipos sin equipaciones); hora opcional en hora de Madrid; próximos y jugados por día de Madrid frente a un `now` inyectado, y los partidos de hoy siguen en «Próximos» hasta la medianoche; editar, archivar y recuperar, sin borrar, y un partido archivado no se edita hasta recuperarlo; jornada (1 a 99) y competición opcionales; una página `/equipos/[teamId]/partidos` con secciones; solo Supabase; por partido solo se cambian los campos de D-09, con instantánea congelada; cualquier miembro del equipo gestiona los partidos; la hora inexistente por el cambio de hora se rechaza y la ambigua toma la primera aparición; guardar `match_date` más `kickoff_at` nulo con comprobación de coherencia.
- Dominio y aplicación (`12425fd`, `ec99d7c`): `Match`, `createMatch` y `splitCalendar` en `src/domain/match/` (`MatchId` se mueve desde `domain/player`); en `src/application/match/`, `madrid-time.ts` (conversión con `Intl`), el puerto `MatchStore` con su suite de contrato, `Clock` y los casos de uso `listCalendar`, `getMatch`, `saveMatch`, `archiveMatch` y `restoreMatch`; prueba de arquitectura `tests/architecture/match-source-independence.test.ts`.
- Persistencia y composición (`9d8802f`, `64c7a9d`, `3efc787`, `190149b`): adaptador de Supabase y en memoria, migración `20261212090000_matches.sql` (tabla `matches` con RLS, sin `DELETE`), pgTAP 11 y 12, y cableado en `src/composition/match.ts` con el reloj del sistema. `190149b` corrige `archived_at`, que ahora pone la hora de la base de datos y no la del cliente.
- Interfaz y e2e (`2b66fc0`, `3874169`, `a01282a`, `2aea512`): calendario `/equipos/[teamId]/partidos` con «Próximos», «Jugados» y «Archivados», alta en `/nuevo`, edición en `/[matchId]` (solo lectura con «Recuperar partido» si está archivado), enlace «Partidos» en la página del equipo, campos de fecha y hora en `TextField` y códigos nuevos en `_messages.ts`; `tests/e2e/match-calendar.spec.ts` (8 pruebas: estados vacíos, partido futuro y pasado, hora por confirmar, hora inexistente del 2027-03-28 a las 02:30, cambio de duración que conserva el formato del equipo, archivar, «Ver» y «Recuperar», tamaño de objetivos y desbordamiento en 390 y 1440 px, y 404 de otro equipo).
- Desviaciones y detalles: (a) `MatchStore.find` devuelve `{ match, archived }` en lugar de `Match | null`, porque el dominio no tiene marca de archivado; (b) editar un partido archivado responde como no encontrado, sin código propio; (c) los límites de la interfaz (`ROUND_BOUNDS`, `COMPETITION_MAX_LENGTH`) llegan por `src/application/team/presentation.ts`, como en D-24; (d) tras un guardado rechazado el formulario vuelve vacío con `?error=` (igual que `PlayerForm` en 1.6); (e) el e2e no lleva `@smoke` porque la ejecución de humo no tiene base de datos; (f) el adaptador de Supabase se prueba con un cliente falso y la semántica SQL con pgTAP, no con la suite de contrato contra una base real; (g) la validación del goleador pendiente de D-34 pasa al paso 1.8. Ver el registro de desviaciones.
- Comprobación visual con el MCP de Playwright (2026-12-11, 375×812 y 1280×800): hecha por el orquestador. Encontró un defecto (el botón «Recuperar partido» de la página de un partido archivado no tenía margen lateral ni se estiraba), corregido en `2aea512`. Resultados en `docs/DESIGN-ROADMAP.md`.
- Pruebas (2026-12-11): `pnpm lint` y `pnpm typecheck` limpios; `pnpm test` 176 archivos y 1839 tests en verde; `pnpm test:e2e` 51 de 51 en verde contra la pila local (8 nuevas); `pnpm test:db` 12 archivos y 211 aserciones pgTAP en verde; `pnpm build` correcto. Cada comportamiento se probó antes de escribirse (Strict TDD); las tablas del cambio de hora se ejecutaron también con `TZ=UTC` y otras zonas del proceso.
- Tamaño: unas 4200 líneas cambiadas en 66 archivos frente al presupuesto de 800, casi todo pruebas y pgTAP. Ver el registro de desviaciones.
- Documentos actualizados: `docs/ROADMAP.md` (esta nota, el alcance y el prompt del paso, el prompt del 1.8, la nota pendiente del 1.4 y el registro de desviaciones), `docs/DECISIONS.md` (D-37 nueva e índice), `docs/ARCHITECTURE.md` y `docs/DESIGN-ROADMAP.md`.
- Verificación final (2026-12-11, `sdd-verify`: PASS con avisos, sin críticos). El aviso sobre el formato de los encabezados de la especificación se resolvió antes de archivar; quedan como seguimiento la suite de contrato de `MatchStore` contra una base real y el `on delete cascade` de `matches.team_id`.
- Cambio SDD `match-calendar` archivado el 2026-12-11.

---

## [x] 1.8 · Alineación y partido en vivo

**Objetivo.** Registrar un partido en directo (D-11).

**Cambio SDD.** `live-match`

**Entregables.**
- Alineación inicial con invitados (solo antes del saque), reloj con pausa y fin de periodo con confirmación y deshacer, cambios en vivo por dos toques o arrastre.
- Tiempo de cada jugador con marca de «necesita minutos» (contorno discontinuo y texto, no solo color); wake lock.
- El reloj sobrevive a recargas y al bloqueo de pantalla.
- Persistencia en Supabase con eventos que solo se añaden (D-38).
- Validación del goleador en la aplicación: debe ser del equipo o un invitado del partido (pendiente de D-34, aplazada desde el 1.7). Sin botones de gol: llegan en el 1.9.

**Depende de.** 1.3, 1.7.

**Revisar.**
- Abrir la app en el móvil, poner la alineación, arrancar el reloj y hacer dos cambios.
- Bloquear la pantalla un minuto, desbloquear y comprobar que el reloj sigue bien.
- Pausar, terminar el periodo, deshacerlo y comprobar los minutos y los colores.

**Prompt de arranque.**

```text
/gentle-sdd-new live-match
Paso 1.8 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: registrar un partido en directo con el motor de eventos de 1.3 (D-11).
Entregables: alineación inicial con invitados creados antes del saque; reloj con pausa y
reanudación manuales, fin de periodo y deshacer fin de periodo; cambios en vivo; tiempo
acumulado de cada jugador con marca de «necesita minutos» (no solo por color); wake lock; el
reloj sobrevive a recargas y al bloqueo de pantalla porque se calcula desde instantes guardados. Las reglas de cambios avisan, no
bloquean (D-10). El partido usa su formato congelado (D-37), no el del equipo. La aplicación
valida que el goleador sea del equipo o un invitado del partido (pendiente de D-34, aplazado
desde 1.7). Comprobación con el MCP de Playwright en ancho de móvil.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**

- Hecho (2026-12-11, cambio SDD `live-match`, 11 commits en `feature-1-core`): persistencia de eventos e invitados en Supabase (`3e7a7a6`: `match_events` y `match_guests` solo con `SELECT` e `INSERT`, disparador de solo añadir, RPC `append_match_event`, pgTAP 13 a 15), adaptadores y `pnpm test:integration` con su paso en CI (`e0c7748`), invitados (`3b73a9a`), `isOwed` y `OWED_RULE` en el dominio (`8947c74`), núcleo de aplicación en vivo (`dd43841`: `parse-event`, `event-allowlist`, `participants`, `live-match`, `live-view`, mensajes), cableado y rutas `alineacion` y `directo` con Server Actions (`4e34cf0`), consola, editor de alineación, formulario de invitado y hooks (`43944a0`), e2e con capturas (`97fb138`) y documentación. Decisión: D-38.
- Respuestas del usuario: invitados y convocatoria fijos en la alineación (sin editar ni quitar y sin añadir al banquillo tras el saque); regla de «necesita minutos» como el prototipo `reference.html` (provisional: 40 % del reparto, mínimo 2'); el texto «necesita minutos» queda solo para lectores de pantalla con una leyenda visible en la tabla de minutos; sin protección entre varios dispositivos hasta el paso 3.3.
- Desviaciones y detalles: (a) el análisis del evento reutiliza `TeamFailure.invalid` en lugar del `invalid-event` del diseño; (b) el reintento idempotente se comprueba antes de la lista de eventos admitidos, para que reenviar una alineación o una anulación ya guardadas no se rechace; (c) `MatchClock` solo gana `disabled`: la confirmación de fin de periodo y «Deshacer» viven en `PeriodControls`; (d) el e2e usa un partido sembrado con eventos a los 12:30 en lugar de `page.clock`, porque prueba mejor que el reloj sale de los instantes guardados; (e) las capturas se guardan solo con `E2E_EVIDENCE=1`; (f) el MCP de Playwright no conectó (ver el registro de desviaciones). Ver el registro de desviaciones.
- Comprobación visual: el MCP de Playwright falló al conectar en las tres sesiones del cambio, así que se revisaron a mano las capturas del e2e (360, 390 y 1440 px, claro y oscuro) y no se encontraron defectos. Antes del cierre, como el MCP siguió sin conectar, la comprobación interactiva (teclado, toques, arrastre y consola del navegador a 360 y 390 px, claro y oscuro) se hizo con Playwright directo; encontró un error de hidratación en `directo`, corregido en `b4a807c`. Resultados en `docs/DESIGN-ROADMAP.md`.
- Pruebas (2026-12-11): `pnpm lint` y `pnpm typecheck` limpios; `pnpm test` 203 archivos y 2165 tests en verde; `pnpm test:e2e` 69 de 69 en verde contra la pila local (18 nuevas); `pnpm test:db` 15 archivos y 302 aserciones pgTAP en verde; `pnpm test:integration` 2 archivos y 23 tests en verde; `pnpm build` correcto. Cada comportamiento se probó antes de escribirse (Strict TDD).
- Tamaño: unas 6400 líneas añadidas en 112 archivos frente al presupuesto de 800, casi todo pruebas, pgTAP y capturas; un único PR con commits por unidad de trabajo (`size:exception` autorizada de antemano). Ver el registro de desviaciones.
- Documentos actualizados: `docs/ROADMAP.md` (esta nota, el alcance y el prompt del 1.8, el prompt del 1.9, la nota pendiente del 1.4 y el registro de desviaciones), `docs/DECISIONS.md` (D-38 nueva, índice y avisos en D-33 y D-34), `docs/ARCHITECTURE.md` y `docs/DESIGN-ROADMAP.md`.
- Correcciones tras la verificación: la leyenda de la tabla de minutos ya no nombra el texto solo para lectores de pantalla (`b3529ee`) y el estado del wake lock es el mismo en el servidor y en la hidratación (`b4a807c`). Pruebas tras ellas: `pnpm test` 2166 tests y `pnpm test:e2e` 69 de 69 en verde.
- Verificación final (2026-12-11, `sdd-verify`: PASS con avisos, sin críticos; 35 de 35 requisitos y 38 de 38 escenarios). El primer intento de archivo se bloqueó porque la especificación escribía los requisitos como viñetas y el contador nativo veía cero; se reescribió con encabezados, sin cambiar su contenido, y se repitió la verificación. Quedan como seguimiento: el registro de progreso no guarda la tabla de TDD por tarea, el e2e siembra el partido en lugar de usar `page.clock` y el wake lock solo tiene pruebas unitarias. Riesgo para más adelante: dar permiso de `DELETE` sobre partidos o equipos abriría el borrado de eventos por la cascada que permite el disparador; añadir antes una prueba pgTAP.
- Cambio SDD `live-match` archivado el 2026-12-11.

---

## [x] 1.9 · Goles en vivo y correcciones manuales

**Objetivo.** Apuntar goles y corregir cambios olvidados con un minuto manual.

**Cambio SDD.** `match-corrections`

**Entregables.**
- Goles en vivo y marcador; correcciones como eventos nuevos.
- Los goles y los cambios manuales entran en la lista de eventos admitidos de `recordLiveEvent` (hoy los rechaza con `event-not-allowed`) y el goleador se valida con `participants.ts` del paso 1.8 (equipo o invitado de este partido, que ya existen fijos desde la alineación).
- Los cambios olvidados y los goles con minuto manual se colocan en el tiempo jugado de su periodo (D-39): los minutos y los avisos se recalculan como si el evento hubiera ocurrido entonces.
- Anular y recuperar goles y cambios, también después del final implícito del partido mientras no esté archivado.

**Depende de.** 1.4, 1.8.

**Revisar.**
- Abrir la app en el móvil y apuntar un gol propio (de un invitado) y uno del rival.
- Añadir después del partido un cambio olvidado con su minuto y comprobar los minutos recalculados.
- Comprobar que una corrección fuera de las reglas avisa pero se guarda.
- Anular un gol y un cambio de la lista de correcciones y recuperarlos.

**Prompt de arranque.**

```text
/gentle-sdd-new match-corrections
Paso 1.9 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: apuntar goles en vivo y corregir cambios olvidados con un minuto manual (D-11, D-13).
Entregables: botones de gol propio (goleador, también invitados, validado con el validador de
`src/application/match/participants.ts` del paso 1.8) y gol rival; admitir los goles y los
cambios manuales en la lista de eventos de `recordLiveEvent` (D-38); marcador en vivo; cambios y goles añadidos después con su minuto, colocados en el tiempo jugado de su periodo (D-39); anular y recuperar; toda corrección es un evento nuevo, nunca una
edición ni un borrado. Las reglas de cambios avisan, nunca bloquean las correcciones (D-10).
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**

- Hecho (2026-12-11, cambio SDD `match-corrections`, 7 commits de código en `feature-1-core`): evento `late-substitution` con sus avisos (`f0f4166`), colocación en el tiempo jugado y pliegue en dos pasadas (`f21de99`), goles con minuto manual evaluados en su minuto (`692b3fd`), aplicación: goles, cambios olvidados y anulación ampliada en la lista de eventos, validación del goleador y `corrections` en la vista (`9a7a07f`), componentes de goles, correcciones y anulación (`da512e8`), cableado en la consola (`ffd69ce`) y pruebas de integración y e2e (`c03a9b7`). Decisión: D-39, con enmiendas a D-33, D-34 y D-38.
- Respuestas del usuario (12 decisiones previas al diseño): cambio olvidado como evento propio con minuto manual en tiempo jugado y en cualquier periodo con aviso; minuto que supera lo jugado se ajusta con aviso; correcciones también tras el final implícito mientras el partido no esté archivado; anulación ampliada a goles y cambios, con recuperar; los goles con minuto manual se evalúan en su minuto (decisión 12, enmienda de D-34); las correcciones solo en línea.
- Desviaciones y detalles: (a) el dominio devuelve un error tipado para un destino de anulación desconocido o no anulable y la lista de eventos admitidos responde `undo-not-allowed`; se probaron las dos capas; (b) se añadió al cambio olvidado la regla de tiempo `at/match-not-started` (como en los goles), que la especificación no mencionaba; (c) `live-match.ts` no necesitó cambios: una prueba confirma que el reintento idempotente funciona con un cambio olvidado; (d) `manual-minute-period` pasa a significar periodo inerte, así que cambiaron las pruebas de D-34 que lo cubrían; (e) tras el final implícito, el reloj y los cambios en vivo se desactivan solo en la consola y el servidor los sigue admitiendo; (f) `placeManualMinute` vive en su propio archivo y se añadieron `WhenFields`, `correction-label` y `scorer-groups` fuera de la lista del diseño; (g) el MCP de Playwright no conectó (ver el registro de desviaciones).
- Comprobación visual: Playwright directo con las capturas del e2e a 360 y 390 px (claro y oscuro la lista). Encontró un defecto real: la etiqueta de «Anular» y «Recuperar» se recortaba a 360 px cuando la descripción ocupaba dos líneas; corregido con un contenedor `shrink-0` en `CorrectionList`, con una comprobación en el e2e que estaba en rojo antes y en verde después. Resultados en `docs/DESIGN-ROADMAP.md`.
- Pruebas (2026-12-11): `pnpm lint` y `pnpm typecheck` limpios; `pnpm test` 215 archivos y 2375 tests en verde; `pnpm test:integration` 25 tests en verde (2 nuevos); `pnpm test:e2e` 84 de 84 en verde (15 nuevas); no hay migración, así que no cambia `pnpm test:db`.
- Tamaño: unas 3800 líneas cambiadas (3773 añadidas y 124 eliminadas en el código, las pruebas y las capturas, sin contar esta documentación) frente al presupuesto de 800; un único PR con commits por unidad de trabajo (`size:exception` autorizada de antemano). Ver el registro de desviaciones.
- Documentos actualizados: `docs/ROADMAP.md` (esta nota, el alcance y el prompt del 1.9, el alcance y el prompt del 1.10 y el registro de desviaciones), `docs/DECISIONS.md` (D-39 nueva, índice y enmiendas a D-33, D-34 y D-38), `docs/ARCHITECTURE.md` y `docs/DESIGN-ROADMAP.md`.
- Verificación final (2026-12-11, `sdd-verify` sobre `84a11c8`: PASS con avisos, sin críticos; 20 de 20 requisitos y 56 de 56 escenarios; `pnpm test` 2375, `pnpm test:integration` 25 y `pnpm test:e2e` 84, todo en verde). Avisos pendientes, no bloqueantes: falta una tabla de evidencia TDD por tarea y ocho escenarios (MC6.2, MC6.5, MC8.2, LM1.1, LM2.2, MG1.3, MG2.1 y MG3.4) están cubiertos por pruebas que no citan su identificador. `84a11c8` corrige en D-39 que solo las pruebas de diseño del e2e se ejecutan a 360 y 390 px.
- Cambio SDD `match-corrections` archivado el 2026-12-11.

---

## [x] 1.10 · Informe de minutos en PDF

**Objetivo.** Generar el informe en el cliente y compartirlo (D-14).

**Cambio SDD.** `minutes-report`

**Entregables.**
- PDF con el resultado y los minutos por jugador y por periodo (`mm:ss` y total). No lleva goleadores (decisión del usuario, 2026-12-14; enmienda de D-14).
- Los minutos por periodo salen de `periodSeconds` de la proyección (suman siempre `seconds`) y ya incluyen las correcciones del paso 1.9.
- Dos acciones: «Compartir informe» con la Web Share API (solo si el navegador puede compartir archivos) y «Descargar PDF» siempre.
- El botón aparece en la consola al terminar el partido y en la página del partido terminado, archivado o no.
- Elección de la librería de PDF registrada en `docs/DECISIONS.md` (D-40).

**Depende de.** 1.9.

**Revisar.**
- Abrir la app en el móvil, terminar un partido y compartir el PDF por WhatsApp.
- Abrir el PDF y comprobar el resultado y los minutos por jugador y periodo (los tiempos de cada fila suman el total).
- En el ordenador, comprobar que «Descargar PDF» descarga el archivo.
- Hacer una corrección después del final y comprobar que el siguiente PDF refleja el cambio.

**Prompt de arranque.**

```text
/gentle-sdd-new minutes-report
Paso 1.10 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: informe de minutos del partido en PDF, generado en el cliente y compartible (D-14).
Antes de nada, propónme dos o tres librerías de PDF para el cliente con sus pros y contras y
registra la elegida en docs/DECISIONS.md solo cuando yo la confirme.
Entregables: PDF con el resultado y los minutos por jugador y periodo (`periodSeconds` de la proyección, en `mm:ss`; sin goleadores, decisión del 2026-12-14), generado en el cliente;
«Compartir informe» con la Web Share API con archivo (WhatsApp, solo si el navegador puede) y «Descargar PDF» siempre.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**

- Hecho (2026-12-14, cambio SDD `minutes-report`, en `feature-1-core`; sin commitear al cierre de la aplicación): `periodSeconds` en la proyección con reparto por mayor resto (`apportionSeconds`), `buildMinutesReport` puro y `getMatchReport` (caso de uso, composición `matchReportFor`), adaptador `src/infrastructure/pdf/` con `jspdf` y `jspdf-autotable` cargados con `import()`, ayudantes de compartir y descargar (`share-file`, `use-report-file`), `ReportButton` en la consola y en la página del partido, excepción acotada de capas en ESLint y su prueba de arquitectura, y e2e. Decisión: D-40, con enmienda a D-14.
- Respuestas del usuario: la librería (D-40); el PDF y la consola muestran los tiempos en `mm:ss` desde segundos exactos y por periodo; el informe no lleva goleadores; dos acciones separadas («Compartir informe» solo con `canShare({ files })`, «Descargar PDF» siempre); formato A4 vertical con título «Informe de minutos» y leyenda `POR = portero · INV = invitado`; el informe solo existe cuando se jugaron todos los periodos, también en partidos archivados.
- Desviaciones y detalles: (a) la fecha del ejemplo de la especificación («sábado, 13 de diciembre de 2026») no existe: el 13 de diciembre de 2026 es domingo, y el día de la semana sale de `Intl` en `es-ES`; (b) la fecha impresa y la del nombre de archivo salen del instante de inicio en hora de Madrid cuando se conoce y, si no, de la fecha del partido; (c) `pnpm add jspdf` obligó a poner `core-js: false` en `allowBuilds` de `pnpm-workspace.yaml`: `jspdf` arrastra `core-js`, cuyo `postinstall` es solo un aviso, y pnpm 11 bloqueaba todos los comandos hasta decidirlo; (d) la identidad del informe en `useReportFile` es por contenido (JSON), para que un registro nuevo con el mismo contenido no vuelva a generar el PDF; (e) un identificador de jugador que la plantilla no conoce se muestra como «Jugador», igual que en la consola.
- Comprobación visual: Playwright directo con las pruebas de diseño del e2e a 360 y 390 px y sus capturas (`docs/design/evidence/report-*.png`); el MCP de Playwright no estuvo disponible para la ejecución del agente, así que el orquestador lo usó después: revisó las cuatro capturas y dibujó un PDF de muestra con pdf.js (`docs/design/evidence/report-pdf-a4.png`; acentos, ñ, ª y raya correctos). Falta abrir el PDF real en el móvil y compartirlo por WhatsApp, que depende del dispositivo.
- Pruebas (2026-12-14): `pnpm lint` y `pnpm typecheck` limpios; `pnpm test` 2481 tests en verde; `pnpm test:e2e` 92 de 92 en verde (8 nuevas en `tests/e2e/minutes-report.spec.ts`); `pnpm build` correcto y los fragmentos de `jspdf` (unos 420 kB) y `jspdf-autotable` no están en los fragmentos iniciales de la consola ni de la página del partido, solo detrás del `import()`; no hay migración.
- Tamaño: unas 2000 líneas cambiadas entre código, pruebas, e2e y documentación (sin contar `pnpm-lock.yaml` ni las capturas), frente al presupuesto de 800; un único PR (`size:exception` autorizada de antemano). Ver el registro de desviaciones.
- Documentos actualizados: `docs/ROADMAP.md` (esta nota, el alcance, «Revisar» y el prompt del 1.10 y el registro de desviaciones), `docs/DECISIONS.md` (D-40 nueva, enmienda a D-14 y el índice), `docs/ARCHITECTURE.md` y `docs/DESIGN-ROADMAP.md`.
- Verificación final (2026-12-14, `sdd-verify` sobre el cambio `minutes-report`): PASS con avisos, sin críticos; `pnpm test` 2481 en verde, `pnpm lint` y `pnpm typecheck` limpios y `pnpm test:e2e` 92 de 92. Avisos no bloqueantes: los ciclos TDD de 1.3, 2.7, 4.3 y 7.1 no tuvieron rojo separado (registro de desviaciones); la comprobación visual con Playwright se completó después, desde el orquestador (nota anterior), y la prueba en el móvil con WhatsApp queda para la revisión del usuario.
- Cambio SDD `minutes-report` archivado el 2026-12-14.

---

## [x] 1.11 · Copias de seguridad

**Objetivo.** Copias periódicas de la base de datos de producción y ensayo de restauración,
antes de cargar datos reales de menores.

**Cambio SDD.** `backups`

**Entregables.**
- Copia programada en la UE y un ensayo de restauración documentado.

**Depende de.** 0.5, 1.5.

**Revisar.**
- Ver la última copia y su fecha.
- Seguir el ensayo de restauración documentado en un entorno de prueba y comprobar los datos.

**Prompt de arranque.**

```text
/gentle-sdd-new backups
Paso 1.11 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: copias periódicas de la base de datos de producción y ensayo de restauración, antes
de cargar datos reales de menores.
Antes de nada, propónme el mecanismo (según el plan de Supabase) con su coste. Las copias
contienen datos de menores: deben quedar en la UE y con acceso restringido.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**

- Mecanismo elegido (D-41, 2026-12-14): copia propia cifrada con `age` para dos custodios, subida diaria a Backblaze B2 (región UE Central, sin tarjeta) desde `.github/workflows/backup.yml`; sin pasar a Supabase Pro (enmienda a D-27; D-17 sigue abierta). Guía y ensayos: `docs/BACKUPS.md`.
- Implementado por el agente (lote 1 del cambio `backups`): migración `20261214090000_backup_heartbeat.sql` y pgTAP 16; `scripts/backup/` (`backup-core.ts`, `run-backup.ts`, `main.ts`, con sus pruebas con ejecutor falso); `backup.yml`; contratos en `tests/infra/` (`backup-workflow`, `backup-heartbeat-migration`, `backup-recipients`, lista de secretos ampliada a dos flujos, `AGE-SECRET-KEY-` y `scripts/backup/**` en el escaneo de secretos).
- Pasos manuales del usuario **hechos** (2026-12-14): claves `age` (las dos del administrador, ver desviación), cuenta, bucket, regla de ciclo de vida y clave sin borrado de Backblaze B2, y los cinco secretos del Environment `production`. (Antes: (1) los dos custodios generan sus claves `age` y se pegan las dos claves públicas en `scripts/backup/recipients.txt` (hasta entonces `tests/infra/backup-recipients.test.ts` falla a propósito); (2) cuenta de Backblaze B2 con región UE Central, bucket privado, regla de ciclo de vida (ocultar a los 30 días, borrar al día siguiente), clave de aplicación limitada al bucket y los cinco secretos en el Environment `production`; (3) el ensayo inicial (spike) descrito en el registro de desviaciones; (4) ensayos de restauración (a) local y (b) en proyecto temporal de la UE, según `docs/BACKUPS.md`; (5) tras fusionar, ejecutar la copia en `main` y comprobar la escritura de actividad.)
- Documentos actualizados en el lote 1: `docs/BACKUPS.md` (nuevo), `docs/DECISIONS.md` (D-41 y enmienda a D-27), `docs/ARCHITECTURE.md` y `docs/ROADMAP.md` (estas notas y el registro de desviaciones). El paso sigue sin cerrar: no se marca `[x]` hasta archivar el cambio y registrar los ensayos.
- Primera ejecución real en `main` (2026-12-14, tareas 3.5 y 5.5 unidas): la copia n.º 1 falló (autenticación contra el pooler de Londres, ver la desviación de la región) y la **copia n.º 2 terminó bien** con la escritura de actividad incluida (`skip_keepalive=false`): objeto `daily/backup-2026-12-14T213313Z.tar.gz.age`, 9,0 KB, subido el 2026-12-14 al bucket de B2 en UE Central.
- Ensayo (a), **hecho el 2026-12-14** (local, datos sintéticos, sin tocar producción): volcado con los tres comandos del trabajo, cifrado y descifrado con una clave `age` desechable (cabecera `age-encryption.org/v1`, ficheros idénticos), `pnpm db:reset` y restauración solo de `data.sql`. Recuentos idénticos antes y después (`auth.users` 2, `auth.identities` 2, `club_admins` 1, `backup_heartbeat` 1, `teams` 1, `kits` 1, `players` 3, `player_kit_numbers` 3, `matches` 1, `match_events` 3, `match_guests` 1, `memberships` 1, `profiles` 2), 24 políticas RLS y 9 tablas de `public` con RLS, 7 versiones de migración iguales a las de `supabase/migrations/`, e inicio de sesión correcto de los dos usuarios por la API de Auth local. Ficheros en claro y clave desechable borrados. Cambios en `docs/BACKUPS.md` (§8a): `SUPABASE_PROJECT_ID=gestiona-equipo` cuando el CLI está enlazado (nombra los contenedores con la referencia remota), cómo crear los usuarios sintéticos, paso explícito del cifrado con clave desechable y restauración equivalente con `docker exec` sin `psql` en el equipo. Los pasos de restauración de solo datos eran correctos.
- Ensayo (b), variante local (2026-12-15): la copia real `daily/backup-2026-12-14T213313Z.tar.gz.age` se descargó de B2 y se descifró con la clave principal. Se restauró solo `data.sql` en el Supabase local (sin los 7 bloques `storage.*`, vacíos e inexistentes en local). Coincide con producción: `auth.users` 1 (con contraseña), `auth.identities` 1, `profiles` 1, `backup_heartbeat` 1, `club_admins` 0, 24 políticas, 9 tablas de `public` con RLS y 7 migraciones. Después se reinició la base local y se borraron los ficheros en claro. El ensayo destapó que producción no tenía administrador: el `insert` del arranque no había insertado ninguna fila; se repitió sin filtrar por correo (solo hay una cuenta) y `/admin` ya muestra la administración, también la lista de entrenadores, que confirma `SUPABASE_SECRET_KEY` en Vercel.
- Verificación final (2026-12-15, `sdd-verify` sobre `backups`): PASS con avisos, sin críticos. `pnpm lint` y `pnpm typecheck` limpios, `pnpm test` 2602 en verde, `pnpm test:db` 311 en verde y `pnpm build` correcto. Avisos: restauración completa en proyecto alojado sin probar, un solo custodio de las claves y dos pruebas sin rojo separado (anotadas).
- **Condiciones antes de cargar datos reales de menores** (abiertas): (1) ensayo de restauración completa (`roles.sql`, `schema.sql`, `data.sql`) en un proyecto alojado vacío de la UE; (2) probar la clave de respaldo y, cuando haya un segundo administrador, que genere su clave y sustituya a la de respaldo; (3) cada mes, comprobar que «Backup» sigue habilitado y que hay una copia de menos de 24 horas (`docs/BACKUPS.md`, sección 9).
- ~~Pendiente menor fuera del paso: la portada (`/`) no enlaza a `/entrar`.~~ **Resuelto (2026-12-22)** en el cambio `root-redirect` (rama `feature-5-families-stats-closeout`): `/` redirige a `/equipos`.
- Documentos actualizados: `docs/BACKUPS.md` (nuevo), `docs/DECISIONS.md` (D-41 y enmiendas a D-27), `docs/ARCHITECTURE.md` y `docs/ROADMAP.md` (estas notas, la nota del paso 0.5 y el registro de desviaciones).
- Cambio SDD `backups` archivado el 2026-12-15.

---

# Fase 2 — Táctica en el campo

**Rama:** `feature-2-tactics`

Al terminar esta fase el entrenador elige una formación predefinida (F7, F8 o F11) al poner la
alineación, la cambia durante el partido e intercambia la posición de dos jugadores del campo sin
hacer un cambio (D-43). Los minutos y el marcador no cambian: siguen derivándose de los eventos
(D-11).

El paso D.4 de `docs/DESIGN-ROADMAP.md` (campo por formación) se hace en esta rama, después del
2.1 y antes de la interfaz del 2.3, como D.1 y D.2 antes del paso 1.6.

## [x] 2.1 · Formaciones

**Objetivo.** Catálogo de formaciones predefinidas por formato en el dominio puro (D-04, D-43).

**Cambio SDD.** `formations`

**Entregables.**
- Catálogo de formaciones predefinidas según los jugadores en el campo del formato (7, 8 y 11).
- Cada formación tiene huecos con un rol (`GK`, `DEF`, `MID`, `FWD`) y una coordenada en el campo.
- Validación: una formación cubre exactamente los jugadores en el campo del formato y tiene un único hueco de portero.
- La posición opcional del jugador (paso 1.6, D-08) solo sirve de sugerencia para colocarlo, nunca de restricción.
- TypeScript puro, sin React, Next.js, Supabase ni relojes (D-04), con Strict TDD.
- Qué formaciones lleva el catálogo es una pregunta de producto abierta: se pregunta al usuario en el paso.

**Depende de.** 1.1, 1.6.

**Revisar.**
- Ejecutar `pnpm test` y ver en verde los tests del catálogo de formaciones.
- Revisar la lista de formaciones de cada formato y confirmar que son las que elegí.
- Confirmar en los tests que una formación con dos porteros o con un número de huecos distinto del formato se rechaza.

**Prompt de arranque.**

```text
/gentle-sdd-new formations
Paso 2.1 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md y D-43
de docs/DECISIONS.md.
Es el primer paso de la Fase 2: trabaja en una rama nueva de fase, feature-2-tactics.
Objetivo: catálogo de formaciones predefinidas por formato en el dominio puro (D-04, D-43).
Entregables: formaciones para 7, 8 y 11 jugadores en el campo (F7, F8 y F11, D-09); cada formación
tiene huecos con un rol (GK, DEF, MID, FWD) y una coordenada en el campo; validación de que una
formación cubre exactamente los jugadores en el campo del formato, con un único hueco de portero.
La posición opcional del jugador (paso 1.6, D-08) solo es una sugerencia para colocarlo, nunca una
restricción. Sin React, Next.js, Supabase ni relojes; Strict TDD.
Antes de la propuesta, pregúntame qué formaciones lleva el catálogo de cada formato: es una
decisión de producto abierta y no la decides tú.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:** 2026-12-15 · Implementado en `feature-2-tactics` (cambio SDD `formations`, un único PR con `size:exception`).
- Construido: `src/domain/formation/` (TypeScript puro, D-04) con `formation.ts` (`Formation`, `FormationSlot`, `validateFormation`), `catalog.ts` (`FORMATIONS`, `formationsFor`, `defaultFormationFor`), `suggest.ts` (`suggestedSlots`) y `index.ts` como entrada pública. `FieldPath` gana `slots`, `slots.id`, `slots.role`, `slots.x` y `slots.y`, sin códigos de error nuevos.
- Catálogo (17 formaciones, en este orden; la primera de cada formato es la inicial, sin campo extra): F7 3-2-1, 2-3-1, 3-1-2, 2-2-2; F8 3-3-1, 3-2-2, 2-3-2, 3-1-3; F11 4-4-2, 4-3-3, 4-2-3-1, 3-5-2, 3-6-1, 3-4-3, 5-3-2, 5-4-1, 5-2-3.
- Los identificadores son estables y solo se añaden: la formación es `f{jugadores}-{líneas}` (por ejemplo `f7-3-2-1`) y el hueco, `gk` y `def-N`, `mid-N`, `fwd-N` numerados desde 1 de izquierda a derecha (en el 4-2-3-1, `mid-1` y `mid-2` son la banda baja y `mid-3` a `mid-5`, la alta). El paso siguiente que guarde formaciones persistirá el par (formación, hueco). Un test con la lista literal de ids falla si se renombra o quita alguno.
- Las coordenadas (`x` e `y` en [0, 1], `y = 1` es la portería propia) no forman parte del contrato estable: D.4 puede ajustarlas.
- El 4-2-3-1 tiene **5 centrocampistas** (2 + 3 en dos bandas de `y`), 4 defensas y 1 delantero: la propuesta decía «seis jugadores en el medio», lo que no cuadra con 10 jugadores de campo.
- `suggestedSlots` nunca rechaza: la posición del jugador (D-08) solo ordena la sugerencia; si no queda hueco libre de su rol devuelve todos los libres, y solo es vacío si no queda ninguno.
- Tamaño: unas 760 líneas con los documentos (la previsión era de 750 a 1.000), en un solo PR con un commit por unidad de trabajo; se pidió `size:exception` por precaución, autorizada de antemano en «Cómo trabajamos» y anotada en el registro de desviaciones.
- Documentos actualizados: `docs/ROADMAP.md` (estas Notas, el paso nuevo 2.2 y la renumeración), `docs/DESIGN-ROADMAP.md` (referencias vivas de D.4), `docs/DECISIONS.md` (nota en D-43) y `docs/ARCHITECTURE.md` (mapa de carpetas y sección «Formaciones»).
- Verificación final (2026-12-15, `sdd-verify` sobre `formations`): PASS con avisos, sin críticos; `pnpm lint` y `pnpm typecheck` limpios, `pnpm test` 2773 en verde.
- Avisos: evidencia RED→GREEN en prosa y RED de «módulo no encontrado» en las unidades 2–4.
- Cambio SDD `formations` archivado el 2026-12-15.

---

## [x] 2.2 · Formato de partido: 7, 8 u 11 jugadores

**Objetivo.** Limitar los jugadores en el campo del formato del equipo y del partido a 7, 8 u 11, los tres que tienen formaciones (D-43), y enmendar D-09.

**Cambio SDD.** `match-format-limits`

**Entregables.**
- `validateMatchFormat` solo acepta 7, 8 u 11 jugadores en el campo (hoy admite de 1 a 11, `FORMAT_BOUNDS`); el resto se rechaza con un error de campo y sin lanzar.
- Los presets F7, F8 y F11 no cambian; el formato de un partido se sigue congelando con `resolveMatchFormat` (D-31, D-37).
- El formulario del equipo ofrece solo esas tres opciones (tres botones de opción) para los jugadores en el campo; el formulario del partido ya no ofrece ese campo y el partido toma siempre el número del equipo (periodos y minutos por periodo siguen siendo modificables por partido).
- Qué pasa con un equipo o un partido ya guardado con otro número de jugadores: se decidió con el usuario el 2026-12-15 (lectura estricta, sin migración ni restricción en la base de datos).
- Enmienda de D-09 en `docs/DECISIONS.md`: los jugadores en el campo ya no son libres, y los valores predefinidos dejan de ser solo sugerencias para ese campo.
- TypeScript puro en el dominio (D-04), con Strict TDD. Los minutos y el marcador no cambian.

**Depende de.** 1.1, 2.1.

**Revisar.**
- Ejecutar `pnpm test` y ver en verde los tests del formato con 7, 8 y 11 y con valores rechazados (por ejemplo 6, 9 y 12).
- En el móvil, abrir el formulario del equipo y comprobar que solo ofrece 7, 8 u 11 jugadores en el campo.
- Abrir un partido ya guardado y comprobar que se ve y se calcula como antes.
- Abrir el formulario del partido y comprobar que ya no ofrece los jugadores en el campo.

**Prompt de arranque.**

```text
/gentle-sdd-new match-format-limits
Paso 2.2 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md, D-09 y
D-43 de docs/DECISIONS.md.
Trabaja en la rama de la Fase 2: feature-2-tactics.
Objetivo: limitar los jugadores en el campo del formato del equipo y del partido a 7, 8 u 11 (D-43)
y enmendar D-09.
Entregables: validateMatchFormat solo acepta 7, 8 u 11 jugadores en el campo y rechaza el resto con
un error de campo; los presets y resolveMatchFormat no cambian (D-31, D-37); el formulario del
equipo ofrece solo esas tres opciones y el del partido ya no ofrece el campo (el partido toma el
número del equipo); enmienda de D-09 en docs/DECISIONS.md. Los minutos y el marcador no cambian.
TypeScript puro en el dominio (D-04); Strict TDD.
Antes de la propuesta, pregúntame qué hacer con un equipo o un partido ya guardado con otro número
de jugadores: es una decisión de producto abierta y no la decides tú.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:** 2026-12-15 · Implementado en `feature-2-tactics` (cambio SDD `match-format-limits`, un único PR con un commit por unidad de trabajo). Enmienda de D-09 y notas en D-31 y D-37.
- Decisiones del usuario (2026-12-15): lectura y escritura estrictas (solo 7, 8 u 11); sin migración y sin restricción `CHECK` en la base de datos (una fila guardada con otro número falla al leerse como cualquier formato guardado inválido); en el formulario del equipo, tres botones de opción («Fútbol 7», «Fútbol 8» y «Fútbol 11») que solo cambian los jugadores en el campo; el formulario del partido pierde el campo y no muestra una línea de solo lectura con el número del equipo; `saveMatch` ignora en silencio un `playersOnField` enviado a mano en lugar de rechazarlo.
- Construido: `FieldError` gana el código `not-allowed` y el campo opcional `allowed`; `PLAYERS_ON_FIELD_OPTIONS` (`[7, 8, 11]`) sustituye a `FORMAT_BOUNDS.playersOnField` y se reexporta por `@/domain/team` y `@/application/team/presentation`; un valor entero fuera del conjunto da `not-allowed` y uno no entero sigue dando `not-integer`. `playersOnFieldLabel` y `playersOnFieldOptions` en `format-options.ts`; mensaje «Jugadores en el campo: elige 7, 8 u 11.»; `MatchForm`, `parseMatchForm` y `saveMatch` dejan de leer `playersOnField` (el número sale del equipo al crear y de la instantánea del partido al editar). Un test del catálogo de formaciones comprueba que sus tamaños coinciden con `PLAYERS_ON_FIELD_OPTIONS`.
- `resolveMatchFormat`, los presets, los minutos y el marcador no cambian (solo se ajustaron expectativas de tests que usaban 12 o 40 jugadores).
- Documentos actualizados: `docs/DECISIONS.md` (enmienda de D-09 y notas en D-31, D-37 y D-43), `docs/ROADMAP.md` (estas Notas, los entregables y el prompt de arranque del paso, y la mención de los límites en el paso 1.1), `docs/ARCHITECTURE.md` (mapa de carpetas) y `docs/DESIGN-ROADMAP.md` (descripción de `MatchForm`).
- Verificación (2026-12-15, apply): `pnpm lint` y `pnpm typecheck` limpios, `pnpm test` 2812 en verde y `pnpm test:e2e` 92 en verde. Comprobación visual con el MCP de Playwright contra el Supabase local (360, 390 y 768 px): el formulario del equipo muestra el grupo «Jugadores en el campo» con tres botones de opción de 56 px, sin desbordamiento horizontal, que se recorren con las flechas del teclado; el formulario del partido ya no tiene el campo (en «Formato de este partido» solo quedan periodos y minutos).
- Verificación final (2026-12-15, `sdd-verify` sobre `match-format-limits` en `bc38e55`): PASS sin avisos; 7 de 7 requisitos y 31 de 31 escenarios; `pnpm test` 2812 en verde y `pnpm test:e2e` 92 en verde.
- Avisos: ninguno bloqueante. Dos sugerencias no bloqueantes: (1) el test de `save-match` etiquetado como MFL-R7.S3 («ignora el override en edición / valor manipulado no válido») es solo un subcaso del escenario S3 de la especificación («override igual al del equipo»); conviene renombrarlo para la trazabilidad. (2) El texto histórico «1–11» se mantiene en D-31 (`docs/DECISIONS.md`, línea 326) y en el paso 1.1 (`docs/ROADMAP.md`, línea 412), ambos con notas de enmienda; puede reescribirse la próxima vez que se editen esos documentos.
- Cambio SDD `match-format-limits` archivado el 2026-12-15.

---

## [x] 2.3 · Formación en la alineación

**Objetivo.** Elegir la formación al poner la alineación y colocar a cada titular en un hueco.

**Cambio SDD.** `lineup-formation`

**Entregables.**
- El evento `lineup-set` gana la formación y el hueco de cada titular. Los eventos solo se añaden (D-11): una alineación guardada sin formación se sigue leyendo y mostrando como hoy (compatible hacia atrás, sin reescribir eventos).
- Editor de alineación con selector de formación (solo las del formato congelado del partido, D-37) y colocación de los titulares en los huecos, con el diseño de D.4: campo, lista del banquillo y lista de «No viene», con toques y arrastre, y cada movimiento aplicado al instante (solo «Guardar alineación» registra).
- Los titulares no pueden ser más que los huecos del formato (enmienda de D-09), validado en el servidor con `checkAppend(log, evento, formato)`.
- La consola en vivo muestra, antes del inicio, la formación guardada como un campo de solo lectura (alcance ampliado de D-44); una alineación antigua se ve como hoy.
- La formación inicial queda fijada en el partido, en la línea del formato congelado (D-37); cambiarla durante el partido llega en el 2.4.
- Los minutos y el marcador no cambian.

**Depende de.** 2.1, 2.2, D.4.

**Revisar.**
- Abrir la alineación de un partido en el móvil, elegir una formación y colocar a los titulares; arrancar el partido y ver los imanes en sus huecos.
- Abrir un partido jugado antes de este paso y comprobar que se ve como antes.
- Comprobar que los minutos y el marcador de un partido con formación se calculan igual que antes.

**Prompt de arranque.**

```text
/gentle-sdd-new lineup-formation
Paso 2.3 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md, D-43 de
docs/DECISIONS.md y las Notas de D.4 de docs/DESIGN-ROADMAP.md.
Trabaja en la rama de la Fase 2: feature-2-tactics.
Objetivo: elegir la formación al poner la alineación y colocar a cada titular en un hueco (D-43).
Entregables: el evento lineup-set gana la formación y el hueco de cada titular, con eventos que
solo se añaden (D-11); una alineación guardada sin formación se sigue leyendo y mostrando como hoy
(compatible hacia atrás, sin reescribir eventos); editor de alineación con selector de formación
(solo las del formato congelado del partido, D-37) y colocación de los titulares con el diseño de
D.4; la formación inicial queda fijada en el partido. Los minutos y el marcador no cambian.
Reutiliza los componentes de src/app/_components/formation/ (D-44) y decide el hueco libre como destino.
Editor con campo, banquillo y «No viene» (toques y arrastre, cambios al instante); tope de titulares igual al
número de huecos (enmienda de D-09); campo de solo lectura en la consola antes del inicio.
Comprobación con el MCP de Playwright en claro y oscuro, a 390 y 1440 px.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- Lo que hereda de D.4 (2026-12-15, cambio `formation-pitch`, D-44; ver las Notas de D.4 en `docs/DESIGN-ROADMAP.md`). Los componentes están hechos y probados, pero **sin cablear**: `FormationPitch`, `FormationSelect` y `SwapBar` en `src/app/_components/formation/`, el reductor de selección `pitch-selection.ts` y la disposición `pitch-layout.ts` (densidad, roles y colocación en el campo estrecho). Solo se usan en `/muestrario` (`FormationDemo`).
- El hook `use-magnet-drag` es compartido (`src/app/_components/magnet/`) y admite la regla opcional `accepts`; la alineación puede reutilizarlo para arrastrar entre huecos.
- **Decisión pendiente para este paso:** el hueco libre no es hoy un destino (ni se toca ni se suelta sobre él). Este paso decide si un jugador se puede mover a un hueco libre y con qué evento.
- El selector de formación solo ofrece las del formato congelado del partido (`formationsFor`). La demostración recoloca a los jugadores por orden de hueco al cambiar de formación; el mapeo real y su evento son de este paso y del 2.4 (D-43).
- Tras los intercambios, el orden de tabulación (orden de los jugadores) puede diferir del orden visual del campo; conviene revisarlo con el teclado.
- Capturas de referencia: `docs/design/evidence/d4-*.png`.
- **Estado (2026-12-16, rama `feature-2-tactics`, cambio SDD `lineup-formation`, un solo PR con `size:exception`).** Implementado y con todas las comprobaciones en verde; cambio archivado el 2026-12-17 y paso cerrado. Decisiones del usuario antes de implementar: tope de titulares como enmienda de D-09 (con una línea de referencia en D-10), campo de solo lectura en la consola antes del inicio, editor con campo + banquillo + «No viene», movimientos al instante, toques y arrastre, y todos los convocados empiezan en «No viene» en una alineación nueva. Detalle técnico en D-44 (Nota del paso 2.3) y en `docs/ARCHITECTURE.md`.
- **Construido.**
  - Dominio: `lineup-set` con la pareja opcional `formationId` y `slots`; `checkAppend(log, evento, formato)`; `remapToFormation` y `findFormation`; el pliegue no cambia (minutos y marcador idénticos con o sin formación).
  - Aplicación: `parseMatchEvent` conserva y valida la pareja (media pareja es error), `recordMatchEvent` recibe el formato y `LiveView.lineupFormation` expone la pareja (null en una alineación antigua).
  - Interfaz: el hueco libre y las listas como destinos de `pitch-selection` y `use-magnet-drag` (opcionales, sin cambio del 1.8 por defecto); `Magnet` con lugar «No viene» y sin minutos antes del inicio; editor `LineupEditor` sobre el modelo puro `lineup-board`; campo de solo lectura en `LiveConsole`.
- **Desviación corregida tras la primera pasada.** El editor rechazaba soltar un jugador de «No viene» sobre un hueco ocupado; el requisito pedía colocarlo y mandar al ocupante al banquillo. Corregido, con toque y con arrastre (`9a9f568`).
- **Revisión visual (2026-12-16).** El MCP de Playwright no estaba disponible para el agente de esta fase; se hizo con Playwright directo y una prueba temporal, no versionada, sobre la compilación de producción y datos de prueba que se borraron: editor y consola con formación, en claro y oscuro, a 390 y 1440 px, sin desbordamiento horizontal y con todos los objetivos de 44 × 44 px o más. Encontró dos defectos que se corrigieron: los imanes del editor mostraban «0'» e «en su reparto» antes del inicio (ahora no llevan minutos ni diferencia, ni en la etiqueta hablada) y «Cancelar» de la barra «Colocar a …» se salía de su botón a 390 px (ahora ocupa su propia fila). Capturas en `docs/design/evidence/` (`lineup-new-*`, `lineup-full-selected-*` y `console-pitch-*`, con el ancho y el tema).
- **Revisión con el MCP de Playwright (2026-12-17).** El orquestador repitió la pasada con el MCP sobre `pnpm dev` contra la pila local de Supabase, con un equipo de F7 sembrado y borrado después: en el editor de alineación probó «Convocar», la colocación de banquillo a hueco libre con dos toques y la barra «Colocar a …»; en la consola, el campo con la formación guardada y el arrastre previo al inicio (banquillo sobre campo abre «Sale · Entra», como en 1.8). En claro y oscuro, a 390 y 1440 px, sin desbordamiento horizontal ni etiquetas recortadas, y sin defectos nuevos. Capturas `docs/design/evidence/mcp-lineup-*` y `mcp-console-*`. Queda para el 2.4: antes del inicio, ese arrastre muestra el aviso «El jugador que sale no estaba en el campo», que ya existía en 1.8 (este paso no toca el pliegue ni los avisos).
- **Para revisar a mano.** Antes del inicio, la consola (también con formación) conserva el arrastre del paso 1.8 entre banquillo y campo, sin gesto de toque ni de intercambio. Sigue mostrando «0'» en el banquillo y la tabla (igual que en el paso 1.8), pero el campo de solo lectura sí lleva los minutos del imán; conviene decidir si en el 2.4 se unifica.

---

## [x] 2.4 · Táctica en directo

**Objetivo.** Cambiar la formación durante el partido e intercambiar la posición de dos jugadores
del campo sin hacer un cambio.

**Cambio SDD.** `live-tactics`

**Entregables.**
- Eventos nuevos: cambio de formación e intercambio de posiciones entre dos jugadores del campo (por ejemplo, un defensa con un medio), sin entrar ni salir nadie.
- Anulables como las demás correcciones (paso 1.9).
- En un cambio, el suplente que entra ocupa el hueco del que sale.
- Pruebas que demuestran que los minutos y el marcador no cambian con estos eventos.
- Forma segura sin conexión (D-12): id generado por quien crea el evento y reintento idempotente. Funciona con el flujo en vivo actual y servirá al almacén local de la Fase 4.
- Gestos de D.4: el intercambio no se confunde con el cambio con el banquillo.
- Mover a un jugador del campo a un hueco libre (decisión pendiente del 2.3, decidida con el usuario aquí): evento propio, anulable, aplicado al instante.
- Corregir el aviso falso antes del inicio: al preparar un cambio arrastrando un imán del banquillo sobre uno del campo, la barra muestra «El jugador que sale no estaba en el campo» aunque esté en la alineación, porque antes del primer periodo el cálculo de quién está en el campo da un campo vacío (comportamiento heredado del paso 1.8, visto en la revisión del 2.3). Antes del inicio, el jugador que sale debe contar como en el campo si es titular de la alineación guardada.

**Depende de.** 2.3.

**Revisar.**
- En un partido en vivo, cambiar la formación y comprobar que los imanes se recolocan y los minutos no cambian.
- Intercambiar un defensa con un medio y comprobar que solo cambian sus huecos.
- Hacer un cambio y ver al suplente en el hueco del que sale; anular el intercambio y ver que los jugadores vuelven a sus huecos.

**Prompt de arranque.**

```text
/gentle-sdd-new live-tactics
Paso 2.4 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md, D-43 de
docs/DECISIONS.md y las Notas de D.4 de docs/DESIGN-ROADMAP.md.
Trabaja en la rama de la Fase 2: feature-2-tactics.
Objetivo: cambiar la formación durante el partido e intercambiar la posición de dos jugadores del
campo sin hacer un cambio (D-43).
Entregables: eventos nuevos de cambio de formación y de intercambio de posiciones entre dos
jugadores del campo, que solo se añaden (D-11) y se pueden anular como las demás correcciones
(paso 1.9); en un cambio, el suplente que entra ocupa el hueco del que sale; pruebas que demuestran
que los minutos y el marcador no cambian; forma segura sin conexión (D-12: id del creador, reintento
idempotente) dentro del flujo en vivo actual; gestos de D.4, con el intercambio distinto del cambio
con el banquillo (D-44), cambiando el hábito del paso 1.8 de volver a elegir «sale» tocando otro
imán del campo; mover a un jugador del campo a un hueco libre con un evento propio; corregir el aviso falso «El jugador que sale no estaba en el campo» al preparar
un cambio antes del inicio (heredado del paso 1.8: antes del inicio, el que sale cuenta como en el
campo si es titular de la alineación guardada). Comprobación con el MCP de Playwright en claro y
oscuro, a 390 y 1440 px.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- Lo que hereda de D.4 (2026-12-15, D-44). Gesto de intercambio listo en componentes: `SwapBar`, el reductor `pitch-selection.ts` (selección única sin barra, intercambio, sustitución y reinicio con el tercer toque) y el hook compartido `use-magnet-drag` con `accepts` para arrastrar de campo a campo. Falta cablearlos en `LiveConsole` con los eventos reales.
- **Cambio de hábito del paso 1.8 que se cablea aquí:** hoy, con un imán del banquillo seleccionado, tocar otro imán del campo vuelve a elegir quién sale. Con D-44, dos toques sobre imanes del campo preparan un intercambio y un toque del banquillo sobre un jugador ya elegido forma la sustitución «Sale B · Entra …». Hay que reescribir las pruebas de la consola (unitarias y e2e) que dependían del hábito anterior.
- Cambio de formación: la demostración recoloca por orden de hueco solo como demostración. El mapeo real de jugadores a huecos y los eventos de cambio de formación y de intercambio (anulables, D-11, D-39, D-43) se definen aquí.
- Tras los intercambios, el orden de tabulación puede diferir del orden visual del campo; revisarlo con el teclado (el camino de teclado es el de los dos toques, y Escape cancela y devuelve el foco).
- Nunca dos barras a la vez (intercambio o sustitución); una sola selección en el campo no muestra barra.
- **Estado (2026-12-17, rama `feature-2-tactics`, cambio SDD `live-tactics`, un solo PR con `size:exception`).** Implementado; el paso se marca `[x]` solo al archivar el cambio SDD (ver «Estados»).
- Comprobación completa (2026-12-17, tras `26539d6`): `pnpm lint` y `pnpm typecheck` limpios; `pnpm test`, 3233 pruebas en 247 archivos; `pnpm test:e2e`, 152 pruebas; `pnpm build` correcto. `pnpm test:integration` contra la pila local, 28 pruebas en 3 archivos.
- **Commits.** `bbb9c30` (dominio), `0822274` (aplicación), `2cc9a72` (consola), `82f1b3a` (e2e) y `26539d6` (corrección: la indicación para lectores de pantalla del campo menciona el movimiento a un hueco libre, hallada en la pasada visual).
- **Decisiones del usuario antes de implementar (D-43, D-44; detalle en la Nota del paso 2.4 de `docs/DECISIONS.md`).** El intercambio vale para dos jugadores cualesquiera del campo, portero incluido (el rol del hueco es una sugerencia). El movimiento a un hueco libre entra en el alcance (decisión del 2.3 que quedaba abierta) y se registra al instante, sin barra de confirmación. Un cambio antes del inicio edita la lista de titulares efectiva y no cuenta para el límite de cambios. Los eventos tácticos aparecen solo en la lista de correcciones, no en el feed en vivo.
- **Construido.**
  - Dominio: tres eventos nuevos, anulables y corregibles, `formation-changed` (`formationId`, `slots`), `positions-swapped` (`firstPlayerId`, `secondPlayerId`) y `player-moved` (`playerId`, `slotId`); `MATCH_EVENT_TYPES` como lista única de tipos; `checkAppend` valida formación del formato, huecos, ids duplicados y que el partido haya empezado; `src/domain/match/slots.ts` deriva la disposición de huecos en la segunda pasada del pliegue; `remapLayout` en `src/domain/formation/remap.ts` (compartido con el editor de la alineación); el pliegue devuelve la disposición y los titulares efectivos. Los eventos tácticos nunca avanzan el reloj: los minutos y el marcador son idénticos con o sin ellos. Un evento táctico que no encaja (por ejemplo, tras anular un movimiento previo) se ignora con el aviso `tactic-ignored` y su motivo, sin lanzar.
  - Cambio antes del inicio: ya no genera «El jugador que sale no estaba en el campo»; edita los titulares efectivos, sin tramo ni jugador en el campo.
  - Aplicación: `parseMatchEvent` con los tres tipos derivados de `MATCH_EVENT_TYPES`, lista de permitidos y participantes, y la proyección de la consola (`view.formation`, `LiveRosterEntry.position`, etiquetas de la lista de correcciones); el informe y el PDF no cambian.
  - Consola: `pitchSelection` sustituye al borrador de cambio (se elimina `substitution-draft.ts`); dos toques o arrastre entre imanes del campo preparan el intercambio con `SwapBar`; el cambio con el banquillo conserva `SubstitutionBar` y el hueco; el selector de formación (solo las del formato) muestra una vista previa y `FormationChangeBar` confirma; el movimiento a un hueco libre es inmediato; antes del inicio, el campo es de solo lectura con «0'» en los imanes y el arrastre del 1.8; una alineación antigua sin formación se ve con una formación derivada y se materializa con dos eventos al cambiarla; correcciones con las etiquetas «Intercambio», «Formación» y «Cambio de puesto», anulables y recuperables.
- **Cambio de hábito del 1.8.** Con un imán del campo elegido, tocar otro del campo ya no vuelve a elegir quién sale: prepara un intercambio. Se reescribieron las pruebas unitarias y e2e afectadas (S28 y S33 de la consola y `live-match.spec.ts`).
- **Pruebas.** Strict TDD: ciclo rojo-verde por unidad en el informe de aplicación del cambio SDD (solo en Engram). Tras la unidad 3: 3.232 tests de Vitest en 247 archivos; `live-tactics.spec.ts` nuevo con 11 pruebas e2e y el resto de e2e en verde salvo `auth.spec.ts`, que fallaba por el equipo local «MCP F7» (ver «Entorno local»). Las pruebas de integración de Supabase del almacén no se ejecutaron en la unidad 2 (necesitan Docker).
- **Revisión visual con el MCP de Playwright (2026-12-17, orquestador).** Sobre `pnpm dev` contra la pila local de Supabase (hay que exportar `SUPABASE_URL`, la clave publicable y la secreta desde `supabase status`, porque `.env.local` apunta a otro entorno), a 390 y 1440 px, en claro y oscuro: consola en pausa, intercambio con dos toques y `SwapBar`, vista previa de formación con `FormationChangeBar` y su confirmación, movimiento a un hueco libre (partido en pausa con 6 titulares), lista de correcciones con los botones de anular y campo antes del inicio (solo lectura, imanes con «0'», sin selector de formación). Sin desbordamiento horizontal, con márgenes de 16 px, tema oscuro correcto, foco en el encabezado «En el campo» tras confirmar y anuncios («Intercambio hecho: Mario ↔ Diego.», «Formación cambiada a 2-3-1.», «Elena pasa a delantero.»). Consola limpia salvo el 404 habitual de `/favicon.ico`. Un defecto, corregido en `26539d6`: la indicación para lectores de pantalla no mencionaba el movimiento a un hueco libre. Capturas `docs/design/evidence/mcp-tactics-*` (ocho archivos). Detalle en `docs/DESIGN-ROADMAP.md`.
- **Entorno local.** Un equipo local sobrante, «MCP F7», de una pasada visual anterior, hacía fallar `auth.spec.ts`; se borró de la pila local, con su permiso, junto con los datos ficticios de esa pasada.
- **Reversión.** Una vez guardados eventos tácticos, volver a código anterior al 2.4 exige purgar antes los tres tipos con SQL de operador (ver el registro de desviaciones); a partir del 2.4, un tipo desconocido avisa con `unknown-event-ignored` en lugar de romper el pliegue.
- **Para revisar a mano.** Antes de fusionar, comprobar con SQL si hay partidos guardados con un cambio antes del inicio: ahora se pliegan a minutos corregidos (desviación aceptada, ver el registro). Los huecos libres se dibujan como botones desde el inicio siempre que haya alguno libre (un arrastre los necesita como destino), no solo con un jugador del campo levantado; un toque sobre ellos no hace nada sin un jugador levantado.
- **Archivo (2026-12-17).** Cambio SDD `live-tactics` archivado con verificación PASS (0 críticos); informe de archivo en Engram, `sdd/live-tactics/archive-report`.

---

# Fase 3 — Importador de la RFAF

**Rama:** `feature-3-rfaf-importer`

Al terminar esta fase el administrador importa la plantilla y el calendario de cada equipo desde
las URLs de la RFAF (D-06, D-28). Reutiliza el adaptador del spike 0.6.

## [x] 3.1 · Alta del equipo desde las URLs de la RFAF

**Objetivo.** El administrador da de alta un equipo pegando las URLs de la RFAF del calendario y
del equipo, desde una ruta de servidor (D-28). No hay navegación por delegación, competición ni
grupo.

**Cambio SDD.** `rfaf-team-links`

**Entregables.**
- Formulario de administrador que valida las dos URLs con el adaptador de 0.6 (host `www.rfaf.es` y páginas `NFG_VisEquipos` y `NFG_VisCalendario_Vis`) y muestra una vista previa de la plantilla y el calendario, probado con fixtures.
- Las URLs (con sus códigos públicos) se guardan para poder refrescar sin volver a navegar.

**Depende de.** 0.6, 1.6.

**Revisar.**
- Abrir la app en el móvil como administrador, pegar las URLs de mi equipo y ver la vista previa de la plantilla y el calendario.
- Pegar una URL de otro dominio o de otra página de la RFAF y comprobar que se rechaza sin hacer ninguna petición.
- Sin conexión con la RFAF, comprobar que aparece un aviso y la entrada manual sigue disponible.

**Prompt de arranque.**

```text
/gentle-sdd-new rfaf-team-links
Paso 3.1 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Es el primer paso de la Fase 3: trabaja en una rama nueva de fase, feature-3-rfaf-importer.
Objetivo: que el administrador dé de alta un equipo pegando las URLs de la RFAF del calendario y
del equipo, desde una ruta de servidor de Next.js (D-06, D-28). Sin navegación por delegación,
competición ni grupo.
Entregables: formulario que reutiliza el adaptador aislado de 0.6 (src/infrastructure/rfaf/),
con vista previa y probado con sus fixtures; ningún tipo de la RFAF sale del adaptador (D-04);
solo las peticiones de esas dos páginas por importación, sin rastreo; las URLs se guardan para
refrescar; si la RFAF falla, la entrada manual sigue disponible.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-17 · Implementado en `feature-3-rfaf-importer` (cambio SDD `rfaf-team-links`, un PR con 8 commits por unidad de trabajo; el paso sigue sin marcar hasta archivar). Construido: tabla `team_sources` y RPC `create_team_with_source` (migración `20261217120000_team_sources.sql`); puerto neutro `TeamSourceValidator` y `rfafSourceValidator` en el adaptador (una sola regla de inspección compartida con `validateSource`); casos de uso `previewTeamImport` y `createTeamFromSource` (`src/application/importer/team-onboarding.ts`); cableado `src/composition/rfaf.ts` (importador perezoso, tiempo máximo por petición y por importación, `RFAF_CONTACT`); página `/admin/equipos/nuevo/rfaf` con vista previa y confirmación en dos pasos; segundo servidor de Playwright en el puerto 3101 para el e2e. Ver D-45.
- Comprobaciones: `pnpm lint`, `pnpm typecheck`, `pnpm test` (pruebas unitarias, de componente y de arquitectura), pgTAP (`pnpm test:db`), `pnpm test:e2e` (155 pruebas, tres de ellas nuevas en el proyecto `rfaf-unconfigured`) y `pnpm build`. Ninguna prueba toca `rfaf.es`.
- Revisar: la primera casilla (móvil como administrador con vista previa real) solo se puede hacer a mano con `RFAF_CONTACT` en `.env.local` y es la única que hace peticiones reales a la RFAF (dos páginas, cuatro peticiones). La segunda (URL de otro dominio, sin peticiones) está cubierta por pruebas unitarias y e2e. La tercera (aviso sin conexión) está cubierta en e2e solo para el caso sin contacto configurado; ver el registro de desviaciones.
- Revisión visual con el MCP de Playwright (2026-12-17, orquestador, parcial): tema oscuro a 390 px de `/admin/equipos/nuevo` y de `/admin/equipos/nuevo/rfaf` en reposo, error («RFAF no disponible» con «Dar de alta a mano») y enlace no válido, sin desbordamiento ni defectos y sin peticiones a rfaf.es. Quedan para la revisión del usuario el tema claro y los estados de consulta, vista previa y confirmación, que necesitan una consulta real. Capturas `docs/design/evidence/mcp-rfaf-*` y detalle en `docs/DESIGN-ROADMAP.md`.
- Tamaño: unas 2030 líneas añadidas y 50 borradas en 41 archivos fuera de la documentación (casi dos tercios son pruebas y pgTAP) frente al presupuesto de 800; un único PR (excepción de tamaño autorizada de antemano). Ver el registro de desviaciones.
- Documentos actualizados: `docs/ROADMAP.md` (esta nota, el prompt del 3.2 y el del 3.3, y el registro de desviaciones), `docs/DECISIONS.md` (D-45 nueva, D-28 enmendada, índice), `docs/ARCHITECTURE.md` y `docs/DESIGN-ROADMAP.md`.
- **Archivo (2026-12-17).** Cambio SDD `rfaf-team-links` archivado con verificación PASS WITH WARNINGS (0 críticos). Alcance de la revisión visual aceptado por el usuario: tema oscuro a 390 px en reposo, error y enlace no válido (`cc1fc0c`); quedan para la revisión manual del usuario el tema claro y los estados de consulta, vista previa y confirmación. Especificaciones promovidas: `sdd/specs/rfaf-team-onboarding` (nueva) y `sdd/specs/club-admin` (CA-14 y S-CA-20 a S-CA-23, alta de equipos). Informe de archivo en Engram, `sdd/rfaf-team-links/archive-report`.
- **Revisión manual aplazada (2026-12-17).** Por decisión del usuario, las comprobaciones de «Revisar» de este paso (vista previa real de su equipo, rechazo de un enlace de otra web, tema claro y estados de consulta, vista previa y confirmación) se hacen al terminar la Fase 3, junto con las del 3.2 y el 3.3. Al cerrar la fase hay que poner `RFAF_CONTACT` en Vercel y aplicar la migración `team_sources` en la base de datos remota.

---

## [x] 3.2 · Importar plantilla y calendario

**Objetivo.** Copiar una vez los nombres de la plantilla (sin dorsal: la RFAF no lo muestra) y el calendario a nuestra base de datos, sin pisar nada de lo que ya existe.

**Cambio SDD.** `rfaf-import`

**Entregables.**
- Importación de servidor de plantilla y calendario desde `/admin/equipos/[teamId]`, solo para administradores, con una confirmación y un resumen de añadidos y omitidos; probada con fixtures.
- Equipos anteriores al 3.1 (sin fila en `team_sources`): la pantalla les pide los dos enlaces y los guarda solo con INSERT.

**Depende de.** 3.1, 1.7.

**Revisar.**
- Importar mi equipo y comparar la plantilla y el calendario con la web de la RFAF.
- Comprobar que, tras importar, la app funciona sin volver a consultar la RFAF.

**Prompt de arranque.**

```text
/gentle-sdd-new rfaf-import
Paso 3.2 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: copiar una vez los nombres de la plantilla y el calendario del equipo elegido a
nuestra base de datos (D-06, D-46), con el adaptador de 0.6. El dorsal no se importa: la
página de la RFAF no lo muestra (D-08).
Entregables: importación de servidor probada con fixtures, solo para administradores, con una
confirmación y un resumen de añadidos y omitidos; después la app solo lee nuestra base de
datos; solo los campos mínimos (datos de menores). La importación solo inserta y se salta los
duplicados (jugadores por nombre normalizado, partidos por fecha, rival normalizado y local).
Las URLs están en `team_sources` (paso 3.1), que solo concede SELECT e INSERT al administrador:
este paso no las edita ni las borra (eso es del 3.3). Los equipos anteriores al 3.1 no tienen
fila: la pantalla les pide los dos enlaces y los guarda solo con INSERT.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-17 · Implementado en `feature-3-rfaf-importer` (cambio SDD `rfaf-import`, un PR de fase con nueve commits por unidad de trabajo; el paso sigue sin marcar hasta archivar). Construido: RPC `import_team_from_source` (migración `20261218090000_import_team_from_source.sql`: `security invoker`, `search_path` vacío, bloquea la fila del equipo, deduplica en SQL e inserta en una sola transacción); puertos `TeamSourceStore` y `TeamImportStore`, mapeo puro `buildImportPayload` y casos de uso `importTeamFromSource` y `teamSourceStatus` (`src/application/importer/`); adaptadores `team-source-store.ts` y `team-import-store.ts`; cableado `importRfafTeam` y `rfafSourceStatus` en la composición; sección «Importar desde la RFAF» en `/admin/equipos/[teamId]` (`RfafImportForm`, `maxDuration = 60`). Ver D-46.
- Decisiones del usuario: solo nombres, sin dorsal ni selector de equipación (respuesta a D-08); equipos anteriores al 3.1 piden los dos enlaces, guardados solo con INSERT y solo tras una consulta correcta; sin UPDATE ni DELETE sobre `team_sources` (3.3); se omiten los duplicados incluidos los archivados; ñ y ç se pliegan a n y c; se importan todas las jornadas, también las pasadas; partidos importados sin equipación ni competición.
- Comprobaciones: `pnpm lint`, `pnpm typecheck`, `pnpm test` (3446 pruebas en 259 archivos), pgTAP con `pnpm test:db` (18 archivos, 374 pruebas; el nuevo, `18_import_team_from_source.test.sql`, 39), `pnpm test:integration` (34 pruebas; seis nuevas contra la pila local con el transporte de fixtures) y `pnpm test:e2e` (158 pruebas; tres nuevas en el proyecto `rfaf-unconfigured`). Ninguna prueba toca `rfaf.es`.
- Tamaño: unas 1880 líneas añadidas y 11 borradas en 26 archivos fuera de la documentación (alrededor de tres cuartas partes son pruebas y pgTAP) frente al presupuesto de 800; un único PR de fase (excepción de tamaño autorizada de antemano). Ver el registro de desviaciones.
- Revisión visual con el MCP de Playwright (regla 14, 2026-12-17, orquestador):
  - Revisado a 390 px en los temas oscuro y claro: en reposo con enlaces, confirmación, enlace no válido, error «RFAF no disponible» y cancelar.
  - Sin defectos que bloqueen y sin peticiones a rfaf.es.
  - Observación menor, ya corregida: al cancelar, el error del intento anterior seguía visible.
  - Quedan para la revisión manual del cierre de la Fase 3 el resumen de éxito y un equipo que ya tiene enlaces.
  - Capturas `docs/design/evidence/mcp-rfaf-import-*` y detalle en `docs/DESIGN-ROADMAP.md`.
- Revisar (a mano, al cerrar la Fase 3, junto con las del 3.1 y el 3.3): importar mi equipo con `RFAF_CONTACT` en `.env.local` y comparar plantilla y calendario con la web; repetir la importación y comprobar que no añade nada; comprobar que, tras importar, la app no consulta la RFAF. Al cerrar la fase hay que poner `RFAF_CONTACT` en Vercel y aplicar las migraciones `team_sources` e `import_team_from_source` en la base de datos remota.
- Documentos actualizados: `docs/ROADMAP.md` (esta nota, el prompt del 3.2 y el registro de desviaciones), `docs/DECISIONS.md` (D-46 nueva, D-08 enmendada, índice), `docs/ARCHITECTURE.md` y `docs/DESIGN-ROADMAP.md`.
- Cierre (2026-12-17): cambio SDD `rfaf-import` archivado (Engram: `sdd/rfaf-import/archive-report`). Veredicto de verificación: PASS WITH WARNINGS, sin críticos. Avisos 1 (el resultado no informaba de que los enlaces ya estaban registrados) y 3 (nombres y rivales en blanco no contados como omitidos) corregidos con Strict TDD en `34ffcc3`, con la documentación en `ebed8f5`. El aviso 2 (sin ciclo rojo separado en el almacén U4 ni en las pruebas de integración y e2e) queda como nota de proceso aceptada. Tras la corrección: lint y typecheck limpios, `pnpm test` 3453/3453 y `pnpm test:integration` 34/34; en la última ejecución completa previa, `pnpm test:db` 374/374 (18 archivos) y `pnpm test:e2e` 158 en verde, sin cambios SQL después. Pendiente del cierre de la Fase 3: el resumen de éxito con una importación real de rfaf.es, la sección de un equipo que ya tiene enlaces, `RFAF_CONTACT` en Vercel y aplicar en remoto las migraciones `team_sources` e `import_team_from_source`.

---

## [x] 3.3 · Actualizar desde la RFAF

**Objetivo.** Refresco opcional, lanzado por el usuario, de calendario y plantilla sin
pisar los datos propios.

**Cambio SDD.** `rfaf-refresh`

**Entregables.**
- Botón «Actualizar desde la RFAF» con vista previa de los cambios (añadidos, vínculos y avisos) y una confirmación que solo aplica lo previsto.
- Cada jugador y partido importado guarda una referencia estable (`source_ref`) que sobrevive a renombrados y cambios de fecha; las filas manuales que coinciden se vinculan sin tocar nada más.

**Depende de.** 3.2.

**Revisar.**
- Pulsar «Actualizar desde la RFAF» y revisar la vista previa antes de aplicar.
- Comprobar que los partidos jugados y sus minutos no cambian.

**Prompt de arranque.**

```text
/gentle-sdd-new rfaf-refresh
Paso 3.3 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md
y D-47 de docs/DECISIONS.md (reglas de fusión ya decididas).
Objetivo: botón «Actualizar desde la RFAF», lanzado solo por el administrador, que refresca
calendario y plantilla (D-06) con vista previa y confirmación.
Entregables: nunca pisa datos propios (partidos jugados, eventos, cambios manuales); la vista
previa agrupa añadidos, vínculos y avisos sin escribir nada; la confirmación vuelve a consultar
la RFAF y solo aplica si lo que se escribiría no ha cambiado (huella opaca, sin nombres).
Sin refrescos automáticos ni programados.
Los enlaces se leen de `team_sources` (paso 3.1: solo SELECT e INSERT); este paso no los edita
ni los borra, así que no añade UPDATE ni DELETE sobre esa tabla.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-18 · Implementado en `feature-3-rfaf-importer` (cambio SDD `rfaf-refresh`, un PR de fase con once commits por unidad de trabajo; el paso sigue sin marcar hasta archivar). Construido:
  - Base de datos (`20261219090000_rfaf_refresh.sql`): columnas `players.source_ref` y `matches.source_ref` (texto nulo, 1 a 200 caracteres, único por equipo cuando existe), disparador `app_private.guard_source_ref` (solo un administrador escribe `source_ref`, y una sola vez), concesión `update (source_ref)`, RPC de solo lectura `team_source_state` y `import_team_from_source` reemplazada por un bucle plpgsql con la decisión por fila compartida (ahora también vincula; devuelve además `players_linked` y `matches_linked`).
  - Aplicación (`src/application/importer/`): `source-ref.ts` (`normalizeKey`, `playerRef`, `matchRef`), `refresh-plan.ts` (`buildRefreshPlan`, puro), `refresh-fingerprint.ts` (SHA-256 de lo que se escribiría: añadidos y vínculos, sin avisos), `team-refresh.ts` (`previewTeamRefresh` y `confirmTeamRefresh`), `source-state-errors.ts`; el payload de 3.2 lleva `sourceRef` y `ImportCounts` las cifras de vinculados.
  - Adaptadores y composición: `team-source-state.ts` (lector del RPC) y `refreshRfafTeam` en `src/composition/admin.ts` (SHA-256 con `node:crypto`).
  - Interfaz: `refreshRfafTeamAction`, `RfafRefreshForm`, `ImportSummaryView` compartido (siete filas) y página con dos modos según exista fila en `team_sources`. Ver D-47.
- Decisiones del usuario (rondas P1 a P7 y resoluciones finales): el RPC de 3.2 sirve también al refresco y ahora vincula; `source_ref` es texto normalizado plano, fijo una vez puesto; un conflicto de referencia con una fila ACTIVA avisa y tiene precedencia sobre vincular; los archivados nunca se vinculan ni se reañaden (y un archivado con otra referencia se omite sin aviso); varias coincidencias sin vincular avisan sin vincular; un partido sin jornada (referencia nula) se trata como en 3.2 (duplicado por clave natural = omitido, si no se inserta con referencia nula, nunca se vincula); el resumen añade «Jugadores vinculados» y «Partidos vinculados»; la página muestra solo «Actualizar desde la RFAF» si el equipo tiene fila en `team_sources` y, si no, el formulario de enlaces con la importación de un clic.
- Comprobaciones: `pnpm lint`, `pnpm typecheck`, `pnpm test` (3583 pruebas en 266 archivos), pgTAP con `pnpm test:db` (19 archivos, 460 pruebas; el nuevo `19_rfaf_refresh.test.sql`, 84, y el 18 ampliado a 41), `pnpm test:integration` (44 pruebas; diez nuevas de paridad entre el plan y el RPC y de confirmación obsoleta) y `pnpm test:e2e` (158 pruebas; la prueba de un equipo con enlaces ahora comprueba el refresco). Ninguna prueba toca `rfaf.es`. La paridad plan/RPC se comprobó además con una mutación (quitar el paso de conflicto del plan hace fallar la prueba de integración).
- Tamaño: unas 3440 líneas añadidas y 115 borradas en 40 archivos fuera de la documentación (alrededor de dos tercios son pruebas y pgTAP) frente al presupuesto de 800 y a la previsión de 2300; un único PR de fase (excepción de tamaño autorizada de antemano). Ver el registro de desviaciones.
- Revisión visual con el MCP de Playwright (regla 14): **hecha el 2026-12-18**, después de la implementación (390 y 1440 px, claro y oscuro, más 360 px; una vista previa y una confirmación reales en un equipo local de usar y tirar). Encontró cinco defectos, corregidos en dos commits `fix(admin)`: el foco caía en `<body>` tras cada consulta, el resultado no tenía acción (ahora «Volver a actualizar»), sin cambios la acción se llamaba «Cancelar» (ahora «Volver»), «Se añadirán» mezclaba jugadores y partidos (ahora subgrupos con cifras en el título) y el diseño prometía una línea de explicación en los añadidos. Sin comprobar a la vista: «Se vincularán», «Avisos» y vinculados distintos de cero (exigirían nombres reales de menores). Las capturas de la vista previa no se guardan (D-17). Detalle en `docs/DESIGN-ROADMAP.md`. Comprobaciones tras las correcciones: `pnpm lint`, `pnpm typecheck`, `pnpm test` (3589 pruebas en 266 archivos) y `pnpm test:e2e` (158 pruebas; el e2e del equipo con enlaces comprueba además el foco en el error).
- Revisar (a mano, al cerrar la Fase 3, junto con las del 3.1 y el 3.2): en un equipo con enlaces guardados, pulsar «Actualizar desde la RFAF», leer la vista previa (añadidos, vínculos, avisos) y confirmar; repetir y comprobar que no hay cambios; comprobar que un partido jugado conserva eventos, minutos y marcador. Al cerrar la fase hay que poner `RFAF_CONTACT` en Vercel y aplicar en la base remota las migraciones `team_sources`, `import_team_from_source` y `rfaf_refresh`.
- Documentos actualizados: `docs/ROADMAP.md` (esta nota, el prompt del 3.3 y el registro de desviaciones), `docs/DECISIONS.md` (D-47 nueva, D-28 y D-46 enmendadas, índice), `docs/ARCHITECTURE.md` y `docs/DESIGN-ROADMAP.md`.
- Cierre (2026-12-18): cambio SDD `rfaf-refresh` archivado (Engram: `sdd/rfaf-refresh/archive-report`), con 39 de 39 tareas y sin forzar el estado nativo. Veredicto de verificación: PASS WITH WARNINGS, sin críticos, 19 de 19 requisitos y 67 de 67 escenarios. Especificaciones principales: `sdd/specs/rfaf-refresh` (nueva) y `sdd/specs/rfaf-team-import` (creada ahora, porque el 3.2 no la había escrito). Avisos aceptados como notas: la concurrencia real del aplicado solo se cubre en parte (`FOR UPDATE` comprobado en el código de la función y una segunda ejecución en serie, sin dos confirmaciones simultáneas) y falta la tabla de evidencias TDD por tarea en el progreso del aplicado. La pasada visual que el informe de archivo daba por pendiente se hizo después (ver la nota de la revisión visual). Quedan pendientes del cierre de la Fase 3 las comprobaciones de «Revisar», `RFAF_CONTACT` en Vercel y la migración `20261219090000_rfaf_refresh.sql` en la base remota.

## [x] 3.4 · Diagnóstico de la importación en producción

**Objetivo.** Saber por qué falla en producción la importación desde la RFAF (hallazgo de las
pruebas manuales del 2026-12-22). Este paso solo **diagnostica**: añade una traza estructural y
sin nombres a los registros del servidor y no arregla el fallo (D-53).

**Cambio SDD.** `rfaf-production-diagnostics`

**Entregables.**
- El cliente y el adaptador de la RFAF emiten eventos saneados (peticiones, estados, redirecciones, errores de transporte y fallos de análisis con marcadores numéricos de la página) por una dependencia opcional `onTrace`; no escriben nunca en la consola.
- La composición escribe una sola línea JSON por importación (`rfaf-import ...`): el detalle completo si falla (`console.error`) y solo el recuento si funciona (`console.info`), acotada a 50 eventos y 16 KB.
- Sin nombres de jugadores, equipos ni rivales, cuerpos, cookies, valores de consulta, User-Agent ni `RFAF_CONTACT`; un fallo del diagnóstico nunca cambia el resultado de la importación. Decisión D-53.

**Depende de.** 3.3.

**Revisar.**
- Desplegar la rama, reproducir la importación en producción (Vercel) y leer los Runtime Logs **dentro de la hora siguiente** (el plan Hobby solo los conserva una hora).
- Comprobar que la línea `rfaf-import` identifica la secuencia de peticiones, sus estados y el analizador que falla, y que no contiene nombres ni datos personales.
- Con lo que muestre la línea, decidir el arreglo del fallo real en otro cambio.

**Prompt de arranque.**

```text
/gentle-sdd-new rfaf-production-diagnostics
Paso 3.4 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md
y D-53 de docs/DECISIONS.md (traza de diagnóstico ya decidida).
Objetivo: diagnosticar por qué falla en producción la importación desde la RFAF (pruebas
manuales del 2026-12-22) sin arreglarla todavía.
Entregables: el cliente y el adaptador emiten eventos saneados por `onTrace` (peticiones,
redirecciones, errores de transporte y fallos de análisis con marcadores numéricos); la
composición escribe una sola línea JSON `rfaf-import ...` por importación (detalle si falla,
recuento si funciona; máximo 50 eventos y 16 KB). Nunca nombres de jugadores, equipos ni
rivales, cuerpos, cookies, valores de consulta, User-Agent ni RFAF_CONTACT; un fallo del
diagnóstico no cambia el resultado de la importación. Dominio y aplicación no cambian.
Rama: la del PR `-closeout` de la Fase 3 (`feature-3-rfaf-importer-closeout`).
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-22 · Implementado en `feature-3-rfaf-importer-closeout` (cambio SDD `rfaf-production-diagnostics`, dentro del PR `-closeout` de la Fase 3, con cinco unidades de trabajo; el paso se marcó al archivar, ver abajo). Construido: ayudantes de saneado y tipos de evento (`src/infrastructure/rfaf/trace.ts`), eventos `hop` y `transport` en el cliente, eventos `parse` en el adaptador (con el tipo `RfafTraceEvent` como única exportación nueva de `index.ts`) y búfer por importación con el sumidero `log` en `src/composition/rfaf.ts`. Ver D-53.
- Decisiones del usuario tras el diseño: el título de la página se conserva en los eventos `parse` (espacios colapsados, 80 caracteres como máximo y los nombres de equipo conocidos sustituidos por `[team]`); una redirección fuera de `www.rfaf.es` registra solo el nombre del host (`locationHost`), no su ruta.
- Correcciones que hay que aplicar a la especificación al archivar: RID-5 (el destino de una redirección a otro host es `locationHost`, no el marcador `external`) y RID-6 (el título se conserva en los eventos `parse` y se redacta con `[team]`, en lugar de omitirse). Los eventos `hop` y `transport` llevan además su índice `hop` (0 en la primera petición de la importación).
- Revisar (a mano, tras desplegar): ver «Revisar». Nada en `rfaf.es` se prueba desde las pruebas automáticas.
- Verificación (2026-12-22): veredicto PASS WITH WARNINGS, 0 críticos y 0 bloqueantes; 13 de 13 requisitos y 58 de 58 escenarios. `pnpm lint` sin errores (dos avisos previos en `tests/integration/rfaf-refresh.test.ts`), `pnpm typecheck` correcto y `pnpm test` en verde (354 archivos, 4842 pruebas); pruebas de integración del importador 6 de 6 con Docker. Avisos aceptados: el título de la plantilla no se redacta en la fase de plantilla, porque el nombre del equipo aún no se conoce (residuo en D-53); la excepción de tamaño (1343 líneas) está en el registro de desviaciones.
- Comprobación manual de «Revisar» (RID-7 S7), hecha el 2026-12-22 a las 20:00 (UTC): en los Runtime Logs de Vercel se leyó la línea `rfaf-import` de un fallo de producción, desplegado desde `main` tras el PR #13. No contenía nombres, cookies ni valores de consulta.
- Hallazgo de producción (2026-12-22): desde Vercel, la primera petición a la página del equipo devuelve HTTP 200 con el cuerpo vacío, sin `content-type`, con cookie de sesión y sin redirección; el analizador de la plantilla falla con todos los marcadores a cero y sin título. En local, el mismo cliente recibe 302 a `/pnfg/NLogin`, luego 302 de vuelta y después la página. La función se ejecutó en la región `cdg1`, aunque `vercel.json` declara `fra1`. La causa no está confirmada: la hipótesis sin probar es un trato distinto a las IP de centros de datos, o un calentamiento de sesión que una segunda petición con la cookie superaría. El arreglo requiere una decisión sobre D-06 y se plantea en otro paso.
- Especificaciones principales actualizadas al archivar (Engram): `sdd/specs/rfaf-import-diagnostics` (nueva), `sdd/specs/rfaf-team-onboarding` (RTO-8 modificado; S-RTO-19b y S-RTO-19c añadidos) y `sdd/specs/rfaf-team-import` (RI-10 modificado; S2 sustituido y S4 añadido). Las correcciones pedidas al archivar quedan aplicadas (RID-5 con `locationHost`, RID-6 con el título conservado y `[team]`).
- Cambio SDD `rfaf-production-diagnostics` archivado el 2026-12-22 (Engram: `sdd/rfaf-production-diagnostics/archive-report`). Paso marcado como hecho. Documentos actualizados en este cierre: `docs/ROADMAP.md`.

## [x] 3.5 · Repetir la petición cuando la RFAF responde vacío

**Rama:** `feature-3-rfaf-importer-closeout-2`

**Objetivo.** Arreglar, si la hipótesis es cierta, el fallo de producción hallado en el 3.4: la
RFAF responde HTTP 200 con el cuerpo vacío y una cookie de sesión. El cliente repite esa misma
petición una sola vez, ya con la cookie, a ritmo normal y dentro del tope de peticiones (D-54).
La hipótesis (la primera petición solo calienta la sesión) no está probada; si es falsa, la traza
del 3.4 mostrará dos respuestas vacías seguidas.

**Cambio SDD.** `rfaf-session-retry`

**Entregables.**
- El cliente de la RFAF repite una vez por llamada a `get()` una respuesta 200 vacía (0 bytes) que trae `Set-Cookie`, a la misma URL final y con la cookie en la petición. Pasa por el mismo camino que el resto: 3 s de separación, tope de 15 peticiones y recuento incluidos.
- 403, 429, captcha, 5xx y errores de red siguen sin reintentarse nunca; una respuesta no vacía o sin cookie tampoco se repite.
- El evento `hop` de la repetición lleva `repeat: true` (solo ahí; el campo no existe en el resto) y la línea `rfaf-import` cuenta la repetición en `requests`.
- Decisión D-54 y enmienda de D-06 en `docs/DECISIONS.md`; `docs/ARCHITECTURE.md` actualizado.

**Depende de.** 3.4.

**Revisar.**
- Desplegar la rama, ejecutar la importación en producción (Vercel) y leer la línea `rfaf-import` en los Runtime Logs **dentro de la hora siguiente** (el plan Hobby solo los conserva una hora).
- Comprobar que la importación funciona, o que la línea muestra dos saltos vacíos y el segundo lleva `repeat: true` (evidencia para la siguiente decisión).

**Prompt de arranque.**

```text
/gentle-sdd-new rfaf-session-retry
Paso 3.5 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md,
D-06 y D-53 de docs/DECISIONS.md y las Notas del paso 3.4 (hallazgo de producción).
Objetivo: cuando la RFAF responde HTTP 200 con el cuerpo vacío y una cookie de sesión, el
cliente repite esa petición una sola vez por llamada a `get()`, a la URL final, con la cookie,
por el mismo camino de separación y tope. 403, 429, captcha, 5xx y errores de red nunca se
reintentan. El salto de la repetición lleva `repeat: true` en la traza.
Entregables: cambio en el cliente y en la traza de `src/infrastructure/rfaf`, pruebas, D-54 y
enmienda de D-06 en docs/DECISIONS.md, y docs/ARCHITECTURE.md. Dominio y aplicación no cambian.
Rama: `feature-3-rfaf-importer-closeout-2`.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-22 · Implementado en `feature-3-rfaf-importer-closeout-2` (cambio SDD `rfaf-session-retry`, cinco unidades de trabajo, un commit cada una). Construido: la repetición única en `run()` de `src/infrastructure/rfaf/client.ts`, el campo opcional `repeat?: true` del evento `hop` en `trace.ts` y pruebas del cliente, del adaptador y de la línea `rfaf-import`. Ver D-54. El paso se marcó al archivar (2026-12-23), tras la comprobación en producción descrita abajo.
- Comprobaciones: `pnpm lint` sin errores (dos avisos previos en `tests/integration/rfaf-refresh.test.ts`), `pnpm typecheck` correcto y `pnpm test` en verde (354 archivos, 4874 pruebas). Nada en `rfaf.es` se prueba desde las pruebas automáticas.
- Revisar (a mano, tras desplegar): ver «Revisar». La hipótesis de que la primera petición solo calienta la sesión sigue sin probarse.
- Verificación (2026-12-23, `sdd-verify` de `rfaf-session-retry`): veredicto PASS, 0 críticos y 0 bloqueantes; 6 de 6 requisitos y 25 de 25 escenarios (24 automáticos y 1 manual, SPEC-M1). `pnpm test` en verde (354 archivos, 4874 pruebas), `pnpm typecheck` correcto y `pnpm lint` sin errores (dos avisos previos en `tests/integration/rfaf-refresh.test.ts`).
- Resultado en producción (2026-12-22, tras el PR #14): la traza muestra dos respuestas 200 vacías seguidas; la segunda lleva `repeat: true` y el resultado es `failed`. La importación sigue fallando, así que la repetición no basta y la hipótesis de que la primera petición solo calienta la sesión queda descartada.
- Investigación (2026-12-23): la función de producción y la de vista previa se ejecutan en `fra1`, según la pestaña Resources del despliegue y el detalle de la petición («Received in Paris (cdg1) → Routed to Frankfurt (fra1)»). El `cdg1` del campo Execution del registro es el punto de entrada, no la región de la función; esto corrige la lectura del 3.4 (ver el registro de desviaciones). Con el mismo código, la misma región y el mismo User-Agent, producción recibe la página vacía y la vista previa recibe la página completa. Hipótesis principal, sin confirmar: la RFAF filtra las IP de salida de producción.
- Siguiente paso: el 3.6 (más abajo) añade a la traza los nombres de las cabeceras y de las cookies de respuesta, más una lista cerrada de valores, para comparar producción y vista previa. Exigió enmendar D-53 (D-55).
- Cambio SDD `rfaf-session-retry` archivado el 2026-12-23 (Engram: `sdd/rfaf-session-retry/archive-report`). Especificaciones principales: `sdd/specs/rfaf-request-policy` (nueva, RP-1..RP-12) y `sdd/specs/rfaf-import-diagnostics` (RID-1, RID-3, RID-7 y RID-8 modificados). Cierre en la rama `feature-3-rfaf-importer-closeout-3` (ver el registro de desviaciones). Documentos actualizados en este cierre: `docs/ROADMAP.md`.

## [ ] 3.6 · Nombres de cookies y cabeceras de la RFAF en la traza

**Rama:** `feature-3-rfaf-importer-closeout-3`

**Objetivo.** Comparar, con la traza, lo que la RFAF responde a producción y a una vista previa
con el mismo código, la misma región y el mismo User-Agent, para confirmar o descartar que filtre
las IP de salida de producción. El paso solo **diagnostica**: no cambia ninguna petición (D-55).

**Cambio SDD.** `rfaf-response-fingerprint`

**Entregables.**
- Cada evento `hop` de la traza lleva `headers` y `cookies` (solo nombres, saneados, sin repetidos, ordenados y como mucho 30) y, si la respuesta trae alguna, `headerValues` con la lista cerrada `server`, `via`, `x-powered-by`, `content-length`, `x-cache`, `x-served-by` y `cf-ray` (valores saneados o `"invalid"`).
- Nunca valores de cookies, atributos de cookies, valores de otras cabeceras ni `RFAF_CONTACT`. Los eventos `transport` y `parse` no cambian.
- Saneadores puros en `src/infrastructure/rfaf/trace.ts`, relleno en el cliente y pruebas; los límites de 50 eventos y 16 KB por línea se mantienen.
- Decisión D-55 (enmienda de D-53) en `docs/DECISIONS.md`; `docs/ARCHITECTURE.md` actualizado.

**Depende de.** 3.5.

**Revisar.**
- Desplegar la rama, importar el mismo equipo en producción y en una vista previa y leer las dos líneas `rfaf-import` en los Runtime Logs **dentro de la hora siguiente** (el plan Hobby solo los conserva una hora).
- Comparar `headers`, `cookies` y `headerValues` de ambas y anotar aquí el veredicto (SPEC-M1): `confirmed` (difieren de un modo que apoya un filtro por IP), `refuted` (difieren de un modo que lo contradice) o `inconclusive` (se parecen o falta una línea). Comprobar que ninguna línea lleva valores de cookies ni otros datos prohibidos.

**Prompt de arranque.**

```text
/gentle-sdd-new rfaf-response-fingerprint
Paso 3.6 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md,
D-53, D-54 y D-55 de docs/DECISIONS.md y las Notas del paso 3.5 (resultado en producción e
investigación).
Objetivo: añadir al evento `hop` de la traza `headers` y `cookies` (nombres saneados, sin
valores ni atributos) y `headerValues` (lista cerrada de siete cabeceras, valores saneados o
"invalid"), para comparar producción y vista previa. No cambia ninguna petición.
Entregables: saneadores en `src/infrastructure/rfaf/trace.ts`, relleno en el cliente, pruebas,
D-55 en docs/DECISIONS.md y docs/ARCHITECTURE.md. Dominio y aplicación no cambian.
Rama: `feature-3-rfaf-importer-closeout-3`.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**

---

# Fase 4 — Sin conexión y PWA

**Rama:** `feature-4-offline-pwa`

Al terminar esta fase la app se instala en el móvil y el partido en vivo funciona sin
cobertura (D-12).

## [x] 4.1 · PWA instalable

**Objetivo.** Manifiesto, iconos y service worker; la interfaz del partido carga sin red.

**Cambio SDD.** `pwa`

**Entregables.**
- Manifiesto, iconos y service worker con la estrategia de caché acordada.

**Depende de.** 1.10.

**Revisar.**
- Abrir la app en el móvil, instalarla en la pantalla de inicio y abrirla desde el icono.
- Activar el modo avión y comprobar que la pantalla del partido carga.
- Comprobar que la cabecera no queda bajo la barra de estado ni el notch, en vertical y en
  horizontal.
- Ver la imagen de arranque al abrir la app instalada en un iPhone.
- Comprobar que el icono adaptable de Android no recorta la marca.
- Pasar la auditoría de instalabilidad de Lighthouse sobre la URL desplegada (HTTPS).
- Estas comprobaciones se harán todas juntas al final del desarrollo, con la app real.

**Prompt de arranque.**

```text
/gentle-sdd-new pwa
Paso 4.1 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Es el primer paso de la Fase 4: trabaja en una rama nueva de fase, feature-4-offline-pwa.
Objetivo: app instalable en el móvil con manifiesto, iconos y service worker; la interfaz del
partido carga sin red (D-12). Plantéame la estrategia de caché antes de implementarla.
Usa la skill mobile-native para la sensación nativa.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-18 · Implementado en la rama `feature-4-offline-pwa` (cambio SDD `pwa`, un commit por unidad de trabajo); decisión D-48. El paso se marca como hecho al archivar el cambio.
- Service worker a mano con esbuild (`pnpm sw:build`), iconos y 24 imágenes de arranque de iPhone (`pnpm pwa:assets`), manifiesto, metadatos de iOS, márgenes de zona segura, página `/offline.html`, prueba de arquitectura (`tests/architecture/pwa-boundaries.test.ts`) y e2e `pwa-offline.spec.ts` más `pwa-smoke.spec.ts` (`@smoke`).
- Pendiente a mano, en dispositivos reales: instalar desde Safari y Chrome, ver la imagen de arranque, comprobar las zonas seguras en vertical y horizontal y probar el modo avión.
- Cierre (2026-12-21): cambio SDD `pwa` archivado (Engram: `sdd/pwa/archive-report`), con 36 de 36 tareas. Veredicto de verificación: PASS WITH WARNINGS, sin críticos, 19 de 19 requisitos y 46 de 46 escenarios, tras dos enmiendas de la especificación (ver el registro de desviaciones). Especificaciones principales: `sdd/specs/pwa-install` (con la sección de aceptación manual) y `sdd/specs/offline-shell`. Pruebas: 3853 unitarias y 171 e2e en verde. Quedan para la campaña final en dispositivos reales las comprobaciones de «Revisar» y la pasada visual con el MCP de Playwright, que no conectó en esta sesión.

---

## [x] 4.2 · Almacén local de eventos

**Objetivo.** Adaptador de IndexedDB para el puerto de eventos del paso 1.3.

**Cambio SDD.** `local-event-store`

**Entregables.**
- Partido completo registrado sin conexión.
- Los eventos solo se escriben en el dispositivo; subirlos al servidor es del paso 4.3.

**Depende de.** 4.1.

**Revisar.**
- Con el modo avión activado, registrar un partido completo con cambios y goles.
- Cerrar y volver a abrir la app sin conexión y comprobar que el partido sigue intacto.

**Prompt de arranque.**

```text
/gentle-sdd-new local-event-store
Paso 4.2 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: adaptador de IndexedDB (p. ej., Dexie) para el puerto del almacén de eventos de 1.3 (D-12).
Entregables: los eventos se escriben primero en local y el partido nunca espera a la red; un
partido completo se registra sin conexión y sobrevive a recargas. El dominio no cambia. En este
paso los eventos no se suben al servidor: eso es del 4.3.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-21 · Implementado en la rama `feature-4-offline-pwa` (cambio SDD `local-event-store`, un commit por unidad de trabajo); decisión D-49, que enmienda D-12 y D-48. El paso se marca como hecho al archivar el cambio.
- Puerto `LocalEventLog` y casos de uso `planSeed` y `recordOfflineEvent` en `src/application/match`; adaptador Dexie 4.4 en `src/infrastructure/local-store` (base `ge-local`, clave `[matchId+eventId]`, secuencia única por partido, `syncState`); composición perezosa en `src/app/_local-store` con una excepción de ESLint acotada y una prueba de arquitectura (`tests/architecture/local-store-boundaries.test.ts`); `useLiveLog` y `LiveConsole` registran primero en local; `OfflineWarmup` precarga el almacén; e2e `pwa-offline.spec.ts` con un partido completo sin conexión y recarga.
- Decisiones posteriores al diseño (usuario, 2026-12-21): PD1 (si todas las filas locales son `synced`, se adoptan también los eventos posteriores del servidor), PD2 (sin IndexedDB o si falla al abrir: registro en memoria y aviso permanente, sin acción de servidor de respaldo) y PD3 (calentar la copia una vez por montaje, sin `revision`).
- Huecos aceptados hasta el 4.3: el informe, los invitados y la carga de `/directo` leen el servidor y no ven los eventos solo locales; no se purgan los eventos sin sincronizar; se supone una sola pestaña; las secuencias locales son solo un orden local (el 4.3 las reasigna en el servidor); la alineación y los invitados siguen siendo en línea.
- Pruebas (2026-12-21): `pnpm lint` y `pnpm typecheck` limpios (los dos avisos de `rfaf-refresh.test.ts` ya existían); `pnpm test` 3971 en verde (299 archivos); `pnpm test:e2e` 173 de 173 en verde (2 nuevas en `pwa-offline.spec.ts`: partido completo sin conexión con recarga, y el servidor solo con la alineación). Las pruebas e2e de `live-match`, `live-tactics` y `match-corrections` se adaptaron al almacén local (ver el registro de desviaciones).
- Pendiente a mano, en un dispositivo real: registrar un partido completo en modo avión, cerrar la app y reabrirla sin conexión (lo de «Revisar»). Se hará en la campaña final con la app real, como en el 4.1.
- Cierre (2026-12-21): cambio SDD `local-event-store` archivado (Engram: `sdd/local-event-store/archive-report`), con 36 de 36 tareas. Veredicto de verificación: PASS WITH WARNINGS, sin críticos (`sdd/local-event-store/verify-report`). Especificaciones principales: `sdd/specs/local-event-store` (nueva) y `sdd/specs/live-match-console` (con R4.17 enmendado y LC3, LC5, LC6 y LC8 según la decisión PD1). Pruebas: 3971 unitarias en verde (299 archivos) y 173 e2e en verde; lint sin errores (2 avisos previos) y typecheck limpio. Avisos heredados: el e2e se escribió después del comportamiento (registro de desviaciones) y se quitó de `live-match` la comprobación de que la alineación redirige a `directo` tras el final, que el paso 4.3 debe restaurar. Quedan para la campaña final en dispositivos reales el aviso permanente del dispositivo (sin revisión visual, al no haber MCP de Playwright) y la prueba de «Revisar».

---

## [x] 4.3 · Sincronización

**Objetivo.** Subir los eventos pendientes al volver la red, con un único dispositivo por
partido.

**Cambio SDD.** `event-sync`

**Entregables.**
- Cola de envío idempotente y estado visible de sincronización.
- Un único dispositivo por partido: reserva en el servidor, relevo confirmado y liberación automática (D-50).
- Los lectores del servidor (alineación, informe, invitados) ven lo subido y avisan de lo pendiente.

**Depende de.** 4.2.

**Revisar.**
- Registrar un partido sin conexión, desactivar el modo avión y ver el estado «sincronizado».
- Abrir el mismo partido en otro dispositivo y comprobar que los minutos coinciden.
- Cortar la red a mitad del envío y comprobar que no se duplican eventos.

**Prompt de arranque.**

```text
/gentle-sdd-new event-sync
Paso 4.3 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Objetivo: subir a Supabase los eventos pendientes al volver la red (D-12).
Entregables: cola de envío idempotente (reintentar no duplica eventos); un único dispositivo
registra cada partido, así que no hay fusiones; estado de sincronización visible para el
entrenador. La asignación y la liberación del dispositivo de un partido se decidieron en D-50 (reserva con época, relevo confirmado y liberación al salir con el partido terminado, PD-8).
Heredado de 4.2 (D-49): restaurar en `live-match.spec` la comprobación de redirección de la alineación tras el final, y resolver los huecos aceptados de 4.2 (lectores del servidor, reasignación de secuencias y regla de purga).
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- Obligaciones heredadas de 4.2 (2026-12-21, D-49), cumplidas: (1) restaurada en `tests/e2e/live-match.spec.ts` la comprobación de que la alineación de un partido empezado redirige a `directo` una vez subido (S72), con el caso contrario (S73: mientras hay filas pendientes se muestra el aviso y no hay redirección); (2) cerrados los huecos aceptados de 4.2: los lectores del servidor ven lo subido y avisan de lo pendiente, el servidor reasigna las secuencias al subir (`markSynced`) y la regla de purga está fijada (D-50).
- 2026-12-21 · Implementado en la rama `feature-4-offline-pwa` (cambio SDD `event-sync`, once unidades de trabajo, la última (WU11) por PD-8, con un commit por unidad, sin subir); decisión D-50, que enmienda D-12 y D-49. El paso se marcó `[x]` al archivar el cambio (ver el cierre).
- Qué hace: el dispositivo reserva el partido en el servidor al abrir `/directo` con conexión (reserva con época, `claim_match_recording`), registra sin red y sube los eventos pendientes en lotes de hasta 50 con una cola serie (reintento con espera de 2, 4, 8… hasta 60 s). El servidor acepta solo al titular de la reserva (`append_match_event` de cuatro argumentos, con la comprobación dentro del bloqueo de fila), asigna las secuencias y devuelve el registro. Otro entrenador del equipo puede tomar el relevo tras confirmar un aviso con la última subida del dispositivo anterior; lo que ese dispositivo no subió pasa a eventos «huérfanos»: no se vuelven a subir, se ven en solo lectura y solo se borran al volver a entrar. Con el partido terminado y todo subido, la reserva se libera al salir de la consola (PD-8): con la consola abierta se conserva y varias correcciones seguidas no piden reabrir. Chip de estado en la consola (Sincronizado, N eventos sin subir, Sin conexión, errores), aviso de subida pendiente en alineación e informe, y aviso al cerrar sesión con eventos sin subir.
- Decisiones del usuario antes de la propuesta (once, resumidas en D-50) y después del diseño, PD-1 a PD-7: reapertura silenciosa tras la liberación, consola de solo lectura sin reserva y sin conexión, comprobación dentro de `append_match_event`, el servidor rechaza escrituras sin token en un partido reservado, «Descartar este evento» solo para el rechazado y nunca subido, purga de `/entrar` por partido sin pendientes, y huérfanos solo borrables en esa purga.
- PD-8 (2026-12-21, tras la implementación): el usuario cambió la regla de liberación porque el e2e mostró una reapertura por cada corrección. Ahora se libera al salir de `/directo` (desmontar o `pagehide`) con el partido terminado y sin pendientes, de mejor esfuerzo; la liberación va por un Route Handler (`directo/release`) con `sendBeacon` y `fetch` con `keepalive`, no por Server Action (D-50). Pruebas tras PD-8: `pnpm test` 4458 en verde (328 archivos), `pnpm test:e2e` 178 de 178, `pnpm typecheck` y `pnpm lint` limpios, `pnpm build` correcto. Tamaño del paso: unas 9.800 líneas añadidas y 470 borradas en unos 110 archivos fuera de la documentación (PD-8 añadió 1.095 y quitó 265 en 28 archivos).
- Pruebas antes de PD-8 (2026-12-21): `pnpm typecheck` y `pnpm lint` limpios (los dos avisos de `rfaf-refresh.test.ts` ya existían); `pnpm test` 4411 en verde (324 archivos); `pnpm test:integration` 74 en verde (7 archivos, tras `pnpm db:reset`); `pnpm test:e2e` 176 de 176 (3 más que en 4.2: mitad de envío cortada, relevo con huérfanos y redirección con filas pendientes; los e2e de `pwa-offline`, `live-match`, `live-tactics` y `match-corrections` se adaptaron a la reserva, ver el registro de desviaciones); `pnpm build` correcto. S32: sin importaciones prohibidas en `src/domain` (solo se añadieron dos rutas de campo a `FieldPath`) y sin claves en el paquete del cliente ni en `.env.example`.
- Comprobado por primera vez de extremo a extremo (hasta entonces solo con dobles): `router.refresh()` tras una reserva adopta el registro del servidor (el segundo dispositivo ve el partido ya empezado tras el relevo), una subida cortada a mitad se reintenta sin duplicar eventos, y un partido registrado sin red llega entero al servidor con las secuencias asignadas por este.
- Pendiente a mano: la prueba en dos dispositivos reales de «Revisar». La revisión visual con el MCP de Playwright, que no conectó en la sesión del paso, se hizo el 2026-12-21 (ver más abajo).
- Al aplicar la migración `20261221090000_match_recording_claim.sql` en la base remota (cierre de la Fase 4), recordar que elimina `append_match_event` de dos argumentos; la reversión es una migración compensatoria hacia delante (D-25).
- Cierre (2026-12-21): cambio SDD `event-sync` archivado (Engram: `sdd/event-sync/archive-report`), con las 11 fases de tareas completas (1.1 a 11.6). Veredicto de verificación: PASS WITH WARNINGS, sin críticos (`sdd/event-sync/verify-report`; 37 de 37 requisitos y 135 de 135 escenarios, en HEAD `a97dda6`). Especificaciones principales: `sdd/specs/event-sync` y `sdd/specs/match-recording-claim` (nuevas); `sdd/specs/local-event-store` (LES-4 y LES-6 enmendados; LES-8 a LES-11 añadidos) y `sdd/specs/live-match-console` (R4.17 enmendado; LC3 y LC5 según ES-8; LC9 a LC11 añadidos; huecos aceptados de 4.2 cerrados). Decisión: D-50, con PD-8.
- Corrección tras la verificación: la ruta que libera la reserva (`directo/release`) aceptaba peticiones sin cabecera `Origin`; ahora las rechaza (sugerencia 1 del informe). Corregido en `3a6313c` (prueba en rojo y luego en verde, 11 de 11) y D-50 actualizado en `a5a35c9`. Los navegadores envían `Origin` en `sendBeacon` y en `fetch` con `keepalive`: los e2e `match-corrections` y `pwa-offline` pasan (27 de 27), y `typecheck` y `lint` quedan limpios.
- Avisos aceptados, pendientes a la fecha del cierre: (1) la revisión visual con el MCP de Playwright no se ha hecho (no conectó en esta sesión), y la prueba en dos dispositivos reales de «Revisar» queda para la campaña final; (2) la liberación al salir es de mejor esfuerzo en `pagehide`: si no llega, la reserva se queda en ese dispositivo hasta que reabra `/directo` y salga de nuevo, o hasta un relevo; (3) una prueba unitaria intermitente, no identificada, falló dos veces durante la implementación; la última ejecución completa fue limpia.
- Sigue pendiente, como se indica arriba, aplicar la migración `20261221090000_match_recording_claim.sql` en la base remota junto con el código en el cierre de la Fase 4 (sugerencia 2 del informe).
- Revisión visual con el MCP de Playwright (regla 14), hecha el 2026-12-21 tras el cierre: ocho estados (solo lectura con «Reintentar»; reservado por otro dispositivo con el diálogo «Tomar el relevo»; «Volver a abrir para corregir»; panel «Eventos no subidos»; chip de sincronización; avisos de `/entrar`; aviso al cerrar sesión; aviso de subida pendiente en alineación e informe) a 360 y 414 px, en tema claro y oscuro; maquetación, objetivos de 44 px y contraste AA correctos. Encontró cinco defectos, ya corregidos con prueba en rojo y luego en verde: (1) con el mismo partido terminado abierto en dos pestañas, la pestaña que seguía abierta no veía la liberación hecha por la otra hasta que cambiaba su registro y aceptaba una corrección; ahora vuelve a leer su reserva local al recibir el foco o al hacerse visible y pasa a «Volver a abrir para corregir» antes de aceptar un evento, sin esperar nunca a la red (D-12), y el aviso solo dice «todo está subido» si no queda nada pendiente («Queda 1 evento por subir» / «Quedan N eventos por subir»); (2) el botón «Tomar el relevo» del aviso se oculta mientras el diálogo está abierto; (3) un evento rechazado al subir muestra «El servidor no acepta este evento. Reinténtalo o descártalo.» en lugar del mensaje genérico de evento no válido, que se mantiene para el guardado en directo; (4) el aviso de huérfanos de `/entrar` usa el singular «Se elimina … 1 evento que no se subió»; (5) el aviso de subida pendiente dice «Se subirá» con un evento. Detalle visual en `docs/DESIGN-ROADMAP.md`.

---

# Fase 5 — Familias y estadísticas

**Rama:** `feature-5-families-stats`

## [x] 5.1 · Enlace secreto de familias

**Objetivo.** Vista de solo lectura por equipo con token regenerable (D-07).

**Cambio SDD.** `family-link`

**Entregables.**
- Enlace `/familias/<token>` de solo lectura con el calendario y regeneración del token.

**Depende de.** 1.7, 0.5.

**Revisar.**
- Abrir el enlace de familias en un móvil sin sesión y ver el calendario.
- Regenerar el token y comprobar que el enlace antiguo deja de funcionar.

**Prompt de arranque.**

```text
/gentle-sdd-new family-link
Paso 5.1 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Es el primer paso de la Fase 5: trabaja en una rama nueva de fase, feature-5-families-stats.
Objetivo: enlace secreto de solo lectura por equipo (p. ej., /familias/<token>) (D-07).
Entregables: token largo y aleatorio, regenerable por el entrenador o el administrador (el
anterior deja de funcionar al instante); sin login; muestra el calendario; páginas no
indexables. Nada de usuario y contraseña compartidos.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-21 · Implementado en la rama `feature-5-families-stats` (cambio SDD `family-link`, nueve unidades de trabajo con un commit por unidad, más la corrección de la revisión visual, sin subir); decisión D-51, que amplía D-07. El paso no se marca `[x]` hasta archivar el cambio.
- Qué hace: cualquier entrenador del equipo o el administrador del club crea bajo demanda, desde «Enlace para familias» en la página del equipo (`/equipos/[teamId]/familias`), un enlace `/familias/<token>` de solo lectura. El token son 32 bytes aleatorios en base64url (43 caracteres); la base de datos guarda solo su hash SHA-256 y el enlace se muestra una única vez, al crearlo o regenerarlo, con «Copiar enlace». «Regenerar» y «Desactivar enlace» piden una confirmación en el propio panel; el enlace anterior deja de funcionar al instante. La página pública muestra el nombre del equipo y el calendario en «Próximos» y «Jugados» (fecha, hora o «Hora por confirmar», rival, local o visitante, jornada y competición), sin sesión, sin cookies y sin indexar; cualquier enlace que no se puede mostrar responde el mismo 404, «Enlace no disponible».
- Commits: `c5b2d81` (tabla `team_family_links` y RPC `public.family_calendar(p_token_hash text)` para `anon`; pgTAP `20_family_links` y `04_anon` actualizado), `f4f31bb` (dominio: forma del token y `splitCalendar` genérico), `ad28c49` (casos de uso y adaptadores en memoria), `b260941` (almacén de Supabase, cliente `anon`, tokens con `node:crypto` y composición `src/composition/family.ts`), `f099da9` (service worker: la página del entrenador nunca se guarda, `/familias` fijada a `navigation-fallback`, `PwaRegistrar` no registra en `/familias` y `public/sw.js` regenerado), `3df8a88` (`kickoffLabel` pasa a `src/app/_lib`), `85905ec` (página del entrenador con el enlace de una sola vez y las confirmaciones, y el botón del equipo), `6efd565` (página pública y cabeceras de `/familias/:path*`), `76c9c30` (6 pruebas de integración y 5 e2e) y `138afa3` (correcciones de la revisión visual).
- Decisiones del usuario (2026-12-21): las ocho previas a la propuesta (solo el hash, campos básicos, resultados para el 5.2 y D-16, creación bajo demanda, entrenadores del equipo y administrador, «Desactivar enlace», confirmación explícita, nombre del equipo con «Próximos» y «Jugados» y no indexación por cabecera y meta, sin `robots.txt`) y una posterior al diseño: el service worker no se registra en `/familias`. Con la propuesta se aceptó dejar fuera del alcance la limitación de peticiones en la ruta pública. Todo en D-51.
- Pruebas (2026-12-21): `pnpm test` 4607 en verde (342 archivos); `pnpm lint` y `pnpm typecheck` limpios; `pnpm test:db` 518 en verde; `pnpm test:integration` 80 en verde (incluye que el administrador del club gestiona el enlace de un equipo sin miembros); e2e `family-link` 5 de 5. Comprobado de extremo a extremo que Next conserva `Cache-Control: no-store` en la respuesta 200 de `/familias`.
- Tamaño del paso: 3.046 líneas añadidas y 20 borradas en 60 archivos fuera de la documentación (unas 1.970 son pruebas y pgTAP); ver el registro de desviaciones.
- Revisión visual con el MCP de Playwright (regla 14), hecha el 2026-12-21 con `pnpm start` contra la pila local y un equipo desechable: ocho estados (botón del equipo; página del entrenador sin enlace; enlace recién creado con «Copiar enlace»; confirmaciones de regenerar y desactivar; página pública con próximos y jugados, incluida «Hora por confirmar»; página pública vacía; 404 «Enlace no disponible») a 360 y 414 px, en tema claro y oscuro. Sin desplazamiento horizontal, con objetivos de 44 px y contraste AA medidos en 32 capturas; la página pública no muestra jugadores, resultados, equipación ni partidos archivados, y sin cookies responde 200 sin crear ninguna. Encontró tres defectos, corregidos en `138afa3` con prueba en rojo y luego en verde: (1) «Enlace copiado.» seguía visible tras regenerar y se refería al enlace ya muerto (`SharedLink` va ahora con el token como clave); (2) tras desactivar, el panel decía «Este equipo aún no tiene enlace» y ahora dice «Este equipo no tiene enlace activo.»; (3) la explicación de «Crear enlace» enumera todos los campos que se muestran (fecha, hora, rival, local o visitante, jornada y competición). Detalle visual en `docs/DESIGN-ROADMAP.md`.
- La migración `20261221120000_family_links.sql` se aplicó en la base remota el 2026-12-22, al fusionar el PR de la Fase 5 (`migrations.yml`; aditiva, se revierte con una migración compensatoria que elimina el RPC y la tabla, D-25). Queda la comprobación de «Revisar» en un móvil real.
- Documentos actualizados: `docs/ROADMAP.md` (esta nota y el registro de desviaciones), `docs/DECISIONS.md` (D-51 nueva, ampliación de D-07 e índice), `docs/ARCHITECTURE.md` y `docs/DESIGN-ROADMAP.md`.
- Verificación final (2026-12-21, `sdd-verify`: PASS con avisos, sin críticos; 23 de 23 requisitos y 30 de 30 escenarios conformes): `pnpm test` 4607 pruebas en verde (342 archivos), `pnpm lint` y `pnpm typecheck` sin errores, `pnpm test:db` 518 aserciones pgTAP en verde y `pnpm test:integration` 80 en verde.
- Avisos: las pruebas de la unidad 9 (integración y e2e) se escribieron después del código y se comprobaron con mutaciones que las hicieron fallar; se enmendaron S-FC-9 y S-FC-10 (RPC con `jsonb` nulo y conjunto de claves fijado, en lugar de cero filas); la e2e `family-link` no se volvió a ejecutar en la verificación (última ejecución: 5 de 5); los cuerpos del 404 solo difieren en el token que Next devuelve en la carga RSC.
- Cambio SDD `family-link` archivado el 2026-12-21.

---

## [x] 5.2 · Estadísticas del equipo

**Objetivo.** Minutos y goles acumulados por jugador en la temporada.

**Cambio SDD.** `team-stats`

**Entregables.**
- Estadísticas de temporada para el entrenador y, según D-16, para las familias.
- Cierra D-16.

**Depende de.** 5.1.

**Revisar.**
- Abrir las estadísticas y comprobar a mano los minutos de un jugador en dos partidos.
- Abrir el enlace de familias y comprobar que muestra solo lo acordado en D-16.

**Prompt de arranque.**

```text
/gentle-sdd-new team-stats
Paso 5.2 de docs/ROADMAP.md. Lee antes los documentos de «Antes de empezar» de CLAUDE.md.
Antes de nada, pídeme que cierre D-16 (qué estadísticas ven las familias) y regístralo en
docs/DECISIONS.md con mi respuesta; no sigas sin ella.
Objetivo: minutos y goles acumulados por jugador en la temporada, para el entrenador y, según
D-16, en el enlace de familias (D-07).
Entregables: estadísticas derivadas de los eventos de los partidos, nunca guardadas a mano.
Pregunta antes de decidir cualquier cosa abierta.
Al terminar, actualiza los documentos según el registro obligatorio de CLAUDE.md.
```

**Notas:**
- 2026-12-22 · Implementado en la rama `feature-5-families-stats` (cambio SDD `team-stats`, ocho unidades de trabajo con un commit por unidad, más tres correcciones de la revisión visual, sin subir); D-16 cerrada al empezar el paso, decisión nueva D-52 (amplía D-16 y enmienda D-51) y D-22 cerrada como «no se adoptan». El paso no se marca `[x]` hasta archivar el cambio.
- Qué hace: el entrenador abre «Estadísticas» en la página del equipo (`/equipos/[teamId]/estadisticas`) y ve una tabla con toda la plantilla activa, más los archivados e invitados que participaron: partidos jugados, minutos totales, media por partido jugado, goles y dorsales, sumados de los partidos terminados y no archivados. La tabla se ordena tocando las cabeceras y recuerda el último orden en el dispositivo (cookie `stats-sort`). El enlace de familias muestra además el resultado de cada partido terminado (marcador de dos filas, local arriba, o «Resultado pendiente») y «Goles de la temporada» con nombre, dorsales y goles de cada jugador e invitado; nunca minutos. Todo se deriva de los eventos en cada petición (D-11); un partido cuyo registro no se puede leer se salta con un aviso al entrenador.
- Commits: `44d7d2c` (el RPC `family_calendar` añade el formato, los eventos de reloj y gol, la plantilla y los archivados que marcaron; migración `20261222090000_family_season.sql` y pgTAP `21_family_season`), `4c4dd25` (dominio: `scoreEvents` y `aggregateSeason`), `fc23cf8` (caso de uso `getTeamSeasonStats` y orden de la tabla), `5d38ff1` (el calendario de familias pliega los eventos: resultado y goles de la temporada), `85a3b49` (composición `teamSeasonStatsFor`), `a5fe1e0` (página de estadísticas con orden persistente y botón del equipo), `bfe8dd7` (resultados y goles en la página de familias), `640ecc7` (6 pruebas de integración y e2e `team-stats` y `family-link`), `b89b29e` y `6c7f5a0` (correcciones de la primera revisión visual) `832e6ff` (degradado del borde derecho tras la segunda) y `ce65118` (el degradado ya no tapa la columna ordenada).
- Decisiones del usuario (2026-12-22): D-16 antes de empezar (resultados y goles para las familias, nunca minutos; el informe solo lo generan el administrador y los entrenadores); diecisiete antes de la propuesta (partidos terminados y no archivados, temporada sin filtros, nombre completo y dorsales, toda la plantilla en la lista de goles, RPC solo con eventos de reloj y gol, invitados con nombre y agrupados por nombre, archivados si participaron, columnas del entrenador, tabla ordenable con orden recordado, D-22 cerrada), dos después de la propuesta (el filtro de terminados en TypeScript, «Resultado pendiente») y siete después del diseño (qué es un partido jugado, minutos truncados y «—», local primero, un partido terminado pasa a «Jugados» al terminar, orden de los bloques y de los toques, uuid en el documento anónimo, valores por defecto de la especificación). Todo en D-52.
- Pruebas (2026-12-22, árbol `ce65118`): `pnpm test` 4747 (las pruebas de arquitectura con ESLint pueden pasar del límite de 30 s en el primer caso por el arranque en frío de ESLint; con más margen pasan las 249); `pnpm lint` (sin errores; quedan los 2 avisos previos de `rfaf-refresh.test.ts`) y `pnpm typecheck` limpios; `pnpm test:db` 21 archivos y 550 aserciones en verde (sin cambios de SQL desde la unidad 1); `pnpm test:integration` 86 en verde; e2e `team-stats` y `family-link` en verde y la suite e2e completa, 190 en verde.
- Tamaño del paso: 4.070 líneas añadidas y 81 borradas en 44 archivos fuera de la documentación (unas 2.880 son pruebas y pgTAP); ver el registro de desviaciones.
- Revisión visual con el MCP de Playwright (regla 14), hecha dos veces el 2026-12-22: la tabla del entrenador (con datos, vacía, con partidos que no se han podido contar y con orden activo) y la página de familias (resultados, «Resultado pendiente» y goles de la temporada) en móvil. Todos los hallazgos de la primera se corrigieron en `b89b29e` y `6c7f5a0`, con prueba en rojo y luego en verde; la segunda pasada lo confirmó y encontró que a 414 px nada indicaba que la tabla se desplaza en horizontal, corregido en `832e6ff` con un degradado en el borde derecho. Dos pasadas más revisaron el degradado: tapaba la columna recién ordenada, corregido en `ce65118`, y la última lo confirmó. Queda aceptada una franja de 1 px de subpíxel junto a la columna fija. Detalle visual en `docs/DESIGN-ROADMAP.md`.
- La migración `20261222090000_family_season.sql` se aplicó en la base remota el 2026-12-22, al fusionar el PR de la Fase 5 (`migrations.yml`; de expansión, se revierte con una compensatoria que restaura el cuerpo del 5.1, D-25). Quedan las comprobaciones de «Revisar» a mano (minutos de un jugador en dos partidos y el enlace en un móvil real).
- Verificación final (2026-12-22, `sdd-verify`: PASS con avisos, sin críticos; todos los requisitos y escenarios TS-1 a TS-14 y FG-1 a FG-12 cubiertos por pruebas en verde): `pnpm test` 4747 pruebas (las de arquitectura con ESLint pueden pasar del límite de 30 s en el primer caso por el arranque en frío; con más margen pasan), `pnpm lint` y `pnpm typecheck` sin errores, `pnpm test:db` 550 aserciones pgTAP en verde, `pnpm test:integration` 86 en verde y `pnpm test:e2e` 190 en verde.
- Avisos: la especificación hablaba de un RPC nuevo y se amplió `family_calendar` (ya recogido en D-52); faltaban por marcar las tareas de revisión visual y documentación. Al archivar, la especificación principal se ajustó a lo construido: «Números» como última columna, estado vacío solo con el mensaje, orden solo en el bloque de la plantilla, `?orden=` no válido sin leer la cookie y marcador con los nombres de los equipos.
- Cambio SDD `team-stats` archivado el 2026-12-22.
- Documentos actualizados: `docs/ROADMAP.md` (esta nota y el registro de desviaciones), `docs/DECISIONS.md` (D-16 cerrada, D-52 nueva, D-22 cerrada, enmienda de D-51, ampliación de D-07 e índice), `docs/ARCHITECTURE.md` y `docs/DESIGN-ROADMAP.md`.

---

## Candidatas

Lista sin orden. Se priorizan más adelante. Al convertir una en paso, recibe la plantilla
completa, incluidos Revisar y Prompt de arranque.

- [ ] **Foto de la ficha federativa.** Requiere cerrar antes D-17.
- [ ] **Clasificación del grupo** desde la RFAF (`NFG_VisClasificacion`).
- [ ] **Exportar a CSV** los minutos de la temporada.

---

# Registro de desviaciones

| Fecha | Paso | Qué cambió | Por qué |
|---|---|---|---|
| 2026-12-03 | Fases 0–4 | Nuevo orden: despliegue (0.5) y spike del importador de la RFAF (0.6) pasan a la Fase 0; copias de seguridad pasan a 1.11; el importador pasa a ser la Fase 2 y el modo sin conexión la Fase 3; familias y estadísticas, Fase 4. Se elimina la fase de Producción y su E2E de humo se integra en 0.5 como prueba de humo de la URL desplegada. | El usuario pidió desplegar pronto para probar cada fase en una URL real, y adelantar el importador de la RFAF porque sin datos la app no sirve y el importador es la parte con más riesgo. |
| 2026-12-03 | 0.2 | El PR supera el umbral de 400 líneas (unas 660 añadidas, sin contar `pnpm-lock.yaml`) y se entrega como un único PR de 6 commits. | Excepción de tamaño autorizada de antemano por D-01; un PR por fase. |
| 2026-12-03 | 0.2 | `typecheck` es `next typegen && tsc --noEmit` en lugar de `tsc --noEmit`. | Los tipos de rutas y `next-env.d.ts` se generan y no se versionan; sin `typegen` falla en un clon limpio. |
| 2026-12-03 | 0.2 | Tras el diseño se añadieron la prohibición de importaciones con `../` en `src/`, la prohibición del reloj en `src/domain/` y la regla de que `src/app/` no importa `@/infrastructure`. | Confirmado por el usuario el 2026-12-03 (regla 5 de `CLAUDE.md`). La raíz de composición queda abierta (D-23). |
| 2026-12-03 | 0.2 | Tailwind se compila con `@tailwindcss/turbopack`, no con `@tailwindcss/postcss` como decía la especificación; y pnpm añadió Next 16.5.0 a `minimumReleaseAgeExclude`. | Es lo que genera `create-next-app@16.5.0`; se mantiene el esqueleto oficial. Next 16.5.0 es una versión demasiado reciente para la política por defecto. |
| 2026-12-03 | 0.3 | El PR supera el umbral de 400 líneas y el presupuesto de 800 (unas 1000 añadidas, sin contar `pnpm-lock.yaml`) y se entrega como un único PR de 9 commits. | Excepción de tamaño (`size:exception`) autorizada de antemano por D-01; un PR por fase. La mayor parte son pruebas estáticas y ayudantes. |
| 2026-12-03 | 0.3 | La sección del servidor de correo de pruebas del `config.toml` se llama `[local_smtp]`, no `[inbucket]` como decía la especificación; se desactivaron también `storage.s3_protocol` y `storage.vector`. | Es lo que genera `supabase@3.5.0`; el resto de los puertos y valores no cambia. |
| 2026-12-03 | 0.4 | El alcance cambió tras la verificación: el único trabajo `verify` pasa a dos trabajos, `checks` y `e2e`, con disparo también en `workflow_dispatch`, y e2e deja de aplazarse al paso 0.5. | El usuario quiere un único estándar de CI para todos sus proyectos y decidió adoptarlo. Se ajustó `playwright.config.ts` (`retries`, `trace`) para que el artefacto lleve trazas. |
| 2026-12-09 | 0.5 | El PR supera el umbral de 400 líneas (662 añadidas y 17 borradas, casi todo pruebas estáticas y documentación) y se entrega como un único PR de 12 commits. | Excepción de tamaño (`size:exception`) autorizada de antemano por D-01; un PR por fase. |
| 2026-12-09 | 0.5 | El diseño decía `supabase db push` y `supabase link --project-ref`; el CLI 3.5.0 apunta `db push` a la base local por defecto y exige `--yes` para cambios alojados. El flujo usa `pnpm exec supabase link --project-ref "$SUPABASE_PROJECT_ID" --yes` y `pnpm exec supabase db push --remote --password "$SUPABASE_DB_PASSWORD" --yes`. | Comprobado con `--help` local. Sin `--remote` el flujo habría migrado una base local inexistente y pasado en verde sin tocar producción. La contraseña va por `--password` (documentado) y no por una variable que el CLI no documenta. |
| 2026-12-09 | 0.5 | Se sube `testTimeout` global de Vitest a 30 s en `vitest.config.mts`. | Con las pruebas nuevas, el primer test de `tests/architecture/layer-boundaries.test.ts` (arranque en frío de ESLint) superaba de forma repetida los 5 s por carga paralela; ya se había visto una vez en el paso 0.4. |
| 2026-12-09 | 0.5 | Los datos de Vercel (`client_payload.environment == 'production'` y alcance de la protección Standard) no se comprobaron en documentación oficial porque Context7 no estaba disponible. | El diseño no depende de la cobertura (destino fijo en `PRODUCTION_URL`). El valor `production` quedó confirmado en la primera ejecución real disparada por Vercel. |
| 2026-12-09 | 0.5 | La fase 0 ya lleva dos PR fusionados (#1 con los pasos 0.1–0.4 y #2 con el 0.5) y el cierre documental del 0.5 viaja en el PR del 0.6. | El PR #1 se fusionó antes de subir los últimos commits del 0.5. Se mantiene la rama de fase y el `-closeout` queda libre. |
| 2026-12-09 | 0.5 | El primer `db push` de `Migrations` falló con «IPv6 is not supported on your current network»; pasó al relanzarlo con un token nuevo que añade lectura de Connection pooling. | En el plan Free la conexión directa es solo IPv6 y los runners de GitHub solo tienen IPv4; la CLI necesita `database_pooling_config_read` para usar el pooler compartido (IPv4). Sin cambios en el flujo. |
| 2026-12-09 | 0.5 | La primera ejecución manual de `Smoke` falló a propósito por `BASE_URL` vacío; `Vercel` no disparó `repository_dispatch` hasta aceptar una solicitud de permisos pendiente de su app en GitHub. | `PRODUCTION_URL` debe ser variable de repositorio (el job de humo no usa Environment). La protección contra el falso verde funcionó como estaba diseñada. |
| 2026-12-09 | 0.6 | El PR supera el umbral de 400 líneas y el presupuesto de 800 (unas 2900 líneas añadidas, unas 1700 de pruebas, sin contar los fixtures ni `pnpm-lock.yaml`) y se entrega como un único PR. Los dos fixtures (unos 143 KB, páginas completas anonimizadas) se tratan como generados y quedan fuera del recuento. | Excepción de tamaño (`size:exception`) autorizada por el usuario antes de aplicar; un PR por fase. Los fixtures se generan con `pnpm rfaf:spike --anonymize` y se guardan sin recortar para que los parsers se prueben contra la página real. |
| 2026-12-09 | 0.6 | Se quita la navegación delegación → competición → grupo → equipo: el puerto `TeamImporter` pierde `listChildren` y `ImportedOption`, no se escriben parsers de listas y `importTeam` recibe las dos URLs. El paso 2.1 pasa de «Selección del equipo» (`rfaf-team-picker`) a «Alta del equipo desde las URLs de la RFAF» (`rfaf-team-links`) y la Fase 2 habla del administrador. | D-28: el usuario decidió que el administrador pega las URLs del calendario y del equipo. La captura real se hizo con esas URLs y las páginas de listas no se capturaron. |
| 2026-12-09 | 0.6 | La captura real usa dos URLs que el usuario copió a mano (captura sembrada) y no un recorrido de descubrimiento; el modo `--live --save-fixtures` pide solo esas dos páginas. Se midieron 4 peticiones (2 páginas y 2 redirecciones dentro del mismo host). | Decidido por el usuario (opción A) antes de la primera petición; encaja con D-28 y con el límite de 15 peticiones. |
| 2026-12-09 | 0.6 | El dorsal no está en la página del equipo (`shirtNumber` siempre `null`), el calendario no trae hora (`time` siempre `null`) y las jornadas de descanso se omiten. Los campos del DTO no cambian. | Es lo que muestran las páginas reales. Queda para el paso 2.2 decidir de dónde sale el dorsal (D-08). |
| 2026-12-09 | 0.6 | El anonimizador sustituye también correo, teléfonos y domicilio de correspondencia de la página del equipo, además de los nombres de jugadores, técnicos y delegados. | La página real los trae y son datos de personas (regla 11). Se conservan los nombres de clubes y equipos (decisión del usuario). |
| 2026-12-09 | 0.6 | El detector de captcha por defecto deja de buscar la palabra «captcha» suelta y busca solo marcadores de widget o de desafío. | Afinado contra las páginas reales: evita falsos positivos con texto que mencione la palabra y mantiene la detección de los widgets habituales. |
| 2026-12-09 | 0.6 | `pnpm-workspace.yaml` añade `allowBuilds` con `esbuild: false`, y `vitest.config.mts` añade `scripts/**/*.test.ts` a `include`; `node-html-parser` entra como dependencia y `tsx` como dependencia de desarrollo. | `tsx` arrastra `esbuild` y `pnpm install` fallaba con `ERR_PNPM_IGNORED_BUILDS` (el binario llega como dependencia opcional, sin necesitar el script de instalación). Las pruebas del script viven en `scripts/`. |
| 2026-12-09 | 1.1 | El PR supera el umbral de 400 líneas y el presupuesto de 800 (unas 880 añadidas en total, de ellas unas 840 de código y tests) y se entrega como un único PR por fases de commits. Además se añadió el preset F8 y el nombre del equipo se limita a 60 caracteres. | Excepción de tamaño autorizada de antemano por el usuario (`size:exception`): el dominio con sus tests es una unidad cohesiva. F8 y el límite del nombre se acordaron durante el diseño.
| 2026-12-10 | 1.2 | El PR supera el umbral de 400 líneas y el presupuesto de 800 (unas 1190 añadidas y 80 borradas en código y tests, unas 390 de código y 800 de tests) y se entrega como un único PR de 7 commits, uno por unidad de trabajo. La estimación del diseño era de unas 900. | Excepción de tamaño (`size:exception`) autorizada de antemano por D-01; un PR por fase. El dominio con sus tests es una unidad cohesiva y la mayor parte son tablas de casos. |
| 2026-12-10 | 1.2 | Tras el diseño, los nombres de equipación pasan a ser únicos en el equipo (sin distinguir mayúsculas ni espacios de los extremos) y el código de repetido es `duplicate` para ids y nombres, no `duplicate-id` como decía la especificación. | Decisión del usuario sobre los nombres y reconciliación del orquestador entre especificación y diseño; ver D-32. |
| 2026-12-10 | 1.3 | El PR supera el umbral de 400 líneas y el presupuesto de 800 (unas 2380 líneas añadidas entre código, tests y configuración, con unas 820 de código y unas 1560 de tests, más unas 120 de documentación) y se entrega como un único PR de 12 commits, uno por unidad de trabajo o parte de ella. La estimación del diseño era de 2300 a 2900. | Excepción de tamaño (`size:exception`) autorizada de antemano por D-01; un PR por fase. El motor con sus tests es una unidad cohesiva y la mayor parte son tablas de casos calculadas a mano. |
| 2026-12-10 | 1.3 | El adaptador en memoria del almacén de eventos vive en `src/infrastructure/memory/` y no en `src/application/`, como decía la lista de archivos de la propuesta; el puerto y la suite de contrato siguen en `src/application/match/`. Además, `eslint.config.mjs` permite que los `*.test.ts` de `src/application/**` importen `@/infrastructure/memory` (nada más de infraestructura). | Las capas mandan: los adaptadores son infraestructura y la aplicación no puede importarla. El caso de uso `recordMatchEvent` se prueba con el adaptador en memoria, así que sus tests necesitan esa excepción acotada. Decisión del usuario tras el diseño; ver D-33. |
| 2026-12-10 | 1.3 | `recordMatchEvent` se implementa en este paso, no en el 1.7, y `MatchEventStore.append` devuelve `Result` (error de valor `duplicate` para el mismo id con otro contenido) en lugar de una excepción. | Decisión del usuario tras el diseño; el almacén no lanza excepciones por entrada inválida, igual que el dominio (D-04). |
| 2026-12-10 | 1.3 | Interpretaciones fijadas al aplicar: `reentry` avisa solo si el formato tiene `reentry === false`; un jugador quitado del banquillo que ya jugó conserva sus minutos; `period-over-duration` usa el id del `period-started` del periodo; al añadir, una alineación se rechaza si ya hay un `period-started` en su mismo instante o antes. | El texto de la especificación no lo fijaba. Cubierto por tests unitarios; ver D-33. |
| 2026-12-10 | 1.4 | `sameEventContent` ordena ahora las claves de los objetos anidados en cualquier profundidad (los arreglos conservan el orden). Es un cambio en `events.ts`, de un paso anterior (1.3), y va en su propio commit (`fix(match)`). | Con el `minute` anidado de un gol, un reintento con otro orden de claves se habría tomado por otro contenido y habría dado un `duplicate` falso (D-12). Aprobado por el usuario durante el diseño; ver D-34. |
| 2026-12-10 | 1.4 | El gol en propia puerta del rival (`opponentOwnGoal: true`, sin goleador) cuenta en nuestro marcador. D-13 solo hablaba de goleador y minuto en el gol propio y de solo minuto en el rival. | Decisión del usuario durante el diseño: es una situación real en fútbol base y no tiene goleador del equipo. Amplía D-13 sin añadir goleadores del rival; ver D-34. |
| 2026-12-10 | 1.4 | El PR supera el umbral de 400 líneas y el presupuesto de 800 (unas 905 añadidas y 14 borradas entre código, tests y documentación: unas 229 de código, 638 de tests y 38 de documentación) y se entrega como un único PR de 7 commits, uno por unidad de trabajo o parte de ella. La estimación del diseño era de 1000 a 1300. | Excepción de tamaño (`size:exception`) autorizada de antemano por D-01; un PR por fase. El modelo de goles con sus tests es una unidad cohesiva y la mayor parte son tablas de casos. |
| 2026-12-10 | 1.5 | Las funciones auxiliares de RLS viven en un esquema nuevo `app_rls` y no en `app_private`, como decía la propuesta. | Mantiene D-25 intacto: `app_private` sigue sin ningún permiso para los roles de la API (lo comprueba una prueba estática sobre todas las migraciones). Ver D-35. |
| 2026-12-10 | 1.5 | El PR supera el umbral de 400 líneas y el presupuesto de 800: las rebanadas suman 921, unas 2364 y unas 4154 líneas añadidas en cada rebanada, casi todo pruebas y especificaciones, y se entrega como un único PR por rebanadas. El usuario autorizó restablecer el presupuesto de intentos. | Excepción de tamaño (`size:exception`) autorizada de antemano por D-01; el modelo de acceso, sus pruebas pgTAP y los e2e forman una unidad cohesiva. |
| 2026-12-10 | 1.5 | Migración adicional `20261210180000_admin_directory.sql` (`app_rls.club_admin_ids()` y su envoltorio `public.club_admin_ids()`). | Sin ella el servidor no podía saber si una cuenta es administrador y no podía impedir desactivarla. Ver D-35. |
| 2026-12-10 | 1.5 | Corrección de un bucle de redirecciones: con una sesión revocada pero con el token de acceso aún válido, el Proxy (`getClaims()`) y la página (`getUser()`) se enviaban uno a otro. Ahora las páginas redirigen a `/entrar?sesion=caducada` y el Proxy deja pasar esa marca exacta. | Fallo encontrado por el e2e; se corrigió en una rebanada posterior a la que introdujo el Proxy. |
| 2026-12-10 | 1.5 | El `matcher` del Proxy es estrecho (`/entrar`, `/equipos/:path*`, `/admin/:path*`) en lugar de «todo menos estáticos». | `/` y `/muestrario` quedan fuera y la prueba de humo desplegada no depende de Supabase. |
| 2026-12-10 | 1.5 | El administrador no puede cambiar la contraseña de otra cuenta de administrador, y la lista de entrenadores incluye también las cuentas de administrador (marcadas). | Regla confirmada por el usuario tras implementar: evita que un administrador tome la cuenta de otro. Ver D-35. |
| 2026-12-10 | 1.5 | Fallos del ciclo Strict TDD en la rebanada 2: no se ejecutó la fase RED de las opciones de cookies (`cookie-options`), y el e2e se escribió después de las pantallas (las páginas ya tenían pruebas unitarias). | Reconocido como incumplimiento del método; el comportamiento quedó cubierto por pruebas unitarias y e2e antes de cerrar la rebanada. |
| 2026-12-10 | 1.6 | El PR supera el umbral de 400 líneas y el presupuesto de 800: unas 6200 líneas añadidas y 170 borradas en 118 archivos (unidad 1: 3006 añadidas; unidad 2: 1483; unidad 3 con correcciones visuales y documentos: el resto), casi todo pruebas, pgTAP y especificaciones, y se entrega como un único PR de commits por unidad de trabajo. El tope de líneas cambiadas del intento nativo (2000) se superó en la unidad 1 y el usuario autorizó restablecerlo y fijarlo en 5000 el 2026-12-10. | Excepción de tamaño (`size:exception`) autorizada de antemano por D-01; un PR por fase. El modelo de datos, la aplicación, las pantallas y sus pruebas forman una unidad cohesiva. |
| 2026-12-10 | 1.6 | El alcance crece respecto al enunciado del paso: posición opcional (enmienda de D-08), orden de la plantilla recordado por dispositivo, archivo y recuperación de jugadores y equipaciones (D-36), renombrado de equipaciones y pantalla `/formato` solo para administradores. | Decisiones del usuario durante el diseño (2026-12-10). La lista de entregables y el prompt de arranque del paso se actualizan en el mismo commit (regla 13). |
| 2026-12-10 | 1.6 | `removeKit`, `removeKitAndPrune` y `pruneKitNumbers` desaparecen del dominio (D-32 enmendada): se archiva y no se borran dorsales. La propuesta hablaba de una migración «hacia atrás»; las migraciones son solo hacia delante (D-25) y el retroceso es revertir el PR más una migración compensatoria. | Un archivo reversible conserva el historial que usarán los partidos y los informes. |
| 2026-12-10 | 1.6 | El e2e de la plantilla (`team-management.spec.ts`) se escribió después de las pantallas y no tuvo fase RED; el resto del ciclo (acciones, componentes y páginas) sí empezó en rojo. | Reconocido como incumplimiento parcial de Strict TDD en el e2e; el comportamiento ya estaba cubierto por pruebas unitarias y de componente en rojo antes de implementarlo. |
| 2026-12-10 | 1.6 | La comprobación visual con el MCP de Playwright (tarea 3.8) no la hizo el agente de implementación (sin acceso al MCP) sino el orquestador. | El MCP no estaba disponible en la sesión de implementación; el e2e cubre el desbordamiento y el tamaño de objetivos. |
| 2026-12-11 | 1.7 | El PR supera el umbral de 400 líneas y el presupuesto de 800: unas 4200 líneas cambiadas en 66 archivos (dominio, aplicación, adaptadores, migración, pantallas y sus pruebas, casi todo pruebas y pgTAP), entregado como un único PR de commits por unidad de trabajo. | Excepción de tamaño (`size:exception`) autorizada de antemano por el usuario; un PR por fase. |
| 2026-12-11 | 1.7 | La validación del goleador (pendiente de D-34; la nota del paso 1.4 decía «lo hará la aplicación en el paso 1.7») pasa al paso 1.8. | Necesita la alineación y los invitados del partido, que llegan en el 1.8. Decisión del usuario antes de la propuesta; la nota del 1.4 y el prompt del 1.8 se actualizan en el mismo commit (regla 13). |
| 2026-12-11 | 1.7 | `MatchStore.find` devuelve `{ match, archived }` y no `Match \| null` como decía el diseño. | El `Match` del dominio no tiene marca de archivado (D-37, como D-36); editar, archivar y recuperar necesitan conocer el estado de archivo. |
| 2026-12-11 | 1.7 | Editar un partido archivado responde como no encontrado (`not-found`), sin un código cerrado propio. | La página de un partido archivado es de solo lectura, así que la edición solo llega con una petición manipulada; no compensa un mensaje nuevo. |
| 2026-12-11 | 1.8 | El PR supera el umbral de 400 líneas y el presupuesto de 800: unas 6400 líneas añadidas en 112 archivos (migración, adaptadores, aplicación, pantallas y sus pruebas, pgTAP, e2e y capturas), entregado como un único PR de commits por unidad de trabajo. | Excepción de tamaño (`size:exception`) autorizada de antemano por el usuario; un PR por fase. |
| 2026-12-11 | 1.8 | El MCP de Playwright no conectó (tiempo de espera agotado) en las sesiones del cambio. La comprobación visual se hizo con capturas del e2e guardadas en `docs/design/evidence/` y revisadas a mano; antes del cierre, la comprobación interactiva se hizo con Playwright directo porque el MCP siguió sin conectar (encontró un error de hidratación, corregido en `b4a807c`). | Herramienta externa fuera del control del cambio; las capturas cubren 360, 390 y 1440 px en claro y oscuro. |
| 2026-12-11 | 1.8 | El análisis de un evento reutiliza `TeamFailure.invalid` con `FieldError`, en lugar del código nuevo `invalid-event` del diseño. | Ya existía un error cerrado con sus mensajes; añadir otro duplicaba el mapa de mensajes. |
| 2026-12-11 | 1.8 | `recordLiveEvent` comprueba el reintento idempotente antes de la lista de eventos admitidos. | Reenviar una alineación o una anulación ya guardadas habría fallado con `match-started` o `undo-not-allowed`, y el reintento debe ser siempre seguro (D-12). |
| 2026-12-11 | 1.8 | El e2e prueba el reloj tras recargar con un partido sembrado a los 12:30 y no con `page.clock`. | Prueba mejor que el reloj sale de los instantes guardados, sin depender de un reloj falso del navegador. |
| 2026-12-11 | 1.9 | El PR supera el umbral de 400 líneas y el presupuesto de 800: unas 3800 líneas cambiadas (3773 añadidas y 124 eliminadas en 67 archivos: dominio, aplicación, componentes, pruebas, e2e y capturas), entregado como un único PR de commits por unidad de trabajo. | Excepción de tamaño (`size:exception`) autorizada de antemano por el usuario; un PR por fase. |
| 2026-12-11 | 1.9 | En el lote 3 (goles con minuto manual) el código se escribió antes que sus pruebas y el rojo se comprobó después, guardando el código en el cajón y viendo fallar las pruebas. | Fallo de orden del Strict TDD, detectado y anotado en el cambio; el rojo se verificó antes de dar por buena cada prueba. |
| 2026-12-11 | 1.9 | En el lote 5 (componentes) no se leyeron las skills de diseño antes de escribirlos (regla 14), y se corrigió en el lote 6 al cablear la consola. | Omisión del agente; las pantallas se revisaron contra esas skills antes del cierre. |
| 2026-12-11 | 1.9 | `tests/e2e/live-match.spec.ts` cambió: el botón «Cambio» se busca con `exact: true`. | El botón nuevo «Añadir cambio olvidado» coincidía con la búsqueda por subcadena. |
| 2026-12-11 | 1.9 | En el e2e hay que esperar a que los eventos estén guardados (sondeando la base de datos) antes de recargar. | La consola es optimista: muestra el evento antes de que el servidor lo guarde y una recarga inmediata lo perdería. |
| 2026-12-11 | 1.9 | El MCP de Playwright no conectó; la comprobación visual se hizo con Playwright directo, y encontró y corrigió el recorte de «Anular» y «Recuperar» a 360 px. | Herramienta externa fuera del control del cambio (como en el paso 1.8). Ver `docs/DESIGN-ROADMAP.md`. |
| 2026-12-11 | 1.9 | `manual-minute-period` (D-34) pasa a significar «periodo inerte» y los goles con minuto manual se colocan en el tiempo jugado; `goals` sale en orden de partido. | Decisión 12 del usuario (enmienda de D-34 recogida en D-39); cambiaron las pruebas de D-34 afectadas. |
| 2026-12-14 | 1.10 | El informe no lleva goleadores: el entregable pasa de «resultado, goleadores y minutos por jugador» a «resultado y minutos por jugador y periodo». Se actualizaron los entregables, «Revisar» y el prompt de arranque en la misma edición (regla 13). | Decisión del usuario (2026-12-14): el PDF trata solo de minutos. Enmienda de D-14. |
| 2026-12-14 | 1.10 | El PR supera el umbral de 400 líneas y el presupuesto de 800: unas 2000 líneas cambiadas sin contar el `pnpm-lock.yaml` ni las capturas, entregado como un único PR. | Excepción de tamaño (`size:exception`) autorizada de antemano por el usuario. |
| 2026-12-14 | 1.10 | `pnpm-workspace.yaml` añade `core-js: false` a `allowBuilds`. | `jspdf` arrastra `core-js` y pnpm 11 bloquea los comandos hasta decidir su script de instalación (solo un aviso). |
| 2026-12-14 | 1.10 | La comprobación visual con el MCP de Playwright no se hizo durante la implementación (no disponible para la ejecución del agente), sino después, desde el orquestador: capturas del e2e a 360 y 390 px y el PDF dibujado con pdf.js. Ver `docs/DESIGN-ROADMAP.md`. | Herramienta externa fuera del control del cambio (como en los pasos 1.8 y 1.9). |
| 2026-12-14 | 1.10 | Varias tareas del ciclo Strict TDD no tuvieron una ejecución en rojo separada: la extracción de `apportionSeconds` (refactor de código ya en verde), el cableado de `matchReportFor` y las pruebas del hook `useReportFile`, que se escribieron junto a su código. | Fallo de orden anotado en el cambio; las pruebas se ejecutaron en verde y se comprobó que cubren el comportamiento. |
| 2026-12-14 | 1.11 | El PR supera el umbral de 400 líneas y el presupuesto de 800 (previstas unas 1400–1800 entre pruebas, scripts, documentación, flujo y migración): un único PR. | Excepción de tamaño (`size:exception`) autorizada de antemano por el usuario (D-01). |
| 2026-12-14 | 1.11 | El ensayo inicial (spike, BK-12) se hace **tras fusionar el PR de la Fase 1 en `main`**, no antes desde `feature-1-core` como se planeó: el usuario lanza `workflow_dispatch` en `main` con la escritura de actividad incluida y comprueba el resumen, `COPY auth.users` en el volcado y el objeto en B2. Si falla, se corrige en el PR `-closeout` con prueba en rojo primero y se anota aquí. Queda pendiente (tareas manuales 3.5 y 5.5, ahora unidas). | GitHub solo permite `workflow_dispatch` si el flujo existe en la rama por defecto, y `backup.yml` aún no está en `main`. 1.11 es el último paso de la Fase 1, así que la fusión llega enseguida. `skip_keepalive` se mantiene para diagnóstico, pero ya no hace falta para el ensayo. |
| 2026-12-14 | 1.11 | Se añade la entrada `skip_keepalive` (booleana, `false` por defecto) a `backup.yml`: solo para el ensayo inicial; omite la escritura de actividad y las comprobaciones de la tabla de actividad. Se pasa por el `env` del paso (`SKIP_KEEPALIVE`), nunca dentro de un `run`; la ejecución programada siempre escribe. | Decisión posterior al diseño, confirmada por el usuario (2026-12-14). |
| 2026-12-14 | 1.11 | Se sustituye la exigencia de Supabase Pro de D-27 por la copia cifrada de D-41 más una restauración probada. | Decisión del usuario (opción C); ver D-41 y la enmienda a D-27. |
| 2026-12-14 | 1.11 | El punto de entrada es `scripts/backup/main.ts` (entrada fina) y `run-backup.ts` solo exporta funciones; el diseño decía que el flujo ejecutaba `run-backup.ts`. Los nombres de objeto siguen el diseño (`daily/backup-AAAA-MM-DDTHHMMSSZ.tar.gz.age`). | Importar `run-backup.ts` desde las pruebas no debe lanzar la copia; mismo patrón que `rfaf-spike.ts`. |
| 2026-12-14 | 1.11 | `scripts/backup/recipients.txt` se creó cuando el usuario aportó las dos claves públicas (tarea manual 1.5); hasta entonces `tests/infra/backup-recipients.test.ts` estuvo en rojo a propósito. No se inventaron claves. | Las claves las generan las personas; el agente no puede ni debe generarlas. |
| 2026-12-14 | 1.11 | Las dos claves `age` son de un único custodio, el administrador, en lugar de dos personas: la principal (en su gestor de contraseñas) se reutiliza de otro proyecto y la de respaldo se guarda fuera de línea. | De momento hay un solo administrador. Dos claves evitan perder las copias si se pierde una. Riesgo aceptado: una filtración de la principal expone también el otro proyecto. Un segundo administrador sustituirá la clave de respaldo. |
| 2026-12-14 | 1.11 | Varias pruebas del ciclo Strict TDD no tuvieron un rojo separado: el contrato `backup-heartbeat-migration.test.ts` (la migración ya existía, tras el rojo del pgTAP 16) y los casos de `workflows-security.test.ts` (se editaron la lista y las pruebas a la vez). | Fallo de orden; el comportamiento queda cubierto por pruebas con mutaciones. |
| 2026-12-14 | 1.11 | El destino de las copias pasa de Cloudflare R2 a **Backblaze B2** (región UE Central, API compatible con S3). Cambian los cuatro secretos de almacenamiento (`B2_REGION`, `B2_BUCKET`, `B2_KEY_ID`, `B2_APPLICATION_KEY`), el punto de acceso (`https://s3.<región>.backblazeb2.com`, el código solo acepta `eu-central-NNN`), la guía `docs/BACKUPS.md`, D-41 y `docs/ARCHITECTURE.md`. | R2 exige tarjeta de crédito y cobra automáticamente por encima del nivel gratuito sin tope de gasto; el proyecto debe ser totalmente gratuito. B2 no pide tarjeta y da 10 GB gratis, así que no se puede generar ningún cargo. |
| 2026-12-14 | 1.11 | Corrección fuera del alcance de las copias: la CI fallaba en `pnpm build` al prerenderizar `/admin` («Missing server environment variable SUPABASE_URL»). Las cuatro composiciones de `src/composition/` leían las variables antes de `await cookies()`; ahora leen primero las cookies, que marcan la ruta como dinámica. Prueba nueva `src/composition/request-order.test.ts` (rojo antes del arreglo). | Fallo introducido con las pantallas de administración (`9bbd1aa`), visible al subir la rama: la CI compila sin variables de Supabase. |
| 2026-12-14 | 1.11 | El proyecto de Supabase de producción estaba en `eu-west-2` (Londres), no en `eu-central-1` como decían D-27 y el paso 0.5. Se recreó en Central EU (Fráncfort) con `migrations.yml`, nueva cuenta de administrador, secretos de producción actualizados (`SUPABASE_PROJECT_ID`, `SUPABASE_DB_PASSWORD`, `SUPABASE_BACKUP_DB_URL`), nuevo `SUPABASE_ACCESS_TOKEN` acotado al proyecto nuevo (el anterior se revocó) y `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` de Vercel actualizadas. El proyecto de Londres se **eliminó el 2026-12-14**. El plan Free permite 2 proyectos activos; los pausados no cuentan. | Descubierto en la primera ejecución de `Backup` (falló contra el pooler de Londres). La regla 11 de CLAUDE.md exige alojamiento en la UE para datos de menores (Londres está fuera de la UE) y aún no había datos reales, así que migrar costaba poco. D-27 y `docs/ARCHITECTURE.md` corregidos. |
| 2026-12-14 | 1.11 | `SUPABASE_SECRET_KEY` faltaba en Vercel desde el paso 1.5; se añade ahora, solo en Producción y como sensible. | Las pantallas de administración la necesitan en producción; no se había notado porque hasta ahora solo se probaban en local. |
| 2026-12-14 | 1.11 | Las tareas del ensayo inicial 3.5 y 5.5 se fundieron en la primera ejecución en `main` (copia n.º 2 correcta con escritura de actividad). | Consecuencia de la desviación anterior que movió el ensayo tras la fusión; no hizo falta `skip_keepalive`. |
| 2026-12-15 | 1.11 | El ensayo (b) se hizo en su variante local (copia y clave reales restauradas en el Supabase local) y no en un proyecto temporal alojado. Queda **sin probar la restauración completa** (`roles.sql`, `schema.sql` y `data.sql`) en un proyecto alojado vacío: hacerla antes de cargar datos reales de menores. Solo se probó la clave principal. | El plan Free solo admite dos proyectos activos y el usuario no pausa su otro proyecto, que está en uso. La copia solo contenía la cuenta del administrador, sin datos de menores. |
| 2026-12-15 | Fase 1 | La Fase 1 no se cierra tras el paso 1.11: antes se hace el paso D.3 (paleta deportiva) de `docs/DESIGN-ROADMAP.md`, dentro del PR `-closeout` de la fase. | Decisión del usuario: los colores actuales no pegan con la app ni parecen deportivos. |
| 2026-12-15 | D.3 | El paso D.3 (paleta deportiva) se completa dentro del PR `-closeout` de la Fase 1, con un cambio de tamaño superior al presupuesto de revisión (excepción autorizada de antemano). Ver las Notas de D.3 y el registro de `docs/DESIGN-ROADMAP.md`. | La paleta «Estadio» (D-42) sustituye los colores de D.1/D.2; la Fase 1 queda lista para cerrarse. |
| 2026-12-15 | 1.11 | El apaño de `docs/BACKUPS.md` §8a (exportar `SUPABASE_PROJECT_ID=gestiona-equipo`) se sustituye por la causa: una línea `SUPABASE_PROJECT_ID` con la referencia del proyecto alojado en `.env.local`. El CLI lee los `.env*` del proyecto y esa variable sobrescribe el `project_id` local de `supabase/config.toml`, así que `supabase status` (y `scripts/local-supabase-env.ts`, y con él la preparación del e2e) buscaba contenedores con otro nombre. Se borró la línea y se corrigió §8a. | No era un `supabase link` (no hay `supabase/.temp/project-ref`). La referencia alojada solo se usa con `--project-ref`, como hace `migrations.yml`. |
| 2026-12-15 | Fases 2–5 | Se inserta la Fase 2 «Táctica en el campo» (rama `feature-2-tactics`, pasos 2.1 Formaciones, 2.2 Formación en la alineación y 2.3 Táctica en directo) tras la Fase 1, con el paso D.4 (campo por formación) en `docs/DESIGN-ROADMAP.md`. Las fases siguientes se renumeran: el importador de la RFAF pasa a Fase 3 (pasos 3.1–3.3, rama `feature-3-rfaf-importer`), sin conexión y PWA a Fase 4 (4.1–4.3, `feature-4-offline-pwa`) y familias y estadísticas a Fase 5 (5.1–5.2, `feature-5-families-stats`). Las filas fechadas de este registro, las Notas y el contenido de los pasos cerrados y las decisiones tomadas conservan la numeración antigua. | Decisión del usuario (D-43): elegir la formación al poner la alineación, cambiarla durante el partido e intercambiar posiciones sin hacer un cambio son vitales para el entrenador. La planificación viaja en el PR `-closeout` de la Fase 1. |
| 2026-12-15 | 2.1 | El paso 2.1 se hace con `size:exception` en un solo PR con un commit por unidad de trabajo: la previsión de líneas (750 a 1.000) podía pasar del presupuesto de 800 y el resultado final queda en unas 760. | Excepción autorizada de antemano en «Cómo trabajamos» (D-01); el cambio es un módulo de dominio nuevo con muchos tests y documentos. |
| 2026-12-15 | 2.2 | Se inserta el paso 2.2 «Formato de partido: 7, 8 u 11 jugadores» (cambio `match-format-limits`) antes de la formación en la alineación y se renumeran los pasos abiertos: la formación en la alineación pasa de 2.2 a 2.3 y la táctica en directo de 2.3 a 2.4. Las referencias vivas (títulos, «Depende de», prompts de arranque, D.4 en `docs/DESIGN-ROADMAP.md`) usan la numeración nueva; las filas fechadas, las Notas y D-43 conservan la antigua. | Decisión del usuario tomada al revisar el diseño del 2.1: solo 7, 8 y 11 jugadores tienen formaciones, así que el formato debe limitarse a esos valores (enmienda de D-09). |
| 2026-12-16 | 2.3 | El paso 2.3 se hace con `size:exception` en un solo PR con un commit por unidad de trabajo (autorizado de antemano por la preparación por defecto de «Cómo trabajamos», D-01). Líneas reales de código y pruebas (sin documentos ni capturas): 2.260 añadidas y 220 borradas en 42 archivos (unos 60 % son pruebas), frente a la previsión de 1.470 a 1.670 y el presupuesto de revisión de 800. El registro nativo de intentos bloqueó el lote 2 en 1.609 líneas contra un tope de 1.200 y el usuario aprobó reiniciarlo. | La colocación en huecos, el tope de titulares, el editor con listas y arrastre y el campo de solo lectura forman una unidad que no se puede partir sin dejar la alineación a medias. |
| 2026-12-16 | 2.3 | El alcance de D-44 se amplía: la consola en vivo muestra antes del inicio un campo de solo lectura con la formación guardada (D-44 dejaba la consola para el 2.4). El arrastre previo al inicio del paso 1.8 (imán del banquillo sobre uno del campo, y al revés) se conserva con formación, por decisión del usuario tras la revisión del primer lote; no hay gesto de toque ni de intercambio, que siguen siendo del 2.4 junto con el cambio en directo. | Decisión del usuario antes de proponer el cambio: ver la formación al abrir la consola sin esperar al 2.4. |
| 2026-12-16 | 2.3 | Enmienda de D-09 con una referencia en D-10: los titulares de una alineación nueva no pueden superar los jugadores en el campo del partido (tope validado en `checkAppend`); los eventos guardados no se revalidan. | Decisión del usuario tras el diseño («ya no se pueden guardar más titulares que huecos»). |
| 2026-12-16 | 2.3 | El primer lote del editor rechazaba soltar un jugador de «No viene» sobre un hueco ocupado, contra el requisito R-C1b; se corrigió en el lote 3 (`9a9f568`), con toque y arrastre. Además, `Magnet` gana `note` (palabra «invitado» en la etiqueta hablada, que antes llevaban los radios) y `bare` (sin minutos antes del inicio), no previstas en el diseño. | Detectado al contrastar el código con el requisito; el cambio de la etiqueta y de `bare` surgió de la revisión visual. |
| 2026-12-16 | 2.3 | La revisión visual del agente de implementación no pudo hacerse con el MCP de Playwright (herramienta no disponible para él) y se hizo con Playwright directo, como ya ocurrió en 1.8 a 1.10. El 2026-12-17 el orquestador repitió la pasada con el MCP, sin defectos nuevos. | Ver las Notas del paso 2.3. |
| 2026-12-17 | 2.4 | El paso 2.4 se hace con `size:exception` en un solo PR con un commit por unidad de trabajo (autorizado de antemano por la preparación por defecto de «Cómo trabajamos», D-01): unas 3.800 líneas de código y pruebas (3.542 añadidas y 287 borradas, la mayor parte pruebas, más los documentos) frente al presupuesto de revisión de 800. | Eventos, pliegue, aplicación, consola y e2e forman una unidad que no se puede partir sin dejar el directo a medias. |
| 2026-12-17 | 2.4 | El objetivo del registro nativo de intentos (`gentle-ai`) del cambio se reinició una vez con la autorización del usuario: el tope de líneas de la unidad 1 era demasiado bajo por la instantánea de regresión del pliegue (`fold-golden`). | Incidencia de la herramienta de orquestación, sin efecto en el código. |
| 2026-12-17 | 2.4 | Revertir a código anterior al 2.4 exige antes una purga SQL de operador de los tres tipos tácticos: `delete from match_events where event->>'type' in ('formation-changed','positions-swapped','player-moved')`; las anulaciones dirigidas a ellos pasan a `void-ignored`. Desde el 2.4, un tipo desconocido avisa con `unknown-event-ignored` en lugar de romper el pliegue. | Los eventos solo se añaden (D-11) y el código anterior no conoce los tipos nuevos; la tolerancia deja el pliegue total (D-33) ante tipos futuros. |
| 2026-12-17 | 2.4 | Un partido guardado con un cambio antes del inicio ahora se pliega a minutos corregidos (el cambio edita los titulares efectivos y ya no genera un tramo inexistente). El usuario comprueba con SQL, antes de fusionar, si existe alguno. | Corrige el aviso falso heredado del 1.8 (entregable del paso); aceptado por el usuario (decisión 3 de la ronda posterior al diseño). |
| 2026-12-17 | 2.4 | Los huecos libres se dibujan como botones desde el inicio siempre que haya alguno libre, no solo con un jugador del campo levantado. | Un arrastre necesita los huecos como destino antes de que haya una selección por toque; sin un jugador levantado, tocarlos no hace nada. |
| 2026-12-17 | 2.4 | El movimiento a un hueco libre entra en el alcance del paso (evento `player-moved`, inmediato y anulable). | Decisión del usuario; el 2.3 dejó abierto si ese movimiento existía y con qué evento (D-44, Nota del 2.3). |
| 2026-12-17 | 3.1 | El PR supera el presupuesto de 800 líneas (unas 2030 añadidas y 50 borradas fuera de la documentación, casi dos tercios pruebas y pgTAP) y se entrega como un único PR de 8 commits por unidad de trabajo. | Excepción de tamaño (`size:exception`) autorizada de antemano por «Cómo trabajamos»; un PR por fase. La estimación del diseño era de unas 1480 líneas. |
| 2026-12-17 | 3.1 | El escenario e2e S-RTO-18 ejercita solo la ruta `misconfigured` (servidor sin `RFAF_CONTACT`, cero peticiones, aviso «RFAF no disponible» y enlace a la entrada manual). Los caminos `unavailable` y de tiempo agotado se cubren con pruebas unitarias (S-RTO-15 y S-RTO-17), no con e2e. | El e2e no puede alcanzar `rfaf.es` (regla de no tocar la red) ni simular una red caída sin un interruptor de fixtures, que no debe existir en producción. Decisión P2 confirmada. |
| 2026-12-17 | 3.1 | `team_sources` concede solo SELECT e INSERT al administrador; UPDATE y DELETE no existen para nadie. Los pasos 3.2 y 3.3 deben añadir la concesión, la política y su prueba pgTAP si editan o borran enlaces (sus prompts de arranque lo dicen). | Mínimo privilegio (decisión P1 confirmada): lo que este paso no necesita no se concede. |
| 2026-12-17 | 3.1 | «Solo las dos páginas» se mide en páginas, no en peticiones HTTP: una importación son 4 peticiones (2 páginas y 2 redirecciones dentro de `www.rfaf.es`). El escenario S-RTO-7 lo recoge así. | Es lo que medía el spike del 0.6 y lo que ya anotaban D-28 y `ARCHITECTURE.md`; el cliente sigue redirecciones solo del mismo host y las cuenta contra el tope de 15. |
| 2026-12-17 | 3.1 | El e2e usa un segundo `webServer` en el puerto 3101 (arrancado el primero, con `pnpm build`, y con `RFAF_CONTACT` vacío) y el servidor principal de 3100 pasa a `reuseExistingServer: false`. El proyecto `rfaf-unconfigured` ejecuta solo `rfaf-onboarding.spec.ts` y `mobile-chromium` lo ignora. | Aislar el caso sin contacto sin ningún interruptor alcanzable en producción; no reconstruir `.next` bajo un servidor ya en marcha. Coste: cada ejecución local reconstruye y no reutiliza un servidor abierto. |
| 2026-12-17 | 3.1 | La tarea 4.3 (adaptador `createWithSource` del catálogo y su prueba) se hizo dentro del commit de la unidad 3. El e2e comprueba solo lo que ve el navegador (resultado en pantalla y que no sale ninguna petición hacia `rfaf.es`); que el servidor no envíe nada lo garantizan el camino del código y las pruebas unitarias del validador y de la composición. | Añadir `createWithSource` al puerto `TeamCatalog` rompía `typecheck` sin su adaptador. Un e2e no puede observar las peticiones del servidor. |
| 2026-12-17 | 3.1 | Las comprobaciones manuales de «Revisar» del paso no se hacen al cerrarlo: se aplazan al final de la Fase 3. | Decisión del usuario: en esta fase solo hay un PR y la app desplegada no tendrá el paso hasta fusionarlo. Se revisan los tres pasos juntos. |
| 2026-12-17 | 3.2 | El PR supera el presupuesto de 800 líneas (unas 1880 añadidas y 11 borradas fuera de la documentación, alrededor de tres cuartas partes pruebas y pgTAP) y se entrega como un único PR de fase con nueve commits por unidad de trabajo. | Excepción de tamaño (`size:exception`) autorizada de antemano por «Cómo trabajamos» y D-01; un PR por fase. La estimación del diseño era de unas 1950 líneas. |
| 2026-12-17 | 3.2 | El camino feliz de la importación se prueba con Vitest contra la pila local de Supabase y el transporte de fixtures (`tests/integration/rfaf-import.test.ts`), no con e2e; el e2e solo cubre caminos sin red. | D-45 y S-RTO-22 prohíben un interruptor de fixtures alcanzable en producción; el e2e no puede alcanzar `rfaf.es`. Aceptado por el usuario tras el diseño. |
| 2026-12-17 | 3.2 | Un nombre o rival que queda en blanco tras limpiarlo no hace fallar toda la importación: se descarta y se suma a las cifras de omitidos (jugadores en blanco a «jugadores omitidos», rivales en blanco a «partidos omitidos»), mientras que los partidos de fecha nula se cuentan aparte, como pide RI-7. | Las restricciones de la tabla rechazarían el lote entero; el adaptador no devuelve nombres en blanco hoy, pero el mapeo no debe depender de ello. La verificación (aviso 3) pidió no perder esas filas en silencio. |
| 2026-12-17 | 3.2 | `TeamSourceStore.add` informa de una fila ya existente con `SourceAlreadyRegistered` (en `source-registration.ts`, no en el puerto, porque `team-importer.test.ts` fija que el puerto solo exporte `ImporterError`). Si otra petición registró los enlaces mientras tanto, la importación sigue con los datos ya leídos, conserva la fila existente y el resultado lo avisa al administrador («Los enlaces ya estaban registrados…», RO-1 S3). | Respeta TI-1 y no sobrescribe nunca los enlaces (RI-14). |
| 2026-12-18 | 3.3 | El PR supera el presupuesto de 800 líneas (unas 3440 añadidas y 115 borradas fuera de la documentación, alrededor de dos tercios pruebas y pgTAP; la previsión era de 2300) y se entrega como un único PR de fase con once commits por unidad de trabajo. | Excepción de tamaño (`size:exception`) autorizada de antemano por «Cómo trabajamos» y D-01; un PR por fase. El exceso viene de la decisión por fila duplicada en SQL y TypeScript y de sus pruebas de paridad. |
| 2026-12-18 | 3.3 | La importación del 3.2 también vincula y sus cifras cambian: las filas manuales que coinciden por clave natural dejan de contarse como omitidas y pasan a «vinculadas» (solo se fija `source_ref`). El RPC devuelve `players_linked` y `matches_linked`. | Decisión P1: una sola regla de fusión para importar y refrescar. Sustituye el supuesto de 3.2 de que la importación solo inserta (D-46 enmendada). |
| 2026-12-18 | 3.3 | La importación de un clic y el formulario de enlaces solo aparecen para un equipo sin fila en `team_sources`; con fila, la página muestra solo «Actualizar desde la RFAF». | Decisión P3 corregida en la revisión 3: «tiene enlaces guardados» es la fila de `team_sources`, no la presencia de `source_ref` (la importación no la exige y un equipo del 3.1 no tiene ninguna). |
| 2026-12-18 | 3.3 | Un elemento sin referencia (partido sin jornada) se trata como en 3.2: duplicado por clave natural (archivados incluidos) se omite y, si no, se inserta con referencia nula; nunca se vincula ni avisa. Una fila archivada con otra referencia se omite sin aviso (solo las ACTIVAS con otra referencia avisan). | Resoluciones finales confirmadas por el usuario; sustituyen la redacción del diseño rev. 3 («referencia nula, omitir en silencio»). |
| 2026-12-18 | 3.3 | Un refresco cuesta 8 peticiones HTTP a `rfaf.es` (4 en la vista previa y 4 al confirmar, que vuelve a consultar). | Aceptado: la confirmación no se fía de nada que venga del navegador (D-45) y compara la huella con datos recién leídos. |
| 2026-12-18 | 3.3 | `team_sources` sigue sin UPDATE ni DELETE: el refresco lee los enlaces y no los reescribe. | Cierra la nota del 3.1 (el paso que edite enlaces añadiría la concesión): este paso no los edita. |
| 2026-12-18 | 3.3 | La revisión visual con el MCP de Playwright no se hizo durante la implementación: el MCP no conectó (`CONNECT_TIMEOUT`). Se hizo después, el mismo día, y sus cinco correcciones entraron en la rama de la fase (ver `docs/DESIGN-ROADMAP.md`). | Herramienta no disponible en la ejecución; la pasada posterior no se simuló. |
| 2026-12-18 | 3.3 | Las pruebas de integración de paridad (`rfaf-refresh.test.ts`) y el e2e del refresco se escribieron cuando el comportamiento ya existía: no tuvieron un rojo separado. Se compensó con una mutación (quitar el paso de conflicto del plan) que la prueba de integración detecta. | Son pruebas de verificación entre unidades ya cubiertas por pruebas con rojo propio; nota de proceso aceptada, como en 3.2. |
| 2026-12-18 | 4.1 | El PR supera el umbral de 400 líneas (unas 4.000 entre código, pruebas, el `sw.js` generado y documentos; los PNG aparte) y se entrega como un único PR de fase con un commit por unidad (`size:exception`). | Excepción de tamaño autorizada de antemano (D-01): el service worker, su política, los iconos y las pruebas forman un conjunto que no se puede partir sin dejar la app a medias. |
| 2026-12-18 | 4.1 | Con red lenta (pasan los 3 s) y sin copia guardada, el service worker sigue esperando a la red en vez de servir `/offline.html`; la especificación pedía la página sin conexión. | Decisión del usuario: «Sin conexión» solo cuando la red falla de verdad. Con copia se sirve a los 3 s. Recogido en D-48; la verificación debe tratar ese escenario como enmendado. |
| 2026-12-18 | 4.1 | El script de compilación se partió en `scripts/build-sw.ts` (núcleo) y `scripts/build-sw-cli.ts` (entrada); hay ayudantes no previstos (`paths.ts`, `is-cacheable.ts`, `fake-environment.ts`); `OfflineWarmup` también llama a `preloadPdfLibrary`; se añadió `purgeEpoch` para ignorar respuestas tardías tras una purga; las pruebas existentes de páginas y `LiveConsole` simulan `OfflineWarmup` y `PurgeOnMount`. | Detalles de implementación surgidos al hacerlo; ninguno cambia el comportamiento acordado. |
| 2026-12-18 | 4.1 | Las pruebas e2e del paso (`pwa-offline` y `pwa-smoke`) se escribieron cuando el comportamiento ya existía: no tuvieron un rojo separado. | Ejercitan unidades ya construidas con pruebas unitarias en rojo; el e2e comprueba la integración real (`fromServiceWorker` y `x-ge-source`). |
| 2026-12-18 | 4.1 | La revisión visual no usó el MCP de Playwright (el agente de implementación no lo tenía): se renderizaron los PNG con Chromium de Playwright y se revisaron como imagen, incluida la máscara circular del icono maskable. Los márgenes de zona segura no se pueden emular en Chromium de escritorio. | Herramienta no disponible; queda la comprobación en un iPhone real. |
| 2026-12-21 | 4.1 | La especificación se enmendó dos veces antes de archivar: las cinco comprobaciones que solo se hacen en un dispositivo real (zona segura del icono adaptable, márgenes con notch en vertical y en horizontal, imagen de arranque de iOS e instalabilidad) y los requisitos R-PI-4 (márgenes seguros) y R-PI-7 (instalabilidad) salen de la especificación y pasan a una sección de aceptación manual. Quedan 19 requisitos y 46 escenarios, todos con pruebas automáticas. | Decisión del usuario: todas las pruebas en dispositivos reales se harán juntas al final del desarrollo, con la app real. El validador nativo de la verificación no admite un veredicto aprobado con escenarios sin probar, igual que en los pasos anteriores, donde estas comprobaciones vivían en «Revisar». |
| 2026-12-21 | 4.2 | El PR supera el umbral de 400 líneas (unas 2.100 líneas añadidas y borradas entre código, pruebas y documentos) y se entrega como un único PR de fase con un commit por unidad (`size:exception`). | Excepción de tamaño autorizada de antemano (D-01): el puerto, el adaptador, la composición, la consola y el e2e forman un conjunto que no se puede partir sin dejar el partido sin dónde guardar. |
| 2026-12-21 | 4.2 | Hueco aceptado: los lectores del servidor (informe de partido, invitados, carga de `/directo`) no ven los eventos solo locales hasta el 4.3; por ejemplo, la alineación de un partido empezado en local sigue editable. Los e2e `live-match`, `live-tactics` y `match-corrections` leen ahora el almacén del navegador en vez de `match_events`, y se quitó de `live-match` la comprobación de que la alineación redirige a `directo` tras el final. | Decisión del usuario sin mitigación en el 4.2: 4.2 y 4.3 llegan juntos a `main` en el PR de la fase, así que el hueco no llega a producción. Recogido en D-49. |
| 2026-12-21 | 4.2 | No se purgan los eventos sin sincronizar (tampoco al cerrar sesión: `PurgeOnMount` solo vacía las cachés del service worker); se supone una sola pestaña; las secuencias locales no son las del servidor, y el 4.3 debe reasignarlas en el orden local. | Decisiones del usuario (regla 11: datos de menores sin cifrar en el dispositivo hasta fijar la regla de borrado en el 4.3). Recogido en D-49. |
| 2026-12-21 | 4.2 | La alineación y los invitados siguen siendo solo en línea; `recordLiveEventAction` se conserva porque `LineupEditor` la usa, aunque la consola ya no la llama. | Alcance acotado del paso (LC8). |
| 2026-12-21 | 4.2 | Refinamiento PD1 de la siembra: el diseño decía «el local gana siempre que no esté vacío»; ahora, si todas las filas locales son `synced` (las sembradas desde el servidor lo son), se adoptan también los eventos del servidor posteriores a la última secuencia local. Un evento local `pending` anterior al saque sigue ganando a una alineación posterior del servidor. | Decisión del usuario tras el diseño: evita que una alineación rehecha en `/alineacion` quede invisible para la consola. La especificación (LC3 y LC5) se lee con este matiz. |
| 2026-12-21 | 4.2 | El escenario S3 pedía que el duplicado «señalara» duplicado; el resultado es un valor: el mismo contenido devuelve el registro guardado (éxito) y otro contenido con el mismo id es un error `duplicate`, como en el contrato de 1.3. | Mantiene un único contrato para memoria, Supabase y IndexedDB (D-12). |
| 2026-12-21 | 4.2 | El registro en memoria (doble de pruebas y respaldo de PD2) se llama `createVolatileLocalEventLog` y vive en `src/application/match/volatile-local-log.ts`, no en `src/app/_local-store/fake-local-event-log.ts`; no se creó un adaptador en `infrastructure/memory`. `OfflineWarmup` perdió la propiedad `revision`, que ya no usa nadie. | La carpeta de la composición no puede importar valores del dominio (ESLint) y el respaldo de PD2 también es código de producción. |
| 2026-12-21 | 4.2 | El hook `useLiveLog` se reescribió antes de migrar las pruebas de `LiveConsole`, así que esas pruebas adaptadas pasaron a la primera; los comportamientos nuevos (aviso permanente, calentamiento una vez por montaje, el local gana a la instantánea del servidor) sí tuvieron su rojo observado. Los e2e nuevos se escribieron con el comportamiento ya hecho. | Mismo criterio que en 3.3 y 4.1: las pruebas de verificación entre unidades ya cubiertas no tienen rojo propio. |
| 2026-12-21 | 4.2 | Context7 y el MCP de Playwright no estaban disponibles en la ejecución: la sintaxis de Dexie (índice único compuesto, opciones `indexedDB` e `IDBKeyRange`, `minKey` y `maxKey`) se confirmó con los tipos de `node_modules/dexie` y con las primeras pruebas en rojo; el aviso permanente de «este dispositivo no guarda el partido» no tuvo revisión visual. | Herramientas no disponibles; queda para la campaña final en dispositivos reales. |
| 2026-12-21 | 4.3 | El PR supera el umbral de 400 líneas y el presupuesto de 800: unas 8.720 líneas añadidas y 200 borradas en 95 archivos fuera de la documentación (alrededor de dos tercios son pruebas, unas 5.490 líneas), frente a la previsión de 4.500 a 6.000. Se entrega como un único PR de fase con un commit por unidad de trabajo (`size:exception`). | Excepción de tamaño autorizada de antemano por «Cómo trabajamos» y D-01; un PR por fase. Migración, adaptadores, motor de subida, interfaz de la reserva y purga forman un conjunto que no se puede partir sin dejar el partido a medias. El exceso sobre la previsión viene de las pruebas de contrato sobre dos adaptadores locales, de los 36 casos de la puerta de reserva y de los e2e. |
| 2026-12-21 | 4.3 | El token de reserva (`fence`) no es un parámetro de `recordLiveEvent` como decía el diseño: vive en el almacén por petición (`createMatchEventStore(client, fence)`, en `src/composition/match.ts`). `recordLiveEventDetailed` devuelve `{ log, replayed }` y `activeMatch` pasó a `src/application/match/active-match.ts`. | Mantiene el caso de uso sin conocer la reserva y deja una sola comprobación en el adaptador; el reintento idempotente se sigue resolviendo antes de mirar la reserva. |
| 2026-12-21 | 4.3 | Fallos y mensajes nuevos respecto al diseño: `match-not-over` en `LiveFailure` (mensaje `partido-no-terminado`, para liberar un partido que no ha terminado) y `claim-lost` (mensaje `partido-reservado`); `PushOutcome` rechazado lleva solo el motivo en la aplicación y el texto en español se añade en `pushEventsAction` (`PushOutcomeWire`); un fallo del lote entero rellena el evento que falla y los posteriores. | El diseño no los preveía; la especificación (ES-14) trata la pérdida de la reserva como permanente pero sin bloquear la cola, y el texto en español pertenece a la capa de la interfaz. |
| 2026-12-21 | 4.3 | Regla de adopción ampliada: `markSynced` adopta todos los eventos del servidor que el dispositivo no conoce, no solo los «por debajo de la primera fila pendiente», porque las filas pendientes se renumeran detrás de la última secuencia sincronizada de todos modos. Una colisión de secuencia (`sequence-collision`) al adoptar se trata como transitoria y se reintenta con espera; no puede repararse sola (riesgo anotado). | Un único camino de adopción para la subida y para la reserva nueva; la colisión solo se da si dos dispositivos escribieron con la misma reserva, lo que el servidor impide. |
| 2026-12-21 | 4.3 | La tarea 7.3 no añadió un segundo `PurgeOnMount` en `/directo`: se creó `_pwa/SettledMatchesPurge.tsx` (ES-10, montado en la consola, borra solo los eventos de los partidos terminados y sin pendientes salvo el abierto, y conserva huérfanos y reserva). El `PurgeOnMount` de `/entrar` calcula antes el plan (`planSignInPurge`), muestra los avisos y solo entonces borra con `purgeMatchesWithoutPending`. El aviso de huérfanos usa el texto de la especificación, no el del diseño. | Dos responsabilidades distintas (partidos liquidados con el partido abierto frente al cierre o caducidad de la sesión); la especificación manda sobre el diseño en los textos. |
| 2026-12-21 | 4.3 | El diseño citaba la especificación en su revisión 2; la vigente es la 3. Capas añadidas no previstas: `useRecordingSession` (compone `useLiveLog`, `useEventSync` y `useClaimGate`), `useClaimGate`, `ClaimTransport` y `data-claim` en la raíz de la consola como gancho para pruebas y e2e; el hueco de 4.2 «el servidor no se adopta tras una reserva» se cierra con `router.refresh()` y la adopción de un `initialLog` posterior. | Necesario para cumplir PD-1 (reapertura silenciosa) y LES-11 sin que la consola espere a la red. |
| 2026-12-21 | 4.3 | Las pruebas e2e nuevas (mitad de envío cortada, relevo con huérfanos, redirección con filas pendientes, subida completa tras un partido sin red) se escribieron cuando el comportamiento ya existía, pero antes de adaptarlas la ejecución completa del e2e contra el código nuevo falló en tres pruebas heredadas y dejó 15 sin ejecutar: ese fue el rojo de la adaptación (esperas a `data-claim="held"`). El e2e encontró además dos fallos de prueba propios (una carrera con el chip «Sincronizado» antes de que la fila pendiente exista) y ningún defecto del código. | Mismo criterio que en 3.3, 4.1 y 4.2 para el e2e de verificación entre unidades ya cubiertas por pruebas unitarias en rojo. |
| 2026-12-21 | 4.3 | Efecto del diseño que el e2e dejó a la vista: en un partido terminado, cada corrección se sube y, al quedar todo subido, la reserva se libera (MRC-7), así que la siguiente corrección pide «Volver a abrir para corregir» (S53). Los e2e de `match-corrections` lo hacen con `reopenAfterRelease`. Para el usuario puede resultar incómodo si corrige varias veces seguidas; no se cambió porque lo fijan la decisión 4 de la ronda previa y la especificación. | Pendiente de valorar en la revisión de la experiencia de uso; cualquier cambio sería una decisión nueva. |
| 2026-12-21 | 4.3 | Hueco menor conocido: si se sale de `/directo` antes de que llegue la respuesta de la reserva, el servidor ya tiene la reserva de este dispositivo pero el dispositivo no la conoce; el editor de alineación guardaría sin token y el servidor lo rechazaría («Otro dispositivo está registrando este partido») hasta volver a abrir `/directo`, que la recupera con la misma época. | Aceptable por rara y de recuperación inmediata; los e2e esperan a `data-claim="held"` antes de pasar a la alineación. |
| 2026-12-21 | 4.3 | Tras la implementación el usuario cambió la regla de liberación (PD-8): la reserva ya no se libera al terminar cada ciclo de subida de un partido terminado, sino al salir de la consola `/directo` (desmontar, navegar fuera o `pagehide`), con el partido terminado y sin pendientes, de mejor esfuerzo y sin bloquear nunca la navegación. «Volver a abrir para corregir» solo aparece si la consola observa que su reserva se liberó. Sustituye a la fila anterior sobre `reopenAfterRelease`, que desaparece de los e2e (ahora hay un e2e de varias correcciones seguidas y de liberación al salir por la app). | El e2e mostró que cada corrección en un partido terminado exigía una reapertura; decisión del usuario, recogida en D-50. Detalles: transporte por Route Handler (las Server Actions se despachan una a una y se cancelan al descargar la página), `sendBeacon` en `pagehide` sin garantía de entrega (el e2e solo comprueba que se intenta; causa de las pérdidas no comprobada), y `applyClaimResponse` ya no orphana las filas pendientes cuando la época concedida es la siguiente a la local, porque solo puede ser este dispositivo reservando tras su propia liberación. El e2e `minutes-report` S2.12c se hizo robusto ante una carrera previa entre el marcador y el PDF. |
| 2026-12-21 | 4.3 | La revisión visual con el MCP de Playwright no se hizo: el MCP no conectó (`CONNECT_TIMEOUT`) en esta sesión (regla 14). Pendiente, a 360 a 414 px en tema claro y oscuro: aviso de solo lectura con «Reintentar»; partido reservado por otro dispositivo y diálogo «Tomar el relevo»; «Volver a abrir para corregir»; panel «Eventos no subidos»; estados del chip de sincronización; avisos de `/entrar`; aviso al cerrar sesión; aviso de subida pendiente en alineación e informe. | Herramienta no disponible; queda para la campaña final en dispositivos reales junto con la revisión del paso. **Resuelta (2026-12-21):** la revisión con el MCP de Playwright se hizo después del cierre (ocho estados, 360 y 414 px, claro y oscuro, sin problemas de maquetación, de objetivos de 44 px ni de contraste AA) y sus cinco defectos se corrigieron (ver la Nota del paso 4.3). Sigue pendiente la prueba en dos dispositivos reales de «Revisar». |
| 2026-12-21 | 4.3 | Context7 no estaba disponible en la ejecución: la sintaxis de la versión 2 de Dexie (`version(2).stores` aditivo repitiendo los almacenes sin cambios) se confirmó con la prueba de actualización sobre `fake-indexeddb`. En `pnpm test` hubo dos ejecuciones completas con un fallo aislado no identificado que no se repitió en la siguiente (posible prueba sensible a la carga). | Herramienta no disponible; el fallo intermitente queda anotado para la verificación. |
| 2026-12-21 | 5.1 | El PR supera el umbral de 400 líneas y el presupuesto de 800: 3.046 líneas añadidas y 20 borradas en 60 archivos fuera de la documentación (unas 1.970 son pruebas y pgTAP). Se entrega como un único PR de fase con un commit por unidad de trabajo (`size:exception`). | Excepción de tamaño autorizada de antemano por «Cómo trabajamos» y D-01; un PR por fase. La migración, los adaptadores, las dos páginas, el service worker y sus pruebas forman un conjunto que no se puede partir sin dejar un enlace a medias. |
| 2026-12-21 | 5.1 | `public.family_calendar` devuelve un `jsonb` nulo para un token desconocido, mal formado, regenerado o borrado, y el objeto con un conjunto de claves fijado por pgTAP para uno válido, en lugar de cero filas como decía la especificación (S-FC-9 y S-FC-10). | Con cero filas no se distingue un equipo sin partidos de un token no válido; un único nulo mantiene el 404 uniforme. La verificación debe tratar esos escenarios como enmendados. |
| 2026-12-21 | 5.1 | Desviaciones del diseño: una sola Server Action (`familyLinkAction`) con un campo `intent` en lugar de tres; `FamilyLinkFailure` con los tipos `exists`, `missing` y `unconfirmed` en lugar de errores de campo; un equipo que quien llama no ve responde `not-found`; una caída de la fuente de datos llega al límite de error y no al 404. | Un único estado de `useActionState` para el panel; los fallos son estados del enlace, no de un campo de formulario; no revelar si existe un equipo ajeno; un 404 ante una caída diría a las familias que su enlace ya no vale cuando sí vale. |
| 2026-12-21 | 5.1 | Tras el diseño, el usuario decidió que el service worker no se registre en `/familias`: `PwaRegistrar` (montado en el `layout` raíz para todas las rutas) omite esas páginas, con prueba. No hizo falta un grupo de rutas con un `layout` propio, porque el raíz no pinta nada de la sesión. | Las familias no instalan nada ni descargan la app del entrenador. Recogido en D-51. |
| 2026-12-21 | 5.1 | Las pruebas de integración (`family-link-store.test.ts`) y el e2e `family-link` se escribieron cuando el comportamiento ya existía, y las aserciones nuevas de `04_anon` pasaron a la primera tras la migración. Se compensó con mutaciones: un `remove()` vacío hace fallar 4 pruebas de integración y cambiar `Referrer-Policy` a `origin` hace fallar el e2e de la página pública. | Mismo criterio que en 3.3, 4.1, 4.2 y 4.3 para las pruebas de verificación entre unidades ya cubiertas por pruebas unitarias en rojo. |
| 2026-12-22 | 5.2 | El PR supera el umbral de 400 líneas y el presupuesto de 800: 4.070 líneas añadidas y 81 borradas en 44 archivos fuera de la documentación (unas 2.880 son pruebas y pgTAP). Se entrega en el mismo PR de fase, con un commit por unidad de trabajo (`size:exception`). | Excepción de tamaño autorizada de antemano por «Cómo trabajamos» y D-01; un PR por fase. El RPC, el dominio, los dos casos de uso, las dos páginas y sus pruebas no se pueden partir sin dejar las estadísticas a medias. |
| 2026-12-22 | 5.2 | Tras las ocho unidades de trabajo hubo tres commits de corrección: `b89b29e` y `6c7f5a0` por la primera revisión visual y `832e6ff` por la segunda, más `ce65118` porque el degradado tapaba la columna ordenada. Los dos primeros también cambian comportamiento: un registro de eventos que no se puede leer ya no rompe la página (el almacén lanza `MalformedEventLogError` y el caso de uso salta y cuenta ese partido; el calendario de familias lee cada partido por separado y muestra «Resultado pendiente»). | La revisión con datos reales mostró que un solo partido ilegible tumbaba la página entera, contra la decisión 26 (D-52). El resto fueron ajustes visuales, en `docs/DESIGN-ROADMAP.md`. |
| 2026-12-22 | 5.2 | El degradado del borde derecho de la tabla (`ScrollRegion`) se añadió después de la segunda revisión visual, que vio que a 414 px nada indicaba el desplazamiento horizontal (los móviles ocultan la barra). El degradado desaparece al llegar al final y no se anima con `prefers-reduced-motion`. | Hallazgo leve de la segunda revisión; un aviso visual pequeño, sin texto nuevo ni cambio de la tabla. |
| 2026-12-22 | 5.2 | Riesgos aceptados: quien llame al RPC a mano puede ver los goles de un partido en curso, nunca minutos (el filtro de terminados está en TypeScript, decisión 18); el documento anónimo lleva uuid y el formato en `jsonb`; los eventos que un dispositivo aún no ha subido no cuentan; la página del entrenador hace dos consultas por partido (registro e invitados); el service worker puede guardar la página de estadísticas como las demás del entrenador (D-48). | Decisiones del usuario o consecuencias conocidas de D-11, D-48 y D-50; recogidos en D-52. Con el número de partidos de una temporada las consultas por partido no son un problema. |
| 2026-12-22 | 5.2 | Desviaciones del diseño: en la tabla, el orden se aplica solo al bloque de la plantilla (archivados e invitados siempre al final, por orden alfabético, como dice la especificación y no el diseño); un `?orden=` no válido o repetido da el orden manual sin leer la cookie (la plantilla sí la lee); los archivados llevan la marca «Archivado» en la tabla del entrenador, aunque la especificación solo pedía la de invitado; el estado vacío oculta la tabla aunque haya plantilla. | Especificación por encima del diseño; lectura literal del escenario TS-10; claridad de la tabla; el usuario pidió el estado vacío sin una tabla de ceros. |
| 2026-12-22 | 5.2 | Las pruebas de integración (`team-stats.test.ts`) se escribieron sobre código ya implementado: su rojo fue solo por expectativas mal escritas, sin cambios de producción. El contrato nuevo de `family_calendar` obligó a actualizar aserciones previas de `family-link-store.test.ts`, de `FamilyCalendar.test.tsx` y de `composition/family.test.ts`. | Mismo criterio que en 3.3, 4.1, 4.2, 4.3 y 5.1 para las pruebas de verificación entre unidades ya cubiertas por pruebas unitarias en rojo. |
| 2026-12-22 | 5.2 | Cambio de cierre `root-redirect` (rama `feature-5-families-stats-closeout`): la portada provisional desaparece (`src/app/page.tsx` y su prueba) y `/` redirige a `/equipos` con un 307 temporal desde `redirects()` de `next.config.ts` (la regla se ejecuta antes del Proxy, no toca Supabase y conserva la cadena de consulta; un anónimo acaba en `/entrar?next=%2Fequipos`). «Mis equipos» muestra un enlace «Administración» a `/admin/equipos` solo al administrador del club: `listMyTeams` devuelve `{ teams, isClubAdmin }` con el visor que ya se resolvía (cero consultas nuevas) y las rutas de administración siguen protegidas por sí mismas. La prueba de humo `@smoke` de la portada comprueba el 307 y su `Location` sin seguir la redirección, y la comprobación de `lang="es"` pasó a `auth.spec.ts`. | Decisión del usuario: la raíz debía llevar a la aplicación y el administrador no tenía forma de llegar a `/admin` sin escribir la dirección. 307 y no 308 para poder poner una portada más adelante. Resuelve el pendiente menor «la portada no enlaza a `/entrar`». |
| 2026-12-22 | 5.2 | En el PR de cierre, las tres pruebas de arquitectura con ESLint (`layer-boundaries`, `local-store-boundaries` y `pwa-boundaries`) calientan ESLint una vez en un `beforeAll` con su propio margen de 120 s, en lugar de cargar el arranque en frío en su primer caso. | Con la suite completa en paralelo, ese primer caso pasaba a veces del límite de 30 s (desviación del 0.5) y daba fallos sin relación con el código. El límite general sigue en 30 s. |
| 2026-12-22 | 3.4 | Paso nuevo en una fase ya cerrada: el 3.4 «Diagnóstico de la importación en producción» se añade a la Fase 3 y viaja en su PR `-closeout` (`feature-3-rfaf-importer-closeout`). | Las pruebas manuales del 2026-12-22 encontraron que la importación falla en producción y no hay forma de ver por qué; hace falta un diagnóstico antes de arreglarlo (D-53). |
| 2026-12-22 | 3.4 | El cambio supera el umbral de 400 líneas y el presupuesto de 800 (unas 1250 líneas añadidas, unas 900 de pruebas, frente a la previsión de 450 a 600) y se entrega como un único PR `-closeout` con un commit por unidad de trabajo. | Excepción de tamaño (`size:exception`) autorizada de antemano por «Cómo trabajamos»; el código de producción son unas 330 líneas y el resto son pruebas y documentación. |
| 2026-12-22 | 3.4 | Respecto al diseño, los eventos `hop` y `transport` llevan su índice `hop` y se añade una prueba de arquitectura (`rfaf-trace-boundaries.test.ts`). La especificación se corrige al archivar (RID-5 y RID-6, ver las Notas del paso). | La especificación pedía índices de petición y el diseño no los incluía; la prueba de arquitectura fija que el adaptador no escriba en la consola y que la traza no llegue al dominio ni a la aplicación. |
| 2026-12-22 | 3.4 | El registro nativo de intentos del paso se reinicia tras el aplicado: el aplicado pasó en verde con 1343 líneas cambiadas, por encima del tope de 1000 líneas. | Superar el tope de líneas cambiadas del intento nativo; el usuario aprobó el reinicio del registro. |
| 2026-12-22 | Fase 3 | Segunda rama de cierre de la Fase 3, `feature-3-rfaf-importer-closeout-2`, creada desde `main` tras el PR #13, con un PR de cierre adicional para cerrar el paso 3.4. Esa rama llevará también más adelante el paso del arreglo del fallo de producción. Es una excepción a la regla de un PR `-closeout` como mucho. | La rama anterior ya se fusionó con el PR #13, así que el cierre del 3.4 necesita una rama nueva desde `main`. Aprobado por el usuario. |
| 2026-12-22 | 3.4 | Vercel ejecutó la función en la región `cdg1` (París), aunque `vercel.json` declara `fra1` (Fráncfort). Sigue siendo la UE y no se cambia nada en este paso; pendiente de comprobar. | Observado en la línea de producción del 2026-12-22; la regla 11 exige alojamiento en la UE y sigue cumpliéndose. |
| 2026-12-22 | 3.5 | Paso nuevo en una fase ya cerrada: el 3.5 «Repetir la petición cuando la RFAF responde vacío» se añade a la Fase 3 y viaja en el segundo PR `-closeout` (`feature-3-rfaf-importer-closeout-2`). | El hallazgo de producción del 3.4 (200 vacío con cookie) pide una excepción acotada a la regla de no reintentar (D-54); el PR de cierre ya está aprobado como excepción a la regla de un PR `-closeout`. |
| 2026-12-23 | 3.4 | Corrección de la fila del 2026-12-22 sobre la región `cdg1`: fue una lectura errónea. `cdg1` es la región del punto de entrada (ingress) que muestra el campo Execution del registro, no la región de la función; la pestaña Resources del despliegue y el detalle de la petición («Received in Paris (cdg1) → Routed to Frankfurt (fra1)») muestran que la función se ejecuta en `fra1`, como declara `vercel.json`. La fila original no se reescribe. | Revisión del 2026-12-23 de la traza de producción y del despliegue. La regla 11 (UE) se cumple en ambos casos. |
| 2026-12-23 | Fase 3 | Tercera rama de cierre de la Fase 3, `feature-3-rfaf-importer-closeout-3`, creada desde `main` tras el PR #14, para cerrar el paso 3.5 (archivado el 2026-12-23) y llevar el paso de seguimiento 3.6 (no se añade en este cambio). Es una excepción a la regla de un PR `-closeout` como mucho. | La rama `-closeout-2` ya se fusionó con el PR #14, así que el cierre del 3.5 necesita una rama nueva desde `main`. Aprobado por el usuario. |
| 2026-12-23 | 3.6 | Paso nuevo en una fase ya cerrada: el 3.6 «Nombres de cookies y cabeceras de la RFAF en la traza» se añade a la Fase 3 y viaja en la tercera rama de cierre (`feature-3-rfaf-importer-closeout-3`), cuya excepción ya consta en la fila anterior. | La investigación del 3.5 apunta a un filtro por IP de salida; hace falta comparar las respuestas de producción y de la vista previa, y la regla RID-3 prohibía los nombres de cookies (enmienda D-55). |
