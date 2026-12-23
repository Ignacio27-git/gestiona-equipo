# Arquitectura

Arquitectura hexagonal: núcleo de gestión puro en el centro, independiente de la fuente de los datos; los adaptadores de importación (entrada manual, RFAF) y de persistencia (Supabase, IndexedDB) quedan fuera. Fuente de verdad del plan: `docs/ROADMAP.md`.

> **Estado (paso 1.6).** Existen el dominio (pasos 1.1–1.4), el stack local de Supabase con el esquema de acceso (equipos, membresías, perfiles y RLS) y el de equipaciones y plantilla, la raíz de composición, el Proxy, el inicio de sesión, «mis equipos», la administración del club y la gestión de equipo y plantilla. Lo demás de este documento (partido en vivo, sin conexión, importador, familias) está **planificado** y se confirma (o se corrige) en el paso que lo construye.

## Capas y reglas de dependencia

Las dependencias apuntan hacia dentro. Estas reglas son vinculantes.

| Capa | Contiene | Puede importar | No puede |
|---|---|---|---|
| Dominio | Equipo, formato, reglas de cambios, jugadores, eventos del partido, reloj, minutos, goles | Nada externo | React, Next.js, Supabase, IndexedDB, RFAF, E/S, relojes |
| Aplicación | Casos de uso y puertos (almacén de eventos, repositorios, importador, generador de informes) | Dominio | Adaptadores concretos, UI |
| Infraestructura | Adaptadores: Supabase, IndexedDB, importador RFAF, PDF | Aplicación, Dominio | UI |
| Composición | `src/composition/`: ensambla los adaptadores y los casos de uso por petición (D-23); solo servidor | Dominio, Aplicación, Infraestructura | React, SDK de almacenamiento, UI |
| UI | Páginas y componentes de Next.js, y `src/proxy.ts` | Aplicación, Composición; tipos del dominio | Adaptadores de servidor, claves secretas |

- El dominio no lee el reloj: recibe los instantes como datos (D-04, D-11). ESLint prohíbe `Date.now()` y `new Date()` sin argumentos en `src/domain/`.
- Ningún tipo de la RFAF sale de su adaptador; el importador entrega modelos del dominio (D-04, D-06).

## Mapa de carpetas (confirmado en los pasos 0.2 y 0.3)

| Ruta | Contenido |
|---|---|
| `src/domain/` | Núcleo de gestión, TypeScript puro |
| `src/domain/shared/` | Utilidades puras compartidas por el dominio: `result.ts` (`Result`, `ok`, `err`), `deep-freeze.ts`, `field-error.ts` (`FieldError`, `FieldPath`, `ErrorCode`: el modelo de errores común, antes en `team/errors.ts`) y `text-fields.ts` (`trimmedOrNull`, `validateId`, `validateName`, `NAME_MAX_LENGTH`) |
| `src/domain/team/` | Equipo, formato de partido y reglas de cambios (paso 1.1, D-31; equipaciones en el paso 1.2, D-32): `kit.ts` (`Kit`, `validateKits`, `addKit`, `renameKit`, `archiveKit`; paso 1.6), `match-format.ts` (tipos, `FORMAT_BOUNDS`, `PLAYERS_ON_FIELD_OPTIONS`, `validateMatchFormat`), `presets.ts` (F7, F8, F11), `resolve-match-format.ts`, `team.ts` y el punto de entrada `index.ts`; cada archivo con su `*.test.ts`; ya no define los errores (viven en `shared`) |
| `src/domain/player/` | Jugadores, dorsales por equipación e invitados (paso 1.2, D-32): `shirt-number.ts` (`SHIRT_NUMBER_BOUNDS`, `validateShirtNumber`), `player.ts` (`createPlayer`, `renamePlayer`, `setPosition`, `setShirtNumber`, `clearShirtNumber`), `position.ts` (`POSITIONS`, `validatePosition`; paso 1.6, D-08 enmendada), `squad-order.ts` (`SORT_MODES`, `sortSquad`, `moveInOrder`, `numberClashes`; paso 1.6), `guest.ts` (`GuestPlayer`, `createGuest` y operaciones) y `index.ts`; cada archivo con su `*.test.ts`. Depende de `@/domain/team` y `@/domain/shared`; el equipo nunca importa de `player` |
| `src/domain/formation/` | Formaciones predefinidas (paso 2.1, D-43): `formation.ts` (`Formation`, `FormationSlot`, `validateFormation`), `catalog.ts` (`FORMATIONS`, `formationsFor`, `defaultFormationFor`), `suggest.ts` (`suggestedSlots`) e `index.ts` (entrada pública `@/domain/formation`) |
| `src/domain/match/` | Motor de eventos del partido (paso 1.3, D-33): `events.ts` (`MatchEvent`, `RecordedEvent`, `VOIDABLE_TYPES`, `CORRECTABLE_TYPES`, `assertNever`, `sameEventContent`), `validate-log.ts`, `resolve-voids.ts` (`canonicalOrder`, `resolveVoids`), `fold.ts` (reloj, periodos, minutos y avisos; en dos pasadas desde el paso 1.9), `place-manual-minute.ts` (`placeManualMinute`, paso 1.9, D-39), `minutes.ts` (`floorMinutes`, `orderByLeastPlayed`, `fairShareSeconds` y, desde el paso 1.8, `OWED_RULE` e `isOwed`), `goals.ts` (goles, paso 1.4, D-34: `GoalEntry`, `Score`, minuto derivado y validación de goles), `warnings.ts` (`MatchWarning`), `check-append.ts`, `project.ts` (`projectMatch`), desde el paso 1.7 `match.ts` (`Match`, `MatchId`, `LocalDate`, `createMatch`, `validateLocalTime`; D-37) y `calendar.ts` (`splitCalendar`, genérico sobre `{ id, date, kickoffAt }` desde el paso 5.1), desde el paso 5.2 (D-52) `score-events.ts` (`SCORE_EVENT_TYPES`, `scoreEvents`: la vista de solo reloj y goles de un registro) y `season-stats.ts` (`CountedMatch`, `aggregateSeason`: suma pura de la temporada), y el punto de entrada `index.ts`; cada archivo con su `*.test.ts`. `test-helpers.ts` solo lo usan las pruebas. Depende de `@/domain/player`, `@/domain/team` y `@/domain/shared` |
| `src/domain/family/` | Enlace de familias (paso 5.1, D-51): `family-token.ts` (`isFamilyToken`, forma del token; `TOKEN_HASH_PATTERN`) e `index.ts`, con su `*.test.ts` |
| `src/application/` | Casos de uso y puertos |
| `src/application/family/` | Enlace de familias (paso 5.1, D-51): `ports.ts` (`FamilyTokens`, `FamilyLinkStore`, `FamilyCalendarSource`, `FamilyLinkDeps`, `FamilyMatch`, `FamilyLinkFailure`), `family-link.ts` (`familyLinkStatus`, `createFamilyLink`, `regenerateFamilyLink`, `deactivateFamilyLink`) y `family-calendar.ts` (`familyCalendar`), con sus pruebas sobre los adaptadores en memoria. Desde el paso 5.2 (D-52), `ports.ts` añade `FamilyMatchData`, `FamilyGuest`, `FamilySquadMember` y `FamilyCalendarData`, y `family-calendar.ts` devuelve el resultado de cada partido (`FamilyResult`) y los goles de la temporada (`FamilyGoalRow`) |
| `src/application/stats/` | Estadísticas de la temporada (paso 5.2, D-52): `team-season-stats.ts` (`getTeamSeasonStats`, `TeamSeasonStatsView`) y `presentation.ts` (`SeasonStatsRow`, modos de orden, `parseStatsSort`, `statsSortCode`, `sortSeasonRows`, minutos truncados y dorsales; apto para el cliente), con sus pruebas |
| `src/application/match/` | Puerto y caso de uso del partido (paso 1.3): `event-store.ts` (`MatchEventStore`), `event-store.contract.ts` (`describeEventStoreContract`, suite reutilizable por cada adaptador) y `record-match-event.ts` (`recordMatchEvent`). Desde el paso 1.7 (D-37): `madrid-time.ts` (`madridToUtc`, `utcToMadrid`, `madridDate`, con `Intl`), `ports.ts` (`Clock`, `MatchStore`, `StoredMatch`, `MatchDeps`), `match-store.contract.ts` (suite del contrato del almacén de partidos) y los casos de uso `list-calendar.ts`, `get-match.ts`, `save-match.ts`, `archive-match.ts` y `restore-match.ts`. Desde el paso 1.8 (D-38): `live-ports.ts` (`MatchGuestStore`, `LiveMatchDeps`), `guest-store.contract.ts`, `guests.ts` (`addGuest`, `listGuests`), `parse-event.ts`, `event-allowlist.ts`, `participants.ts` (comprobación estructural y validador del goleador), `live-match.ts` (`loadLiveMatch`, `recordLiveEvent`) y `live-view.ts` (`buildLiveView`, `liveRoster`, función pura y segura para el cliente). Desde el paso 1.9 (D-39): `event-allowlist.ts` admite goles, cambios olvidados y la anulación ampliada y exporta `correctionEntries`, y `live-view.ts` añade `corrections` y `canCorrect`. Desde el paso 5.2, `event-store.ts` exporta `MalformedEventLogError` |
| `src/infrastructure/` | Adaptadores: `supabase/`, `local-store/` (IndexedDB), `rfaf/` (solo servidor), `pdf/`, `memory/`, `crypto/` (solo servidor, desde el paso 5.1) |
| `src/infrastructure/crypto/` | `family-tokens.ts` (paso 5.1, D-51; `server-only`): emite el token del enlace de familias con `randomBytes(32)` en base64url y calcula su hash SHA-256 en hexadecimal |
| `src/infrastructure/memory/` | Adaptadores en memoria: el del almacén de eventos (paso 1.3, `in-memory-event-store.ts`; su test ejecuta la suite del contrato) los de acceso y administración (paso 1.5, `in-memory-access.ts`, `in-memory-admin.ts`) el de equipo y plantilla (paso 1.6, `in-memory-team.ts`; su test ejecuta `describeSquadStoreContract`) el de invitados (paso 1.8, `in-memory-guests.ts`) y el de partidos (paso 1.7, `in-memory-matches.ts`, que ejecuta la suite de `match-store.contract.ts`, y `match-fixture.ts`, datos compartidos por las pruebas de los casos de uso) y, desde el paso 5.1, los del enlace de familias (`family-links.ts`, `family-calendar.ts`, `family-tokens.ts` y `family-fixture.ts`) |
| `src/application/team/` | Gestión de equipo y plantilla (paso 1.6, D-36): puertos (`ports.ts`: `TeamStore`, `SquadStore`, `TeamDeps`, `TeamFailure`), `guard.ts` (`asTeamMember`, `asTeamAdmin`), casos de uso `team-settings.ts`, `kits.ts` y `squad.ts`, `presentation.ts` (reexporta los valores del dominio que necesita la interfaz; cierra D-24; desde D.4 incluye `FORMATIONS`, `formationsFor` y `defaultFormationFor` del catálogo de formaciones: la interfaz importa del dominio solo tipos) y `squad-store.contract.ts` (`describeSquadStoreContract`, suite del contrato del almacén) |
| `src/application/importer/` | Puerto del importador (`team-importer.ts`: `TeamImporter`, `ImporterError`, `TeamSourceValidator`, y desde el 3.2 `TeamSourceStore` y `TeamImportStore`), los casos de uso de alta (`team-onboarding.ts`, paso 3.1), de importación (`team-import.ts`, `import-payload.ts`, `source-registration.ts`, paso 3.2) y de refresco (paso 3.3: `source-ref.ts`, `refresh-plan.ts`, `refresh-fingerprint.ts`, `team-refresh.ts`, `source-state-errors.ts`; el puerto añade `TeamSourceState`) |
| `src/application/access/` | Acceso y administración (paso 1.5, D-35): puertos (`ports.ts`, `admin-ports.ts`), `viewer.ts`, `password-policy.ts` (mínimo de 10), `login.ts`, `list-my-teams.ts`, `route-guard.ts` (`decideAccess`), `admin-guard.ts` (`asAdmin`) y los casos de uso `coach-accounts.ts`, `team-admin.ts` y `format-options.ts` |
| `src/infrastructure/supabase/` | Adaptadores de Supabase, todos `server-only`: `env`, `cookie-options`, `server-client`, `viewer`, `team-directory`, `authenticator`, `proxy-session` y los de administración `admin.ts` (único lector de `SUPABASE_SECRET_KEY`), `coach-accounts`, `memberships` y `team-catalog` (que crea el equipo con su primera equipación mediante `create_team`), desde el paso 1.6 `team-store` y `squad-store`, desde el paso 1.7 `match-store` y desde el paso 1.8 `match-event-store` (llama al RPC `append_match_event`) y `match-guest-store`. Desde el paso 5.1, `family-link-store`, `family-calendar-source` (llama al RPC `family_calendar`) y `anon-client` (cliente con la clave publicable, sin cookies ni sesión: el único que actúa como `anon`) |
| `src/composition/` | Raíz de composición (D-23), solo servidor: `index.ts` (fachada para páginas y acciones), `session.ts` (cliente de sesión por petición), `proxy.ts` (renovación de sesión del Proxy) `admin.ts` (cableado de la administración) `team.ts` (cableado de la gestión de equipo y plantilla, paso 1.6; el identificador nuevo sale de `crypto.randomUUID`) y `match.ts` (cableado de los partidos, paso 1.7; único lugar que lee el reloj real; desde el paso 1.8 `liveMatchFor`, `recordLiveEventAs` y `addGuestAs`) (desde el paso 5.2, `teamSeasonStatsFor`) y `family.ts` (enlace de familias, paso 5.1: las acciones del entrenador con el cliente de sesión y `familyCalendarFor` con el cliente `anon`, sin llamar a `cookies()`; también lee el reloj real para separar el calendario) |
| `src/app/admin/equipos/nuevo/rfaf/` | Alta desde la RFAF (paso 3.1, D-45): `page.tsx`, `actions.ts` (vista previa y confirmación), `RfafTeamForm.tsx` y sus pruebas |
| `src/proxy.ts` | Proxy de Next 16: renueva la cookie de sesión y redirige de forma optimista (`matcher`: `/entrar`, `/equipos/:path*`, `/admin/:path*`). La raíz `/` queda fuera: la atiende antes una redirección 307 a `/equipos` definida en `next.config.ts`, que no toca Supabase |
| `src/app/entrar/`, `src/app/equipos/`, `src/app/admin/` | Pantallas de acceso (paso 1.5): inicio y cierre de sesión, mis equipos y la administración del club (entrenadores y equipos). «Mis equipos» ofrece al administrador del club la entrada «Administración» (`/admin/equipos`), decidida en el servidor con la marca `isClubAdmin` de `listMyTeams`; no sustituye a las guardas de `/admin` |
| `src/app/equipos/[teamId]/` | Gestión de equipo y plantilla (paso 1.6, D-36): `page.tsx` (equipo y equipaciones), `formato/` (solo administradores), `plantilla/`, `plantilla/nuevo/` y `plantilla/[playerId]/`, con `actions.ts` (Server Actions), `_messages.ts` (códigos cerrados de `?error=` y `?aviso=` y su texto), `_guard.ts`, `_lib/` y `_components/` (`KitList`, `FormatForm`, `NoKitsPrompt`, `SquadRow`, `SortControl`, `PlayerForm`). Desde el paso 1.7 (D-37), `partidos/`, `partidos/nuevo/` y `partidos/[matchId]/`, con su `actions.ts`, `_lib/` (`match-form`; `kickoff-label` pasó a `src/app/_lib/` en el paso 5.1) y `_components/` (`CalendarSection`, `MatchRow`, `MatchForm`, `ArchivedMatch`). Desde el paso 1.8 (D-38), `partidos/[matchId]/alineacion/` (`LineupEditor`, `GuestForm`, `actions.ts`) y `partidos/[matchId]/directo/` (`LiveConsole`, `actions.ts`, `_components/` con `PeriodControls`, `SubstitutionBar` y `LiveStatus`, y `_lib/` con `substitution-draft`, `substitution-preview`, `use-live-log`, `use-magnet-drag`, `use-now`, `use-wake-lock`, `warning-messages` y `format-clock`). Desde el paso 5.1 (D-51), `familias/` (`page.tsx`, `actions.ts` con `familyLinkAction`, `_lib/family-link-state.ts` y `_components/FamilyLinkPanel.tsx`). Desde el paso 5.2 (D-52), `estadisticas/` (`page.tsx`, `actions.ts` con `setStatsSortAction`, `_lib/sort-preference.ts` y `_components/` con `SeasonStatsTable` y `ScrollRegion`) |
| `src/app/familias/[token]/` | Página pública del enlace de familias (paso 5.1, D-51): `page.tsx` (por petición con `connection()`, metadatos `noindex` y `no-referrer`), `not-found.tsx` (404 único «Enlace no disponible», sin nada de la app) y `_components/FamilyCalendar.tsx` |
| `src/app/_lib/` | Ayudantes de presentación compartidos entre rutas: `kickoff-label.ts` (paso 5.1; antes en `partidos/_lib/`), que usan el calendario del entrenador y el de familias |
| `src/app/` | Rutas y UI (App Router) |
| `src/app/globals.css` | Tokens del sistema de diseño (paso D.2, D-30): `@font-face`, variables CSS de tema claro y oscuro con los nombres de `DESIGN.md`, `@theme inline` para Tailwind, utilidades `type-*` y los estilos de `.pitch`, `.action` y `.magnet` |
| `src/app/_components/<nombre>/` | Componentes base presentacionales (reloj, marcador, imán, fila de jugador, botones, insignia, iconos): reciben datos simples por props, sin reloj, sin dominio y sin RFAF; cada uno con su `*.test.tsx` |
| `src/app/_components/formation/` | Campo por formación (paso D.4, D-44), presentacional y sin cablear en la alineación ni en la consola (pasos 2.3 y 2.4): `FormationPitch` (imanes en los huecos por las coordenadas), `FormationSelect` (selector nativo), `SwapBar` (barra de intercambio), `pitch-layout.ts` (densidad, roles y colocación en un campo estrecho) y `pitch-selection.ts` (reductor de selección del intercambio). Solo importa tipos del dominio; los valores del catálogo llegan por `@/application/team/presentation` |
| `src/app/_components/magnet/` | `Magnet` y `use-magnet-drag.ts` (con su test). El hook, que antes vivía en `directo/_lib/` (paso 1.8), es compartido por la consola en vivo y el campo por formación; admite una regla opcional `accepts(from, onto)` (por defecto, solo banquillo con campo) |
| `src/app/_design/` | Herramientas de contraste: `wcag.ts` (ratio WCAG 2.x), `tokens-css.ts` (lee bloques de `globals.css`) y `contrast-pairs.ts` (lista de pares que comprueba `src/app/globals.contrast.test.ts` en los dos temas) |
| `src/app/muestrario/` | Ruta pública `/muestrario` (`noindex`, datos ficticios) que enseña todos los componentes con selector de tema automático, claro u oscuro; `ThemeScope` pone `data-theme` en un contenedor, sin guardar la elección; desde D.4 incluye `FormationDemo` (campo por formación y gesto de intercambio) |
| `public/fonts/` | Archivo variable alojada en el propio proyecto (`archivo-latin.woff2`, `archivo-latin-ext.woff2`) y su aviso de licencia OFL; `layout.tsx` precarga solo la latina |
| `supabase/config.toml` | Configuración del stack local (Postgres 17, puertos por defecto, registro público desactivado; D-25) |
| `supabase/migrations/` | Migraciones versionadas `<14 dígitos UTC>_<nombre>.sql`: `baseline` (esquema `app_private` y `set_updated_at()`), `auth_teams` (tablas, RLS, esquema `app_rls`, disparador de perfiles) y `admin_directory` (`club_admin_ids()`) y `team_sources` (tabla `team_sources` y función `create_team_with_source`; paso 3.1) y `import_team_from_source` (función de importación de plantilla y calendario; paso 3.2) y `team_squad` (tablas `kits`, `players` y `player_kit_numbers`, sus políticas y cuatro funciones; paso 1.6) y `matches` (tabla `matches` y sus políticas; paso 1.7) y `live_match` (tablas `match_events` y `match_guests`, disparador de solo añadir y la función `append_match_event`; paso 1.8) y `family_links` (tabla `team_family_links` y RPC `family_calendar` para `anon`; paso 5.1) y `family_season` (el mismo RPC con los datos de la temporada, solo de marcador; paso 5.2) |
| `supabase/tests/database/` | Pruebas pgTAP de la base de datos (`pnpm test:db`), una por tema: esquema, aislamiento entre equipos, administrador, `anon`, disparador de perfiles, cuentas desactivadas, directorio de administradores, plantilla (08 a 10), partidos (11 y 12) y enlace de familias (20, paso 5.1, y 21, paso 5.2) |
| `scripts/local-supabase-env.ts` | Convierte `supabase status -o json` en las variables `SUPABASE_*` (la usa el trabajo `e2e` de la CI) |
| `tests/e2e/` | Pruebas E2E con Playwright (proyecto móvil de Chromium y, desde el paso 3.1, el proyecto `rfaf-unconfigured` con `rfaf-onboarding.spec.ts` contra un segundo servidor en el puerto 3101); `auth.spec.ts`, `admin.spec.ts`, `team-management.spec.ts` y `match-calendar.spec.ts` y `live-match.spec.ts` (paso 1.8) usan la pila local de Supabase y cuentas ficticias que crea `support/global-setup.ts` |
| `tests/architecture/` | Pruebas de las reglas de capas (ejecutan ESLint sobre código de ejemplo en memoria), de las fronteras de servidor (`server-boundaries.test.ts`) de que solo un módulo lee la clave secreta (`secret-key.test.ts`) y de que el dominio y la aplicación de partidos no dependan del importador ni el dominio lea el reloj (`match-source-independence.test.ts`, paso 1.7) y de que la traza de la RFAF quede fuera del dominio y la aplicación y el adaptador no escriba en la consola (`rfaf-trace-boundaries.test.ts`, paso 3.4) |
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
| `src/application/access/` | Además de lo anterior, `@/application/importer` (paso 3.1: el importador depende de `access`, nunca al revés) |
| `src/infrastructure/` | `react`, `react-dom`, `@/app`, rutas con `../` (`next/*` se permite: los adaptadores de servidor usarán `next/headers`); `jspdf` y `jspdf-autotable` fuera de `pdf/`, y dentro de `pdf/` solo como `import type` |
| `src/app/` y `src/proxy.ts` | `@/infrastructure` salvo la entrada pública `@/infrastructure/pdf` (paso 1.10), `jspdf` y `jspdf-autotable`, rutas con `../`; de `@/domain` solo `import type` (usan `@/composition`) |
| `src/app/_local-store/` | Como `src/app/`, y además la entrada `@/infrastructure/local-store` solo como `import type` (paso 4.2, D-49); `dexie` y el resto de adaptadores, nunca |
| `src/composition/` | `react`, `react-dom`, SDK de almacenamiento, `@/app`, rutas con `../` |

Excepción acotada: los tests de `src/application/**` (`*.test.ts`) pueden importar `@/infrastructure/memory` para probar los casos de uso con el adaptador en memoria; cualquier otro adaptador sigue prohibido, y el código de aplicación que no es un test nunca importa infraestructura. `tests/architecture/layer-boundaries.test.ts` cubre estos casos.

`src/app/` no puede importar `@/infrastructure` (salvo la excepción del informe PDF, más abajo): los adaptadores se ensamblan en la raíz de composición, `src/composition/` (D-23). Solo la importan `src/app/` y `src/proxy.ts`; dominio, aplicación e infraestructura la tienen prohibida. Además, ESLint prohíbe `getSession()` en todo `src/` (en el servidor no es de fiar: se usa `getClaims()` o `getUser()`), y una prueba de arquitectura vigila que ningún código use variables `NEXT_PUBLIC_SUPABASE*` y que la aplicación no importe `@supabase`.

**Excepción del informe PDF (paso 1.10, D-40).** El informe se genera en el navegador, donde no llega la composición (es solo de servidor), así que `src/app/` puede importar `@/infrastructure/pdf`, y únicamente esa entrada pública: una expresión regular `^@/infrastructure(?!/pdf$)` sigue prohibiendo cualquier otro adaptador y los archivos internos (`@/infrastructure/pdf/render-minutes-report`). `jspdf` y `jspdf-autotable` están prohibidos en todo `src/` salvo dentro de `src/infrastructure/pdf/`, y allí solo como `import type`: `no-restricted-imports` no mira `import()`, así que obligar a que el código de la librería entre únicamente por importación dinámica es lo que la mantiene fuera del paquete inicial. Dominio y aplicación siguen sin poder importar `@/infrastructure/pdf`. Las pruebas de `tests/architecture/layer-boundaries.test.ts` cubren los casos permitidos y prohibidos.

**Excepción del almacén local (paso 4.2, D-49).** `src/app/_local-store/` es la única carpeta de `src/app/` que nombra el adaptador de IndexedDB, y solo su entrada pública `@/infrastructure/local-store`: como tipo (`import type`) o con `import()`. Una importación de valor está prohibida (mensaje: cárgalo con `import()`), igual que sus archivos internos, `dexie`, cualquier otro adaptador y la librería del PDF; del dominio, solo tipos. Como `no-restricted-imports` no mira `import()`, `tests/architecture/local-store-boundaries.test.ts` escanea `src/` y exige que ningún archivo fuera de esa carpeta y del propio adaptador contenga el nombre del adaptador. ESLint informa del primer patrón que coincide, así que la entrada exacta va antes que la expresión que prohíbe el resto.

## Equipo y formato de partido (paso 1.1)

Todo el código vive en `src/domain/team/` y se usa solo a través de `@/domain/team`.

1. El administrador elige un preset (`getFormatPreset`) o escribe un formato y llama a `createTeam({ id, name, format, kits })`. El formato y las equipaciones (al menos una) son obligatorios: no hay valor por defecto.
2. `createTeam`, `renameTeam` y `changeTeamFormat` devuelven `Result<Team, FieldError[]>`: o el equipo nuevo o todos los errores de campo. Nunca lanzan ni modifican sus argumentos.
3. Para un partido, `resolveMatchFormat(team.format, cambios?)` combina los cambios puntuales con el formato del equipo, valida el resultado con `validateMatchFormat` y devuelve una instantánea congelada. El paso 1.7 la guarda con el partido, así que editar el equipo después no cambia partidos ya creados.

## Jugadores, dorsales e invitados (paso 1.2)

El código vive en `src/domain/player/` (se usa a través de `@/domain/player`) y en `src/domain/team/kit.ts`. La dependencia va en un solo sentido: `player` importa de `team` y de `shared`; `team` no conoce a los jugadores.

1. El equipo guarda sus equipaciones (`Team.kits`: al menos una activa, sin máximo, con `id` y nombre únicos). `addKit`, `renameKit` y `archiveKit` (antes `removeKit`, paso 1.6) devuelven un equipo nuevo; `Team.kits` son solo las activas.
2. `createPlayer(team, { id, name, shirtNumbers? })` toma el `teamId` del equipo y valida cada dorsal (entero de 1 a 99, opcional) contra las equipaciones del equipo. Los dorsales son un `Record` de id de equipación a número; una clave ausente significa «sin dorsal». No se comprueba que sean únicos.
3. `setShirtNumber` y `clearShirtNumber` reciben el equipo y rechazan a un jugador de otro equipo (`teamId` / `mismatch`).
4. Archivar una equipación (`archiveKit`) no toca los dorsales: la poda del paso 1.2 (`removeKitAndPrune`, `pruneKitNumbers`) desapareció en el paso 1.6 (D-32 enmendada, D-36). Los dorsales de una equipación archivada se conservan, ocultos.
4b. Desde el paso 1.6 el jugador puede tener una posición opcional (`GK`, `DEF`, `MID` o `FWD`; `setPosition` la cambia o la quita) y existen funciones puras de orden: `sortSquad` (posición, posición inversa, dorsal de una equipación o manual; sin posición o sin dorsal al final), `moveInOrder` (intercambia con el vecino) y `numberClashes` (otros jugadores con el mismo dorsal en una equipación, solo para avisar).
5. El invitado (`GuestPlayer`) es otro tipo: lleva `matchId` y un dorsal opcional sin equipación, no tiene equipo ni origen, y ninguna operación cambia su `matchId`. `MatchId` es un alias de `string`; desde el paso 1.7 vive en `src/domain/match/match.ts` y `guest.ts` lo importa con `import type` (sin ciclo entre los puntos de entrada).
6. Todas las operaciones devuelven `Result` con todos los errores de campo y no modifican sus argumentos. Los errores por equipación llevan `kitId` y los de `createTeam` sobre equipaciones llevan `index`.

## Formaciones (paso 2.1)

El código vive en `src/domain/formation/` y se usa solo a través de `@/domain/formation`. Importa de `player` (`Position`, `POSITIONS`) y de `shared`; `player` y `team` no conocen las formaciones.

1. `FORMATIONS` es un catálogo plano, congelado a fondo (`deepFreeze`), con 17 formaciones en un orden fijo: F7 (4), F8 (4) y F11 (9). Cada una lleva `id`, `name` (por ejemplo `4-2-3-1`), `playersOnField` y sus `slots` (`id`, `role`, `x`, `y`). Se construye una vez al cargar el módulo con un constructor interno a partir de las filas de cada formación.
2. `formationsFor(n)` devuelve las del formato de `n` jugadores en el campo (vacío si no hay ninguna, sin lanzar) y `defaultFormationFor(n)` la primera de ellas o `undefined`. No hay lectura por id todavía: la añade el paso que guarde formaciones.
3. Los ids son estables y solo se añaden: `f{jugadores}-{líneas}` para la formación y `gk`, `def-N`, `mid-N`, `fwd-N` para el hueco, únicos solo dentro de su formación. Quien los guarde persistirá el par (formación, hueco). Las coordenadas (`x` de izquierda a derecha, `y = 1` junto a la portería propia, ambas en [0, 1]) no son contrato y D.4 puede ajustarlas.
4. `validateFormation(formación, jugadoresEnElCampo)` devuelve `Result<Formation, FieldError[]>` con todos los errores: número de huecos, un único portero, roles válidos, ids de hueco únicos y coordenadas finitas en [0, 1]. Los errores por hueco llevan `index`.
5. `suggestedSlots(formación, posición?, ocupados?)` es pura y nunca rechaza: devuelve los huecos libres del rol de la posición del jugador o, si no queda ninguno (o no hay posición), todos los libres (D-08).

## Equipos, equipaciones y plantilla (paso 1.6)

Decisión: D-36 (y D-08, D-24, D-32 enmendadas). Capa de aplicación en `src/application/team/`, adaptadores en `src/infrastructure/supabase/{team-store,squad-store}.ts` y `src/infrastructure/memory/in-memory-team.ts`, cableado en `src/composition/team.ts`, pantallas en `src/app/equipos/[teamId]/`.

**Datos (migración `20261211090000_team_squad.sql`, aditiva; RLS activa en las tres tablas).** `kits` (id, equipo, nombre, `archived_at`), `players` (id, equipo, nombre, posición opcional, `sort_order`, `archived_at`) y `player_kit_numbers` (equipo, jugador, equipación, dorsal de 1 a 99). Claves compuestas `(team_id, id)` impiden que un dorsal apunte a otro equipo. Nombre de equipación activa único por equipo sin distinguir mayúsculas (índice parcial). Ni equipaciones ni jugadores tienen `DELETE`: se archivan.

| Tabla | Entrenador miembro del equipo | Administrador del club |
|---|---|---|
| `kits`, `players` | Lee, inserta y actualiza (por columna) las de su equipo | Lo mismo en todos los equipos |
| `player_kit_numbers` | Lo mismo y además puede borrar un dorsal | Lo mismo en todos los equipos |
| `teams` (nombre, formato y reglas) | Solo lectura | Lee y actualiza |

Un entrenador que no es miembro no ve ninguna fila. `anon` no tiene permisos.

**Funciones (`security invoker`, solo `authenticated`; RLS sigue aplicándose).** `create_team(nombre, formato, equipación)` crea el equipo con su primera equipación en una transacción; `save_player(equipo, jugador, nombre, posición, dorsales)` inserta o actualiza y reemplaza los dorsales (rechaza equipaciones archivadas o de otro equipo; un jugador nuevo va al final); `reorder_players(equipo, ids)` reescribe el orden 0..n-1; `archive_kit(equipo, equipación)` se niega a archivar la última activa. Restaurar un jugador o una equipación es poner `archived_at` a nulo con el permiso por columna; un nombre de equipación repetido da `23505`, que el adaptador traduce a `duplicate`.

**Flujo de una pantalla.** Formulario de componente de servidor → Server Action (`actions.ts`) → `@/composition` (un cliente de sesión por petición) → caso de uso (`asTeamMember` o `asTeamAdmin`, dominio) → almacén de Supabase → redirección con `?aviso=` o `?error=` (un código de una lista cerrada, `_messages.ts`) → la página se vuelve a pintar. `asTeamMember` responde `not-found` igual para un equipo que no existe y para uno que RLS oculta, para que no se puedan enumerar identificadores. Un error del adaptador se convierte en `unavailable` sin su texto.

**Rutas.**

| Ruta | Quién | Qué |
|---|---|---|
| `/equipos/[teamId]` | Miembro o administrador | Equipo, equipaciones (renombrar, archivar con confirmación en la URL, añadir), «Archivados» con «Recuperar» y aviso si no hay equipaciones |
| `/equipos/[teamId]/formato` | Solo administrador (un entrenador vuelve al equipo con `?error=sin-permiso`) | Nombre, formato y reglas de cambios, con la nota «Los partidos ya creados conservan el formato con el que se crearon.» |
| `/equipos/[teamId]/plantilla` | Miembro o administrador | Plantilla con orden, «Subir» y «Bajar» (solo en orden manual), dorsal repetido, «Archivados» con «Recuperar» |
| `/equipos/[teamId]/plantilla/nuevo` | Miembro o administrador | Añadir jugador: nombre, posición opcional y un dorsal por equipación |
| `/equipos/[teamId]/plantilla/[playerId]` | Miembro o administrador | Editar o archivar un jugador |

**Orden recordado.** La cookie `squad-sort` (`HttpOnly`, `SameSite=Lax`, `Secure` en producción, un año) la escribe `setSortAction` y la lee el servidor (`readSortPreference`); `?orden=` manda sobre ella. No hay nada en la cuenta ni en la base de datos. En Next 16 `cookies()` es asíncrona y solo se escribe en una Server Action o un Route Handler, nunca al pintar un componente de servidor.

**Pruebas.** Suite de contrato `describeSquadStoreContract` sobre el adaptador en memoria; cliente falso para el mapeo del adaptador de Supabase; pgTAP `08_squad_schema`, `09_squad_rls` y `10_squad_rpc` para restricciones, RLS y funciones; e2e `tests/e2e/team-management.spec.ts` (flujo completo del entrenador, tamaño de los objetivos y desbordamiento en 390 y 1440 px, claro y oscuro).

## Partidos y calendario (paso 1.7)

Decisión: D-37. Dominio en `src/domain/match/{match,calendar}.ts`, aplicación en `src/application/match/`, adaptadores en `src/infrastructure/supabase/match-store.ts` y `src/infrastructure/memory/in-memory-matches.ts`, cableado en `src/composition/match.ts`, pantallas en `src/app/equipos/[teamId]/partidos/`.

**Dominio.** `Match` (`id`, `teamId`, `opponent`, `isHome`, `kitId` o nulo, `date` como `LocalDate`, `kickoffAt` en milisegundos o nulo, `round`, `competition` y `format`, la instantánea de `resolveMatchFormat`). `createMatch` valida y congela; `splitCalendar(partidos, hoy)` separa «Próximos» (fecha ascendente, con hora antes que sin hora) y «Jugados» (descendente) comparando con un `hoy` que recibe como dato. El dominio no lee relojes ni conoce el archivo: el archivo es ciclo de vida de persistencia (como en D-36).

**Aplicación.** `madrid-time.ts` convierte entre hora de Madrid e instantes con `Intl` (rechaza la hora inexistente del cambio de primavera con `nonexistent-time`; la ambigua de otoño toma la primera aparición). Los casos de uso reciben `MatchDeps` (`TeamGuardDeps` más `matches: MatchStore`, `newId` y `clock: Clock`), pasan por `asTeamMember` y devuelven `TeamResult`. `listCalendar` obtiene el día de Madrid desde `clock.now()` y llama a `splitCalendar`; `saveMatch` crea (sin `matchId`) o edita, convierte la hora, aplica los cambios de formato sobre el del equipo (al crear) o sobre la instantánea del partido (al editar) y exige una equipación activa o la que ya tenía el partido; `archiveMatch` y `restoreMatch` cambian el ciclo de vida. `MatchStore.find` devuelve `{ match, archived }`; editar un partido archivado responde `not-found`.

**Datos (migración `20261212090000_matches.sql`, aditiva; RLS activa).** `matches` (id, equipo, `opponent`, `is_home`, `kit_id` nulo con clave foránea compuesta `(team_id, kit_id)` hacia `kits`, `match_date`, `kickoff_at` nulo, `round` de 1 a 99, `competition`, `format jsonb`, `archived_at` y marcas de tiempo con `set_updated_at`). Comprobación `(kickoff_at at time zone 'Europe/Madrid')::date = match_date`, `unique (team_id, id)` e índice parcial `(team_id, match_date)` de los activos. Políticas de lectura, inserción y actualización para `app_rls.is_club_admin() or app_rls.is_team_member(team_id)`; `update` solo por columna (`opponent`, `is_home`, `kit_id`, `match_date`, `kickoff_at`, `round`, `competition`, `format`, `archived_at`), así que un partido no cambia de equipo. Nadie tiene `DELETE`. Archivar envía `now` y la base de datos pone su hora.

**Rutas.**

| Ruta | Quién | Qué |
|---|---|---|
| `/equipos/[teamId]/partidos` | Miembro o administrador | Calendario con «Próximos» y «Jugados» (siempre, con estado vacío) y «Archivados» con «Ver» y «Recuperar» (solo si hay alguno) |
| `/equipos/[teamId]/partidos/nuevo` | Miembro o administrador | Crear partido: rival, local o visitante, fecha, hora opcional, equipación, jornada, competición y formato de este partido |
| `/equipos/[teamId]/partidos/[matchId]` | Miembro o administrador | Editar o archivar; si está archivado, solo lectura con «Recuperar partido» |

El flujo de una pantalla es el del paso 1.6 (formulario de servidor, Server Action, `@/composition`, caso de uso, redirección con `?aviso=` o `?error=`). La página del equipo enlaza a «Partidos».

**Pruebas.** Suite de contrato del almacén de partidos sobre el adaptador en memoria; cliente falso para el adaptador de Supabase; pgTAP `11_matches_schema` y `12_matches_rls`; tablas de los cambios de hora de 2026 en `madrid-time.test.ts`; e2e `tests/e2e/match-calendar.spec.ts`.

## Motor de eventos del partido (paso 1.3)

Dominio en `src/domain/match/` (se usa a través de `@/domain/match`), puerto y caso de uso en `src/application/match/` y adaptador en `src/infrastructure/memory/`. Decisión: D-33.

**Eventos.** Unión cerrada `MatchEvent` (`lineup-set`, `bench-player-added`, `bench-player-removed`, `period-started`, `clock-paused`, `clock-resumed`, `period-ended`, `substitution`, `void` y, desde el paso 1.4, `goal-scored` y `opponent-goal-scored`; desde el paso 1.9, `late-substitution`; desde el paso 2.4, `formation-changed`, `positions-swapped` y `player-moved`). Cada evento lleva un `id` opaco generado por quien lo crea y un instante `at` en milisegundos (entero seguro); el almacén le asigna un `sequence` por partido, empezando en 1. Todo `switch` sobre `type` termina en `assertNever`, así que añadir un miembro (como hizo el paso 1.9 con el cambio olvidado) hace que el compilador señale cada reductor. Desde el paso 2.3 (D-43, D-44), `lineup-set` lleva `starters` y `bench` y, opcionalmente, la pareja `formationId` y `slots` (`{slotId, playerId}[]`, tipo `LineupSlot` de `src/domain/formation/`): los dos campos van juntos o ninguno, `starters` sigue diciendo quién juega y, con la pareja, los huecos cubren exactamente a los titulares. Un `lineup-set` sin la pareja es una alineación antigua y se lee igual. Planificado en el paso 2.4: los eventos de cambio de formación e intercambio de posiciones. Ninguno afecta a minutos ni marcador (el pliegue ignora la pareja).

**Proyección.** `projectMatch(log, formato, now)` es una función pura y total sobre un registro estructuralmente válido:

1. `validateLog`: ids no vacíos y únicos, instantes enteros. Es lo único que puede devolver errores, junto con un `now` que no sea entero.
2. `resolveVoids`: ordena en el orden canónico (`at` ascendente, empates por `sequence`) y resuelve las anulaciones por `sequence` descendente. Un evento está activo si ninguna anulación activa lo apunta, así que anular una anulación lo reactiva. Una anulación sin destino, sobre un tipo no anulable, sobre un `sequence` mayor o que cambiaría un fin de periodo ya seguido de otro inicio se ignora con el aviso `void-ignored`. Un `period-ended` anulado se convierte en un marcador interno `period-reopened`.
3. `foldMatch`, en dos pasadas desde el paso 1.9 (D-39). La primera recorre solo los eventos de reloj (`period-started`, `clock-paused`, `clock-resumed`, `period-ended`, `period-reopened`), con la misma lógica de avance, y guarda por periodo los tramos en marcha (`{ period, from, to }`) y el instante y `sequence` de su inicio; sus avisos se descartan. La segunda mezcla los eventos con minuto manual válido (cambios olvidados y goles con `minute`) en su instante del tiempo jugado, según `placeManualMinute`, y pliega todo en ese orden: avanza el reloj hasta cada evento y luego lo aplica. Todo se calcula en milisegundos enteros y los segundos se truncan una vez, al final. `now` solo cierra el tramo en marcha de un periodo abierto: un registro cerrado da el mismo resultado con cualquier `now`.
   **Colocación del minuto manual (`placeManualMinute`).** El minuto `m` del periodo `p` es el desplazamiento `(m - 1) × 60 s` sobre los tramos en marcha de ese periodo (las pausas no cuentan). Resultado: instante **exacto** si cabe en lo jugado (desplazamiento 0 = inicio del periodo), **ajustado** al final del último tramo si lo supera (en un periodo abierto, hasta `now`) o **inerte** si el periodo supera `format.periods` o no ha empezado nunca. Un evento inerte no cambia el estado y se hace efectivo cuando el periodo se juega. Orden de la mezcla: instante colocado, el mayor entre su `sequence` y el de inicio de su periodo, los no colocados antes que los colocados y `sequence`. Como los eventos se aplican en su instante real, los cambios en vivo posteriores se reevalúan sobre la cadena correcta y los minutos de cada jugador se recalculan solos.
4. `deepFreeze` del resultado: reloj, periodos, convocados, jugadores en el campo, segundos y tramos (`{ in, out | null }`) por jugador, y `warnings`.

**Errores y avisos.** `checkAppend(log, evento, formato)` (el formato congelado del partido, D-37; `recordMatchEvent` y `recordLiveEventAction` lo pasan) rechaza al añadir lo imposible, con errores de campo (`FieldError`): id vacío o repetido, instante no entero, ids de jugador vacíos o repetidos, `targetId` vacío, anulación de un id desconocido (`unknown-event`) o de un evento no anulable (`not-voidable`), deshacer un fin de periodo cuando ya empezó el siguiente (`next-period-started`) y una alineación después del primer inicio. Para un `lineup-set` nuevo añade: más titulares que `playersOnField` (`starters/out-of-range`, con o sin formación; las alineaciones ya guardadas no se revalidan), media pareja (`formationId` o `slots`, `required`), una formación que no está entre las del formato (`formationId/unknown-formation`), un hueco inexistente (`slots.slotId/unknown-slot`), huecos o jugadores repetidos (`duplicate`) y huecos que no coinciden con los titulares (`slots/mismatch`). `parseMatchEvent` rechaza antes la media pareja y las entradas mal formadas. La proyección nunca falla por eso: lo que ya esté guardado y no cumpla una regla se ignora o se aplica con un aviso (`reentry`, `max-substitutions`, `out-not-on-field`, `in-already-on-field`, `in-not-called-up`, `bench-player-on-field`, `too-many-on-field`, `starters-count`, `lineup-after-start`, `period-state`, `period-over-duration`, `period-count`, `void-ignored`). Un registro de solo añadir no debe quedar inservible porque un evento tardío, con un instante anterior, rompa una regla con retraso. Los avisos de las reglas de cambios nunca bloquean (D-10).

**Puerto.** `MatchEventStore` solo tiene `append(matchId, evento)` y `list(matchId)`: no hay actualizar ni borrar, y una corrección es un evento nuevo (D-11). `append` es idempotente por id (D-12): el mismo id con el mismo contenido devuelve el registro ya guardado sin duplicarlo ni cambiar su `sequence`; el mismo id con otro contenido es un error de valor `duplicate`, nunca una excepción. `list` devuelve copias en orden de `sequence` y los partidos están aislados. `describeEventStoreContract` (en `src/application/match`) es la suite que debe pasar cada adaptador: hoy el de memoria y en la Fase 4 los de Supabase e IndexedDB.

**Recolocación.** `remapToFormation(formación, jugadores)` (dominio puro, `src/domain/formation/remap.ts`) reparte a los jugadores, cada uno con una pista de rol opcional, en los huecos de una formación: el portero a su hueco, después por rol y por orden de hueco, y el resto por orden de hueco; entre formaciones del mismo número de jugadores es total y devuelve `unplaced` solo si hay más jugadores que huecos. La usan el editor (cambio de formación y colocación de una alineación antigua) y la usará el paso 2.4. `findFormation(id, jugadores)` busca una formación del catálogo para un formato.

**Editor de alineación.** `alineacion/_lib/lineup-board.ts` es el modelo puro del editor (formación, huecos y banquillo; «No viene» son los candidatos que faltan) y `toLineupBody` es el único sitio que ordena el evento (titulares en el orden de la plantilla, huecos en el orden de la formación). La consola ve la formación en `LiveView.formation` (desde el paso 2.4; antes `lineupFormation`) y, antes del inicio, la dibuja como un campo de solo lectura.

**Caso de uso.** `recordMatchEvent(almacén, matchId, evento, formato)` lista el registro, devuelve el registro existente si llega el mismo evento otra vez (un reintento no es un duplicado), pasa `checkAppend` y solo entonces llama a `append`. Un evento rechazado no se guarda.

**Capas.** El adaptador en memoria vive en `src/infrastructure/memory/` y no en `application` porque los adaptadores son infraestructura y la aplicación no puede importarla; el puerto y su contrato viven con la aplicación.

### Táctica en directo (paso 2.4)

Decisiones: D-43 y D-44 (Nota del paso 2.4). Todo vive en las capas existentes y no hay migración: los eventos se guardan como jsonb en `match_events`.

- **Eventos.** `MatchEvent` gana `formation-changed` (`formationId`, `slots`), `positions-swapped` (`firstPlayerId`, `secondPlayerId`) y `player-moved` (`playerId`, `slotId`). Los tres están en `VOIDABLE_TYPES` y `CORRECTABLE_TYPES`, de modo que se anulan y recuperan como el resto de correcciones. `MATCH_EVENT_TYPES` (en `events.ts`, verificada con `satisfies Record`) es la lista única de tipos que usan `parseMatchEvent` y `resolveVoids`.
- **`checkAppend`.** Rechaza una formación que no es del formato congelado (`formationsFor(N)`), huecos mal formados (helper común con `lineup-set`), dos ids de jugador iguales en un intercambio, un hueco desconocido (`slotId`, `unknown-slot`) y cualquier evento táctico antes del primer inicio (`match-not-started`). Los eventos guardados nunca se revalidan.
- **Disposición de huecos (`src/domain/match/slots.ts`).** Funciones puras: `layoutFromLineup` (pareja de `lineup-set`; `null` si no hay pareja o la formación es desconocida), `substituteInLayout` (el que entra ocupa el hueco del que sale), `reconcileLayout` y `applyTactic`. La disposición **no se guarda**: la deriva la segunda pasada del pliegue (`foldMatch`) en orden canónico y la devuelve en `FoldResult.layout`. Un evento táctico que no encaja se ignora con el aviso `tactic-ignored { reason }` (`not-started`, `no-layout`, `unknown-formation`, `slots-mismatch`, `not-on-field`, `slot-unavailable`); anular un evento previo recalcula todo. Una alineación antigua sin pareja tiene disposición `null`: `formation-changed` se aplica igualmente (materialización) y los demás eventos tácticos se ignoran con `no-layout`.
- **Invariancia.** Los eventos tácticos no tocan el reloj, los tramos ni el marcador: los minutos y el marcador son idénticos con o sin ellos. Una instantánea de regresión (`fold-golden.test.ts`, capturada antes de tocar `fold.ts`) protege los registros de los pasos 1.8, 1.9 y 2.3.
- **Titulares efectivos.** Un `substitution` antes del primer inicio (el campo de solo lectura del 2.3) edita `state.starters`, sin tramo ni jugador en el campo y sin el aviso `out-not-on-field`; no cuenta para el límite de cambios. `FoldResult` devuelve los titulares efectivos y la consola los usa como campo antes del inicio.
- **Recolocación.** `remapLayout(anterior, huecos, siguiente)` en `src/domain/formation/remap.ts`: portero a su hueco, después por el rol del hueco que dejan y por orden de hueco, total y sin mutar. `alineacion/_lib/lineup-board.ts` delega en él y `@/application/team/presentation` lo reexporta para `src/app` (que no importa valores de `@/domain`).
- **Tolerancia a tipos desconocidos.** `resolveVoids` salta los tipos que no están en `MATCH_EVENT_TYPES` con el aviso `unknown-event-ignored` (el pliegue sigue siendo total, D-33). Una reversión solo de código no basta con eventos tácticos guardados: ver la purga SQL del registro de desviaciones de `docs/ROADMAP.md`.
- **Aplicación y consola.** `parseMatchEvent`, `event-allowlist.ts` y `participants.ts` (nombra a todos los implicados) admiten los tres tipos. `buildLiveView` añade `view.formation` (`formationId`, `slots`, `derived`; derivada de la formación por defecto del formato si no hay disposición), `LiveRosterEntry.position` y, en `CorrectionEntry`, `formationName` y `slotRole`; `LiveView.lineupFormation` desaparece. Los eventos tácticos solo aparecen en la lista de correcciones, no en el feed. En `directo/_lib/`, `live-tactics.ts` decide los destinos válidos del arrastre y construye los cuerpos de evento, y `pitch-selection` sustituye al borrador de cambio (se elimina `substitution-draft.ts`); `_components/FormationChangeBar.tsx` confirma el cambio de formación. El informe de minutos y el PDF no cambian con ni sin eventos tácticos.
- **Pruebas.** Unitarias por módulo, la suite de contrato del almacén con los tres tipos (ida y vuelta jsonb y reintento idempotente) y `tests/e2e/live-tactics.spec.ts`.

### Goles y marcador (paso 1.4)

Decisión: D-34. El marcador y la lista de goles se derivan de los eventos; nunca se guardan.

- **Unión.** `goal-scored` (gol de nuestro equipo: `scorer` o `opponentOwnGoal: true`, exactamente uno) y `opponent-goal-scored` (gol en contra, sin goleador). Ambos llevan un `minute?: { period, minute }` manual opcional y son anulables (`VOIDABLE_TYPES`).
- **Proyección.** `projectMatch` añade `score: { own, opponent }` y `goals: GoalEntry[]` (`{ eventId, side, scorer, opponentOwnGoal, period, minute, minuteSource }`, en orden canónico). Los goles se registran en la misma pasada del pliegue (`recordGoal`): primero avanza el reloj hasta el instante del gol, y de ahí salen el periodo y el minuto (`floor(msDelPeriodo / 60000) + 1`, sin tope). El minuto manual válido manda. El marcador se cuenta desde `goals` en `summarize`. Un gol anulado no aparece ni avisa.
- **Errores al añadir (`checkAppend`).** `scorer/required`, `opponentOwnGoal/mutually-exclusive`, `opponentOwnGoal/not-boolean`, `minute/required`, `minute.period` y `minute.minute` con `not-integer` u `out-of-range` (`min: 1`), y `at/match-not-started` si no hay un `period-started` guardado en el mismo instante o antes. La forma se valida con `checkGoal` (en `goals.ts`), la misma definición que usa el pliegue.
- **Avisos al proyectar.** `clock-not-running`, `scorer-not-on-field`, `manual-minute-period` (`{ period, currentPeriod, max }`), `manual-minute-ignored`, `goal-before-start` y `goal-ignored`. Un gol guardado antes del primer inicio o con la atribución rota se ignora (un solo aviso); un `minute` manual mal formado no lo ignora: se usa el minuto calculado. La proyección sigue siendo total (D-33).
- **Goles con minuto manual (paso 1.9, D-34 enmendada).** Un gol con `minute` válido se coloca con `placeManualMinute` y se evalúa en ese instante: no emite `clock-not-running`, el goleador se comprueba con quienes estaban en el campo en ese minuto, un minuto que supera lo jugado se ajusta sin aviso y un periodo inerte deja el gol en su posición de registro con `manual-minute-period` (cuenta, sin comprobar al goleador). `GoalEntry` conserva el periodo y el minuto escritos y `goals` sale en orden de partido (el informe del paso 1.10 lo lee así). Un gol en vivo, sin minuto, se pliega como siempre.
- **Límite.** El dominio no comprueba que el goleador sea del equipo o un invitado del partido: lo hace la aplicación (`participants.ts`, paso 1.8, D-38), que usa el paso 1.9 con los botones de gol (D-39).

## Partido en vivo (paso 1.8)

Decisión: D-38. El motor es el del paso 1.3; el partido es una secuencia de eventos que solo se añaden (D-11).

1. El entrenador fija la convocatoria en `alineacion` (titulares, banquillo e invitados creados allí) y se guarda como un evento `lineup-set`.
2. Inicio, pausa, reanudación y fin de periodo se guardan como eventos con su instante (generado en el cliente al pulsar).
3. El reloj se calcula a partir de esos instantes en el cliente (`buildLiveView` con un `now` de `useNow`), así que sobrevive a recargas y al bloqueo de pantalla; un wake lock (`use-wake-lock`) intenta mantener la pantalla encendida, sin que la corrección dependa de él.
4. Cambios, goles (desde el paso 1.9) y deshacer el fin de periodo son eventos. Una corrección es otro evento, nunca una edición.
5. El dominio convierte los eventos en minutos por jugador y marcador. Las reglas de cambios generan avisos, no bloqueos (D-10).
6. El informe PDF se genera en el cliente a partir de los mismos datos derivados (D-14); ver «Informe de minutos» más abajo.

**Flujo de un evento.**

    toque -> evento { id, at } -> useLiveLog (muestra el registro + evento)
      [hasta el paso 4.2; desde entonces la consola registra en local, ver «Almacén local de eventos»]
      -> recordLiveEventAction (directo/actions.ts, una acción por evento)
      -> @/composition recordLiveEventAs
      -> recordLiveEvent: miembro, partido activo, formato (parse-event), reintento idempotente,
         lista de eventos (event-allowlist), participantes, checkAppend
      -> MatchEventStore.append -> RPC append_match_event -> list -> { ok: true, log }
    useNow -> buildLiveView(log, formato congelado, plantilla + invitados, now) -> LiveConsole

**Goles y correcciones (paso 1.9).** Decisión: D-39. Sin tablas ni migración nuevas: `append_match_event` guarda los tipos nuevos. La lista de `event-allowlist.ts` admite `goal-scored`, `opponent-goal-scored` y `late-substitution`; una anulación se admite si su destino es el último fin de periodo deshacible, un evento efectivo de `CORRECTABLE_TYPES` o una anulación activa de uno de ellos (recuperar; si no, `undo-not-allowed`). Goles, cambios olvidados y anulaciones se admiten también después del final implícito mientras el partido no esté archivado; en la consola, el reloj y los cambios en vivo quedan desactivados tras el final, pero el servidor los sigue admitiendo. El goleador pasa por `participants.ts` (jugador del equipo o invitado del partido; la propia puerta del rival no lleva goleador).

    toque en «Gol nuestro» -> ScorerPicker -> goal-scored { scorer | opponentOwnGoal } (sin minuto)
    toque en «Gol del rival» -> opponent-goal-scored (sin minuto)
    «Correcciones» -> formulario (periodo, minuto) -> previewEvent (avisos de un evento hipotético)
      -> barra de confirmación -> late-substitution | goal-scored con minuto manual
    «Anular» / «Recuperar» -> void de CorrectionList (destino: el evento, o la anulación activa)

`buildLiveView` añade `corrections` (`CorrectionEntry[]`: `eventId`, tipo, jugadores, minuto, `voided` y `voidTargetId`), `canCorrect` y `LiveRosterEntry.guest`. `previewEvent` (`directo/_lib/substitution-preview.ts`) generaliza la vista previa de los avisos a cambios en vivo, cambios olvidados y goles. Hasta el paso 4.2 las correcciones solo se hacían en línea, como el resto de la consola (D-38); desde el 4.2 se guardan en el dispositivo como cualquier otro evento (D-49).

**Datos (migración `20261213090000_live_match.sql`, aditiva; RLS activa).** `match_events` (`match_id`, `team_id`, `event_id`, `sequence`, `at`, `event jsonb`, `recorded_at`; clave `(match_id, event_id)`, `unique (match_id, sequence)`, clave foránea `(team_id, match_id)` y comprobación `event->>'id' = event_id`) y `match_guests` (`id`, `team_id`, `match_id`, `name`, `shirt_number`). Ambas con permisos `select` e `insert` y políticas para `app_rls.is_club_admin() or app_rls.is_team_member(team_id)`; nadie tiene `UPDATE` ni `DELETE`, y un disparador rechaza la edición y el borrado directo de `match_events`. `append_match_event(p_match_id, p_event)` es `security invoker`: bloquea el partido, asigna el siguiente `sequence` e inserta con `on conflict do nothing`, devolviendo la fila existente si el id ya estaba. El guardián de RLS (`rls-guard`) cubre las dos tablas.

**Rutas.**

| Ruta | Quién | Qué |
|---|---|---|
| `/equipos/[teamId]/partidos/[matchId]/alineacion` | Miembro o administrador | Convocatoria, titulares e invitados (solo antes del primer inicio; después redirige a `directo`) |
| `/equipos/[teamId]/partidos/[matchId]/directo` | Miembro o administrador | Consola en vivo: reloj, marcador, campo, banquillo, minutos y avisos (sin alineación redirige a `alineacion`) |

Desde el calendario, un partido activo enlaza a «Editar» y «Directo»; la página del partido tiene «Alineación y directo».

**Pruebas.** pgTAP `13_live_match_schema`, `14_live_match_rls` y `15_append_rpc`; la suite de contrato del almacén de eventos (memoria y Supabase) y la de invitados; unitarias y de componentes de cada módulo (incluidos los hooks con temporizadores y `wakeLock` falsos); e2e `tests/e2e/live-match.spec.ts` (jornada completa, 360, 390 y 1440 px, tema claro y oscuro). Paso 1.9: `tests/e2e/match-corrections.spec.ts` (goles en vivo, propia puerta del rival, cambio y gol olvidados, anular y recuperar, controles tras el final, 360 y 390 px) y `tests/integration/match-corrections-store.test.ts` (ida y vuelta de los eventos nuevos por el adaptador de Supabase).

**Pruebas de integración.** `pnpm test:integration` ejecuta `vitest.integration.config.ts` sobre `tests/integration/` contra la pila local de Supabase (hay que ejecutar antes `pnpm db:start`); no entra en `pnpm test` porque necesita Docker. El trabajo `db` de CI la ejecuta tras `pnpm test:db`.

## Informe de minutos (paso 1.10)

Decisión: D-40 (y D-14 enmendada: el informe lleva el resultado, no los goleadores). El PDF solo existe cuando el partido terminó, es decir, cuando se jugaron todos los periodos de su formato congelado (`isMatchOver`, exportada de `live-view.ts`).

**Minutos por periodo.** `PlayerMinutes.periodSeconds` es un array de enteros (un valor por periodo empezado) con los segundos de reloj corriendo que el jugador estuvo en el campo en cada periodo. Se acumula en `advance()` junto a `seconds` y se reparte con el método del mayor resto (`apportionSeconds`, empates al periodo anterior), de modo que la suma de `periodSeconds` es siempre `seconds`. Es aditivo: los demás campos de la proyección no cambian, y las pausas, los cambios olvidados colocados en su minuto y las anulaciones se tratan igual que en `seconds`.

**Constructor puro.** `buildMinutesReport({ log, format, roster, meta })` (`src/application/match/minutes-report.ts`, apto para el cliente) devuelve `{ kind: "ready", report }` o `{ kind: "not-ended" }` y no lee ningún reloj: usa el mayor `at` del registro, porque una vez terminado el partido la proyección no depende de `now`. `MinutesReport` ya trae todas las cadenas finales (título, marcador, fecha y hora de Madrid, competición y jornada, columnas, filas `mm:ss`, leyenda y nombre de archivo), de modo que el adaptador solo maqueta.

**Puerto y adaptador.** `MinutesReportRenderer` (`report-renderer.ts`) es el puerto; `src/infrastructure/pdf/` lo implementa con `jspdf` y `jspdf-autotable` (A4 vertical, fuentes estándar del PDF). La librería se carga dentro de `renderMinutesReportPdf` con `await Promise.all([import("jspdf"), import("jspdf-autotable")])`.

**Dos orígenes del informe, el mismo constructor.**

    consola (cliente): log --useMemo--> buildMinutesReport --+  (solo si view.next === "ended")
    página del partido (servidor): matchReportFor            |
      -> getMatchReport (miembro, partido archivado o no,    |
         registro, plantilla, archivados, invitados)  -------+
                                                             v
    ReportButton -> useReportFile (identidad por contenido) --import()--> jsPDF --> File
      «Compartir informe» (solo si canShare({ files })) -> navigator.share({ files })
      «Descargar PDF» (siempre)                         -> <a download> + revocación del URL

**Compartir.** El `File` se genera antes del toque (y de nuevo cuando cambia el informe) para que `navigator.share()` se llame dentro del gesto del usuario: generar después de pulsar perdería la activación transitoria. `AbortError` (el usuario cierra la hoja) no es un error y no descarga; cualquier otro fallo de `share()` cae a la descarga. Un informe distinto en contenido (una corrección tras el final) se vuelve a generar; uno igual en un objeto nuevo no. La página del partido (`partidos/[matchId]/page.tsx`) ejecuta `matchReportFor` junto a `matchFor` y muestra el informe de los partidos terminados, archivados o no; uno archivado sin terminar o sin empezar no tiene informe.

**Sin conexión.** El fragmento de la librería se pide al generar el informe; guardarlo en caché para uso sin red es del paso 4.1.

## PWA y service worker (paso 4.1, D-48)

- **Capas.** `src/application/pwa`: política pura (clasificar peticiones, cacheabilidad, LRU, extracción de recursos, mensajes, calentamiento, nombres de caché), sin DOM ni globales del worker. `src/infrastructure/pwa`: el adaptador del worker con dependencias inyectadas (cachés, red, reloj, temporizadores); solo puede importar `@/application/pwa` y su carpeta (ESLint). `scripts/build-sw.ts` lo empaqueta con esbuild en `public/sw.js`, que se versiona y se comprueba con una prueba de desviación. `src/app/_pwa`: registro (solo en producción), aviso de versión, purga al montar `/entrar` y calentamiento; es el único sitio que llama a `serviceWorker.register`.
- **Flujo.** Al abrir un partido con red, la página manda `ge:warm`; el worker descarga `/directo` y `/alineacion` (`redirect: manual`), los guarda y extrae sus fragmentos estáticos. Las navegaciones van red primero (3 s) con copia y `/offline.html` como respaldo; `/entrar` y `ge:purge` vacían la caché de páginas. Las respuestas servidas desde el worker llevan `x-ge-source` (`cache` u `offline`).
- **Activos.** Iconos e imágenes de arranque se generan con `pnpm pwa:assets` (`scripts/pwa-assets`, Chromium de Playwright) a partir de `mark.svg`; los PNG se versionan. La lista de dispositivos vive en `src/app/_pwa/splash-screens.ts`.
- **Zona segura.** El `body` suma los cuatro `env(safe-area-inset-*)`; los elementos fijos (aviso de versión) añaden los suyos.
- **Exclusiones de familias (paso 5.1, D-51).** `isFamilyLinkPage` (`src/application/pwa/paths.ts`) reconoce `/equipos/<id>/familias[/...]`: esa navegación pasa sin tocar (`passthrough`) y nunca es cacheable, porque puede mostrar el enlace de una sola vez. Las navegaciones a `/familias/**` quedan en `navigation-fallback` (solo red, nunca se guardan; una prueba lo fija) e `isCacheable` las rechaza. Además, `PwaRegistrar` no registra el worker cuando la ruta está bajo `/familias`. Tras el cambio se regeneró `public/sw.js`.

## Almacén local de eventos (paso 4.2, D-49)

- **Puerto.** `LocalEventLog` (`src/application/match/local-log.ts`) amplía `MatchEventStore` con `adopt(matchId, plan)`: ejecuta el plan sobre las filas locales (`LocalRecord`: el evento con su secuencia más `syncState`) y guarda lo que devuelve, con las secuencias del servidor y como `synced`, en una sola transacción. `planSeed` es la política pura de siembra (registro local vacío: todo lo del servidor; solo filas `synced`: lo posterior a la última secuencia local; alguna `pending`: nada). `recordOfflineEvent` valida en el cliente: `parseMatchEvent`, reintento idempotente, `checkAllowed` y `checkAppend`. `createVolatileLocalEventLog` es la implementación en memoria (respaldo si no hay IndexedDB y doble de pruebas). La suite `describeLocalEventLogContract` se suma a `describeEventStoreContract`.
- **Adaptador.** `src/infrastructure/local-store` (`createIndexedDbEventLog({ indexedDB, IDBKeyRange, name? })`, Dexie 4.4): base `ge-local`, almacén `events` con clave `[matchId+eventId]`, índice único `&[matchId+sequence]` e índice `syncState`; fila `{ matchId, eventId, sequence, syncState, syncedAt?, event }`. Cada añadido lee, comprueba el duplicado y calcula la secuencia (última más uno) dentro de una misma transacción de lectura y escritura. Las pruebas usan `fake-indexeddb` con `// @vitest-environment node`.
- **Composición.** `src/app/_local-store/local-event-log.ts` abre el registro una vez por página (`openLocalEventLog` devuelve `{ log, durable }`) y precarga el fragmento (`preloadLocalStore`). Dexie se carga con `import()` memoizado y solo en efectos; sin `indexedDB` (servidor) no se toca nada. Si IndexedDB falta o no abre, devuelve el registro en memoria con `durable: false` y la consola muestra un aviso permanente.
- **Flujo de un evento (desde el 4.2).**

        toque -> evento { id, at } -> useLiveLog (muestra el registro + la cola)
          -> recordOfflineEvent(registro local, formato congelado) -> LocalEventLog.append -> list -> { log }
        montaje -> openLocalEventLog -> adopt(planSeed(local, initialLog)) -> registro local
        useNow -> buildLiveView(registro, formato, plantilla + invitados, now) -> LiveConsole

  Un toque antes de que el registro esté listo espera en la cola y se ve de inmediato. Un evento rechazado no se guarda y ofrece «Descartar»; un fallo de escritura ofrece «Reintentar» (seguro por la idempotencia por id). La Server Action `recordLiveEventAction` queda para `LineupEditor`; la consola ya no la llama.
- **Huecos del 4.2, cerrados en el 4.3 (D-50).** Los lectores del servidor, la purga y la reasignación de secuencias tienen ya su regla (sección siguiente). Siguen vigentes: se supone una sola pestaña y la alineación y los invitados son en línea.
- **Pruebas.** Contratos sobre IndexedDB (`fake-indexeddb`), memoria y registro volátil; `planSeed`, `recordOfflineEvent`, el hook `useLiveLog`, `LiveConsole` y `OfflineWarmup`; `tests/architecture/local-store-boundaries.test.ts`; e2e `pwa-offline.spec.ts` (partido completo sin conexión y recarga) y lectura del almacén del navegador (`tests/e2e/support/local-store.ts`) en las demás pruebas de la consola.

## Reserva del partido y sincronización de eventos (paso 4.3, D-50)

- **Servidor (migración `20261221090000_match_recording_claim.sql`).** Cinco columnas en `matches` (`recording_device_id`, `recording_user_id`, `recording_epoch`, `recording_claimed_at`, `recording_synced_at`) con concesión de columnas a `authenticated`; el disparador `app_private.guard_recording_claim` impone las reglas de la época (no retrocede, cambia de titular solo sumando uno, titular y usuario van juntos, el usuario es `auth.uid()`). Funciones `claim_match_recording`, `take_over_match_recording` y `release_match_recording`, y `append_match_event` de cuatro argumentos (la de dos se elimina): busca primero el id (reintento idempotente), comprueba después la reserva dentro del bloqueo de fila y solo entonces inserta y marca `recording_synced_at`. Una época antigua, o un append sin token en un partido reservado, es `GE409`; todas las funciones se conceden solo a `authenticated`.
- **Aplicación (`src/application/match`).** `recording-claim.ts` (puerto `RecordingClaimStore`, `RecordingClaimLostError`, casos de uso de reserva, relevo y liberación, y `applyClaimResponse`, que aplica una respuesta de reserva al `ClaimLedger` local y orphana las filas de una época perdida, salvo si la época concedida es exactamente la siguiente: eso solo ocurre cuando este dispositivo reserva de nuevo tras su propia liberación, PD-8); `push-events.ts` (`pushEvents` por lotes de 50 y `classifyOutcome`: rechazo permanente, transitorio o reserva perdida); `sync-pending-events.ts` (un ciclo de subida: lote, `markSynced` con adopción del registro devuelto y repetición hasta vaciar; nunca libera la reserva); `release-on-leave.ts` (`planLeaveRelease`: devuelve el token a liberar solo si la reserva local es propia, el partido ha terminado y no hay filas pendientes; `settleLeaveRelease`: aplica la respuesta del servidor a la reserva local); `sync-engine.ts` (bomba serie sin dependencias de React, con temporizadores inyectados: espera de 2, 4, 8… hasta 60 s; solo `online` la salta); `discard-rejected-event.ts`. `LiveFailure` gana `claim-lost` y `match-not-over`.
- **Adaptadores.** `src/infrastructure/supabase/match-event-store.ts` (`createMatchEventStore(client, fence?)`: el token va en el almacén de la petición y `GE409` se convierte en `RecordingClaimLostError`) y `recording-claim-store.ts` (pasa el JSON de la reserva, en snake_case, al modelo en kebab-case). `src/composition/match.ts` ensambla por petición el almacén con token, la reserva, el relevo, la liberación y la subida. Acciones de servidor en `directo/actions.ts`: `pushEventsAction`, `claimRecordingAction`, `takeOverRecordingAction` y `releaseRecordingAction` (esta última la usa también el Route Handler `directo/release/route.ts`, que es lo que llama la consola al salir); ninguna redirige, y los rechazos llevan código, mensaje en español y si es reintentable.
- **Dispositivo.** `LocalEventLog` suma `ClaimLedger` (reserva local: `held`, `lost` o `released`, con la época), `DeviceStore` (identificador estable del dispositivo, creado en una sola transacción), `markSynced` (marca como sincronizadas las filas confirmadas, renumera las pendientes detrás de la última secuencia del servidor y adopta lo que el servidor tiene y el dispositivo no; una colisión de secuencias es un valor de error), `discardRejected` (solo la cabeza rechazada y nunca subida), `orphanPending` y `listOrphans`, y las operaciones de purga `purgeSettledMatches` y `purgeMatchesWithoutPending`. Dexie 4.4 versión 2, aditiva: `device`, `claims` y `orphans` (clave `[matchId+eventId]`, índice `matchId`); la versión 1 no se toca. Los planificadores puros `planMarkSynced` y `planDiscard` (`local-log.ts`) los comparten el adaptador de IndexedDB y el registro volátil, y la suite de contrato `local-log.contract.ts` corre sobre ambos.
- **Consola (`directo/_lib` y `_components`).** `useRecordingSession` compone `useLiveLog` (que adopta un `initialLog` posterior con la misma regla de siembra), `useEventSync` (el motor, con el estado `idle`, `pushing`, `offline`, `backoff`, `session-expired`, `stalled` y `claim-lost`) y `useClaimGate` (estados `opening`, `claiming`, `held`, `read-only`, `held-by-other` y `released`; la reserva local decide primero y la red solo la confirma). La raíz de la consola lleva `data-claim=<estado>` como gancho de pruebas y e2e. `ClaimGate`, `TakeoverDialog` (en el flujo, sin modal), `SyncChip` y `OrphanedEvents` son presentación pura. `useLeaveRelease` mantiene en una referencia, al día, el resultado de `planLeaveRelease` (se recalcula cuando cambian el registro, la cola o la puerta; se anula al instante al registrar) y solo la lee al salir: al desmontar y en `pagehide`, sin esperar nada; el transporte (`leave-release-transport.ts`) llama al Route Handler `directo/release/route.ts` con `navigator.sendBeacon` en `pagehide` y `fetch` con `keepalive` al desmontar, y nunca bloquea la navegación (R4.17). Si la liberación no llega, la reserva sigue en el dispositivo hasta que vuelva a abrir y salir, o hasta un relevo (D-50, PD-8). Registrar nunca reserva (solo abrir, «Reintentar», «Volver a abrir para corregir», que solo aparece si la consola observa que su reserva se liberó, y un relevo confirmado); si el dispositivo no tiene la reserva, el evento ni se escribe.
- **Flujo.**

        abrir /directo con red -> claimRecordingAction -> applyClaimResponse -> held | held-by-other
          held -> router.refresh() -> nuevo initialLog -> planSeed -> registro local (adopción del servidor)
        toque -> evento -> registro local (pendiente) -> notifyRecorded (sin esperar)
          -> sync-engine -> pushEventsAction(lote <= 50, token) -> por evento: recordLiveEvent (sesión, validación, idempotencia)
          -> append_match_event(dispositivo, época) -> markSynced (secuencias del servidor, registro adoptado)
          -> consola abierta: la reserva se conserva, también en un partido terminado (varias correcciones seguidas)
        salir de la consola (desmontar o pagehide) con partido terminado y sin pendientes
          -> POST .../directo/release (sendBeacon en pagehide, fetch keepalive al desmontar) -> release_match_recording -> reserva local released
        otro dispositivo toma el relevo -> el siguiente envío da GE409 -> orphanPending -> huérfanos + error sin Reintentar

- **Purga y avisos.** `SettledMatchesPurge` (consola) borra los eventos de los partidos terminados y sin pendientes salvo el abierto; `PurgeOnMount` (`/entrar`) calcula el plan antes (`planSignInPurge`), muestra los avisos de pendientes y huérfanos y borra después con `purgeMatchesWithoutPending`; `LogoutButton` pide confirmación con los recuentos y no borra nada; `PendingUploadNotice` avisa en la alineación y en el informe de las filas pendientes del partido (los huérfanos no cuentan); `LineupEditor` envía el token (`readRecordingFence`) cuando el dispositivo tiene la reserva. Todo lo que toca IndexedDB desde `src/app` pasa por `src/app/_local-store` (`pending-events.ts`, `recording-fence.ts`) y nunca lanza.
- **Pruebas.** Integración contra la pila local (`tests/integration/match-recording-claim.test.ts`: reglas de la reserva, del `append` con token y del disparador; `recording-claim-store`); contratos del registro local sobre IndexedDB (`fake-indexeddb`) y memoria; motor y ciclo con temporizadores falsos; ganchos y componentes con servidores falsos; e2e `pwa-offline.spec.ts` (subida completa tras un partido sin red, envío cortado a mitad sin duplicar, relevo con huérfanos) y `live-match.spec.ts` (redirección de la alineación y aviso con filas pendientes), con el apoyo `tests/e2e/support/claim.ts`.

## Sin conexión y sincronización (hecho en los pasos 4.1 a 4.3)

1. Los eventos se escriben primero en IndexedDB; el partido nunca espera a la red (D-12, 4.2).
2. Con red, una cola serie e idempotente sube los pendientes por lotes a Supabase; el servidor asigna las secuencias y el dispositivo las adopta (4.3).
3. Un único dispositivo registra cada partido y lo impone el servidor con la reserva y su época; un relevo deja los eventos no subidos del dispositivo anterior como huérfanos, sin fusión (4.3).
4. Desde el 4.1 las pantallas del partido ya abiertas cargan sin red (copia del service worker, D-48), desde el 4.2 los eventos registrados sin red persisten en el dispositivo y desde el 4.3 se suben solos al volver la conexión.

## Enlace de familias (paso 5.1, D-51)

Decisiones: D-07 y D-51. Dominio en `src/domain/family/`, aplicación en `src/application/family/`, adaptadores en `src/infrastructure/supabase/{anon-client,family-link-store,family-calendar-source}.ts`, `src/infrastructure/crypto/family-tokens.ts` y `src/infrastructure/memory/family-*.ts`, cableado en `src/composition/family.ts`, pantallas en `src/app/equipos/[teamId]/familias/` y `src/app/familias/[token]/`.

- **Dominio.** `isFamilyToken` (forma del token: 43 caracteres base64url) y el patrón del hash (`TOKEN_HASH_PATTERN`, 64 hexadecimales). `splitCalendar` (`src/domain/match/calendar.ts`) pasa a ser genérico sobre `{ id, date, kickoffAt }`, de modo que lo comparten el calendario del entrenador y el de familias.
- **Aplicación.** Puertos (`ports.ts`): `FamilyTokens` (`issue`, `hash`), `FamilyLinkStore` (`status`, `create`, `rotate`, `remove`) y `FamilyCalendarSource` (`read(tokenHash)`). Casos de uso del entrenador (`family-link.ts`: `familyLinkStatus`, `createFamilyLink`, `regenerateFamilyLink` y `deactivateFamilyLink`, estas dos con `confirmed`), que pasan por `asTeamMember` (admite al administrador, porque el equipo se carga con RLS) y devuelven `FamilyLinkResult`, cuyo fallo es `FamilyLinkFailure` (`TeamFailure` más `exists`, `missing` y `unconfirmed`). Lectura pública (`family-calendar.ts`: `familyCalendar`): un token mal formado nunca llega a la fuente; si no, calcula el hash, lee y separa «Próximos» y «Jugados» con el «hoy» de Madrid. `null` cubre todo token que no se puede mostrar; un error de la fuente se propaga.
- **Adaptadores.** `family-link-store.ts` escribe con la sesión de quien llama y nunca selecciona `token_hash` (`23505` pasa a `exists`). `anon-client.ts` crea por llamada un cliente con la clave publicable y sin sesión (`persistSession`, `autoRefreshToken` y `detectSessionInUrl` desactivados): no lee cookies, no guarda tokens y solo expone `rpc`. `family-calendar-source.ts` llama al RPC y convierte su JSON al modelo (`kickoff_at` en texto ISO). `src/infrastructure/crypto/family-tokens.ts` (`server-only`) genera el token con `randomBytes(32)` en base64url y el hash con SHA-256 en hexadecimal; el dominio solo valida la forma (D-04).
- **Composición.** `src/composition/family.ts` expone `familyLinkStatusFor`, `createFamilyLinkAs`, `regenerateFamilyLinkAs` y `deactivateFamilyLinkAs` (cliente de sesión por petición, sin clave secreta) y `familyCalendarFor`, que nunca llama a `cookies()`: usa solo el cliente `anon`. También lee el reloj real (`Date.now()`) para separar el calendario, como `match.ts`.
- **Datos (migración `20261221120000_family_links.sql`, aditiva; RLS activa).** `team_family_links` (`team_id` clave primaria y externa con borrado en cascada, `token_hash` único con comprobación `^[0-9a-f]{64}$`, `created_at`, `rotated_at`). Concesiones a `authenticated`: `select (team_id, created_at, rotated_at)`, `insert`, `delete` y `update (token_hash, rotated_at)`; cuatro políticas para el administrador del club o un miembro del equipo. `anon` no tiene permisos sobre la tabla. `public.family_calendar(p_token_hash text) returns jsonb` es `security definer` con `search_path` vacío y referencias calificadas; devuelve `{ team_name, matches: [{ match_date, kickoff_at, opponent, is_home, round, competition }] }` sin partidos archivados, o nulo si el hash no corresponde a un enlace activo (en el paso 5.2 el documento crece con los datos de la temporada; ver «Estadísticas de la temporada»). Se revoca a `public`, `anon` y `authenticated` y se concede `execute` solo a `anon`.
- **Primera función para `anon`.** Hasta este paso `anon` no podía hacer nada (D-35). El RPC es la única puerta: el hash es su llave, la función solo devuelve la lista blanca de campos y no hay ninguna concesión sobre tablas. Por eso la página de familias funciona con la clave publicable y no necesita la clave secreta, que sigue leyendo solo `admin.ts`. pgTAP (`04_anon`) comprueba que es la única función pública que `anon` puede ejecutar.
- **Flujo.**

        entrenador: formulario -> familyLinkAction (intent, confirmed=yes) -> composition/family (sesión)
          -> createFamilyLink: asTeamMember -> tokens.issue -> store.create(hash) -> { token } -> solo memoria del navegador
          -> refresh() -> la página vuelve a leer el estado (fechas, nunca el token)
        familia: GET /familias/T -> connection() -> familyCalendarFor(T) (cliente anon)
          -> isFamilyToken? -> hash -> rpc family_calendar -> null: notFound() | splitCalendar(hoy en Madrid)

- **Rutas.**

| Ruta | Quién | Qué |
|---|---|---|
| `/equipos/[teamId]/familias` | Miembro o administrador (un equipo que no ve es un 404) | Estado del enlace (fechas de creación y regeneración), «Crear enlace», «Regenerar» y «Desactivar enlace» con confirmación en el panel; el enlace solo aparece en la respuesta de la acción. La página del equipo enlaza con «Enlace para familias» |
| `/familias/[token]` | Cualquiera con el enlace, sin sesión | Nombre del equipo y calendario en «Próximos» y «Jugados» (desde el paso 5.2, con el resultado de los partidos terminados y «Goles de la temporada»); 404 único «Enlace no disponible» (`not-found.tsx` propio, sin nada de la app) |

- **Cabeceras y metadatos.** `next.config.ts` añade a `/familias/:path*` `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer` y `Cache-Control: no-store` (también en el 404); la página declara `robots` `noindex, nofollow` y `referrer` `no-referrer`. El e2e comprobó que Next conserva `no-store` en la respuesta 200. El Proxy no cambia: su `matcher` no incluye `/familias`, así que esas peticiones no tocan la sesión. `kickoffLabel` pasa a `src/app/_lib/kickoff-label.ts`, compartido por el calendario del entrenador y el de familias.
- **Pruebas.** Unitarias de dominio, casos de uso con adaptadores en memoria, adaptadores con clientes falsos, composición, páginas y panel; pgTAP `20_family_links` (esquema, RLS por rol, `token_hash` no legible, RPC `security definer` con `search_path` vacío, permisos, lista exacta de claves, archivados excluidos y nulo tras regenerar, borrar o con un hash mal formado) y `04_anon`; integración `tests/integration/family-link-store.test.ts` (6 pruebas, contra la pila local) y e2e `tests/e2e/family-link.spec.ts` (5 pruebas, con un contexto de navegador sin cookies).

## Estadísticas de la temporada (paso 5.2, D-52)

Decisiones: D-16 y D-52. Dominio en `src/domain/match/{score-events,season-stats}.ts`, aplicación en `src/application/stats/` y `src/application/family/family-calendar.ts`, adaptadores en `src/infrastructure/supabase/{match-event-store,family-calendar-source}.ts`, cableado en `src/composition/match.ts` (`teamSeasonStatsFor`) y `src/composition/family.ts` (sin cambios), pantallas en `src/app/equipos/[teamId]/estadisticas/` y `src/app/familias/[token]/`. Nada se guarda: todo se deriva de los eventos en cada petición (D-11).

- **Dominio.** `scoreEvents(log)` reduce un registro a los eventos de reloj y gol (`SCORE_EVENT_TYPES`: `period-started`, `clock-paused`, `clock-resumed`, `period-ended`, `goal-scored`, `opponent-goal-scored`) y a las anulaciones cuya cadena llega a ellos; es total (descarta tipos desconocidos y anulaciones sin destino) y refleja la lista blanca del RPC. Plegado con `projectMatch`, da el mismo marcador, goles y reloj que el registro completo, pero no minutos. `aggregateSeason(matches)` suma las proyecciones de los partidos contados: por jugador (partidos jugados, segundos y goles) y por nombre de invitado, agrupando invitados solo entre sí. Un partido cuenta como jugado con segundos o goles.
- **Aplicación (entrenador).** `getTeamSeasonStats(deps, viewer, { teamId, sort })` pasa por `asTeamMember`, lee los partidos no archivados y la plantilla activa y archivada y, por cada partido, su registro y sus invitados (dos consultas por partido). Proyecta cada registro con el reloj, descarta los partidos sin terminar con `isMatchOver` (la misma regla que el informe) y salta los ilegibles. Las filas son toda la plantilla activa, los archivados con algún partido jugado y los invitados agrupados por nombre; `sortSeasonRows` ordena solo el bloque de la plantilla y deja archivados e invitados al final, por orden alfabético. Devuelve también `countedMatches` y `skippedMatches`. `presentation.ts` es apto para el cliente: minutos truncados (`floor`), media con «—» sin partidos, dorsales «7 / 10» y los códigos de orden (`manual`, la columna sola o `<columna>-asc|desc`).
- **Aplicación (familias).** `familyCalendar` pliega con `projectMatch(scoreEvents(events), format, now)` cada partido que devuelve el RPC: si terminó, su resultado (`{ kind: "score", home, away }`, local primero) y sus goles; si es pasado y no terminó, `pending`; si es futuro, nada. Un partido terminado pasa a «Jugados» aunque sea de hoy. Los goles de la temporada salen de `aggregateSeason` sobre los partidos terminados: toda la plantilla activa en orden manual, los archivados que marcaron y los invitados registrados en un partido contado.
- **Partidos ilegibles.** `match-event-store.ts` lanza `MalformedEventLogError` (`src/application/match/event-store.ts`, mismo mensaje que antes) cuando una fila guardada no se puede leer. `getTeamSeasonStats` captura solo ese error y salta el partido; cualquier otro fallo es una caída y llega a la página como `unavailable`. Los demás consumidores del almacén no cambian. En familias, `family-calendar-source.ts` valida estrictamente la cabecera y la forma del documento, pero lee el formato, los eventos y los invitados de cada partido por separado: si uno falla, ese partido llega con `format` y `events` a `null`, se muestra como «Resultado pendiente» y no suma goles.
- **Datos (migración `20261222090000_family_season.sql`, de expansión).** `create or replace` de `public.family_calendar(p_token_hash text)`: misma firma, mismos permisos (solo `anon`), misma comprobación del hash y mismo contrato de nulo. El documento pasa a `{ team_name, matches, players, archived_scorers }`; cada partido añade `format`, `events` (`{ sequence, event }` por secuencia) y `guests` (`{ id, name }`). La lista blanca de eventos es una CTE recursiva (los tipos de reloj y gol, y las anulaciones cuya cadena llega a ellos); cada evento se reconstruye clave a clave, nunca el `jsonb` guardado, para que no se filtren claves extra. Nunca devuelve alineación, banquillo, cambios, minutos manuales, eventos tácticos ni tipos desconocidos, así que no se pueden reconstruir minutos. Devuelve los eventos de todos los partidos no archivados: el filtro de terminados está en TypeScript, y quien llame a mano puede ver goles de un partido en curso, nunca minutos. `players` es la plantilla activa en orden manual con los dorsales de las equipaciones activas; `archived_scorers`, solo los archivados que son goleadores de un gol devuelto. Los identificadores son los uuid guardados.
- **Composición y rutas.** `teamSeasonStatsFor` usa el cliente de sesión de la petición (RLS decide; sin clave secreta) y el reloj real, que solo importa en un partido en juego. La página del equipo enlaza con «Estadísticas».
- **Orden persistente.** La página lee `?orden=` y, solo si falta, la cookie `stats-sort`; un valor no válido o repetido da el orden manual. Cada cabecera ordenable es un botón de envío de un único formulario hacia `setStatsSortAction`, que escribe la cookie (opciones de D-36: `path=/`, `HttpOnly`, `SameSite=Lax`, `Secure` en producción, un año) y redirige a `?orden=<código>`; un código inventado no guarda nada, y un `teamId` que no es uuid vuelve a `/equipos`. Funciona sin JavaScript. `ScrollRegion` (cliente) solo mejora: lleva la cabecera ordenada a la vista y muestra el degradado del borde derecho.
- **Flujo.**

        entrenador: GET /equipos/T/estadisticas?orden=… -> readStatsSortPreference (param o cookie)
          -> teamSeasonStatsFor -> getTeamSeasonStats: asTeamMember -> partidos, plantilla, archivados
          -> por partido: events.list + guests.list -> projectMatch -> isMatchOver? -> aggregateSeason -> sortSeasonRows
        cabecera: formulario -> setStatsSortAction -> cookie stats-sort -> redirect ?orden=<código>
        familia: rpc family_calendar (anon) -> por partido: scoreEvents -> projectMatch -> isMatchOver?
          -> resultado | «Resultado pendiente» -> aggregateSeason -> goles de la temporada

- **Rutas.**

| Ruta | Quién | Qué |
|---|---|---|
| `/equipos/[teamId]/estadisticas` | Miembro o administrador (un equipo que no ve es un 404) | Tabla de la temporada ordenable, «Partidos terminados: N», aviso de partidos que no se han podido contar y estado vacío |

- **Pruebas.** Unitarias de dominio (`score-events`, `season-stats`), casos de uso con adaptadores en memoria, adaptadores con clientes falsos, composición, página, acción, tabla y `ScrollRegion`; pgTAP `21_family_season` (lista blanca por tipo, cadenas de anulaciones, claves extra y tipos desconocidos) y `20_family_links` actualizado; integración `tests/integration/team-stats.test.ts` (6 pruebas: totales del entrenador, orden, RLS, documento anónimo, plegado de familias y revocación) y e2e `tests/e2e/team-stats.spec.ts` (orden, cookie, parámetro, 404, partido ilegible y maquetación a 360 px) y `family-link.spec.ts` ampliado (marcador, pendiente, goles y que ni el HTML ni la carga RSC contienen minutos).

## Importación desde la RFAF (pasos 3.1 a 3.4)

El spike del paso 0.6 crea el adaptador aislado (`src/infrastructure/rfaf/`); la Fase 3 lo reutiliza. El puerto `TeamImporter` (`src/application/importer/`) solo tiene `importTeam(source)`, donde `source` lleva las dos URLs como valores opacos; no hay navegación por listas (D-28).

1. El administrador pega las URLs de la RFAF del calendario (`NFG_VisCalendario_Vis`) y del equipo (`NFG_VisEquipos`). El adaptador las valida antes de pedir nada: solo `https://www.rfaf.es` y esas dos páginas, sin credenciales (D-28).
2. El adaptador abre sesión (cookie en memoria), decodifica ISO-8859-15 y pide primero la página del equipo y después la del calendario, a ritmo bajo (3 s entre peticiones, máximo 15, sin reintentos salvo una repetición de sesión: un 200 vacío con cookie se pide otra vez, una sola vez por llamada y con la cookie, por el mismo camino de separación y tope, D-54), con un User-Agent honesto y solo desde código de servidor. Una importación mide 4 peticiones: 2 páginas y 2 redirecciones dentro del mismo host; si se repite una respuesta vacía, una más por página.
3. Traduce la plantilla (nombre; el dorsal no figura en esta página, así que es `null`) y el calendario (jornada, fecha ISO, rival, local o visitante; sin hora) a modelos del dominio y los guarda una vez en nuestra base de datos. La página del calendario trae toda la temporada.
4. Después la app solo lee nuestra base de datos. Las URLs se guardan para refrescar; «Actualizar desde la RFAF» repite el proceso a petición del administrador, con vista previa y confirmación (paso 3.3, D-47).
5. Si el importador falla (bloqueo, captcha, página inesperada, límite de peticiones), la entrada manual sigue disponible (D-06).
6. Los tests usan fixtures HTML anonimizados (`src/infrastructure/rfaf/__fixtures__/`, ISO-8859-15 real); las capturas en bruto viven en `.rfaf-captures/` (ignorada por git) y nunca se suben. Un transporte de fixtures hace que el modo por defecto del script no pueda llegar a la red.

### Alta del equipo desde las URLs (paso 3.1, D-45)

- **Flujo.** `/admin/equipos/nuevo/rfaf` (solo administradores, `maxDuration = 60`) tiene dos Server Actions. *Vista previa*: `asAdmin`, validación de las dos URLs con el puerto `TeamSourceValidator` (cero peticiones si fallan) y una sola importación con el puerto `TeamImporter`; el resultado (nombre del equipo, nombres de jugadores y partidos) solo vive en la respuesta y en el estado de React. *Confirmar*: `asAdmin`, el mismo análisis de nombre, formato y equipación que la creación manual (`parseNewTeam`), revalida las URLs y llama a `TeamCatalog.createWithSource`; no llama al importador y solo lee cinco campos de texto (nombre, formato, equipación y las dos URLs). Editar una URL tras la vista previa oculta «Crear equipo».
- **Puertos.** `TeamSourceValidator` y `TeamSourceField` en `application/importer/team-importer.ts` (el adaptador exporta `rfafSourceValidator`, que usa la misma `inspectSource` que `validateSource`); `TeamSourceLinks` y `TeamCatalog.createWithSource` en `application/access/admin-ports.ts`; los casos de uso `previewTeamImport` y `createTeamFromSource` en `application/importer/team-onboarding.ts`, con `ImportFailure` y `PreviewFailure`. `asAdmin<T, F>` admite fallos adicionales del llamante; `AdminIssueField` incluye `calendarUrl` y `teamUrl`.
- **Dirección de dependencias.** `application/importer` puede importar de `application/access`; `application/access` nunca importa de `application/importer` (bloque de ESLint propio y casos en `tests/architecture/layer-boundaries.test.ts`).
- **Composición.** `src/composition/rfaf.ts` (`createRfafImporter`) no construye nada hasta que empieza una importación: lee `RFAF_CONTACT` en ese momento (un valor en blanco acaba como `misconfigured` dentro del caso de uso, antes de cualquier petición) y pone a cada petición `AbortSignal.any([timeout(10 s), plazo de la importación (45 s)])`. `admin.ts` expone `previewRfafTeam` y `createRfafTeam`; `index.ts` los reexporta. El módulo no tiene ningún interruptor que sirva fixtures; las pruebas inyectan `fetch`, `sleep` y `now`.
- **Datos.** Tabla `team_sources` (`team_id` clave primaria y externa con borrado en cascada, `calendar_url` y `team_url` de 1 a 2048 caracteres, `created_at`, `updated_at`), RLS activada con las concesiones en la misma migración: el administrador tiene solo SELECT e INSERT; `anon` y los entrenadores no ven nada y UPDATE y DELETE no existen para nadie hasta que un paso los pida. La función `create_team_with_source` (`security invoker`, `search_path` vacío, solo `authenticated`) llama a `create_team` y a continuación inserta la fuente, así que equipo, equipación y fuente se crean juntos o ninguno. `teams` y `TeamSummary` no cambian.
- **Topología e2e.** `playwright.config.ts` arranca dos servidores locales, en orden y sin reutilizar ninguno: primero el del puerto 3101 (`pnpm build && pnpm start`, con `RFAF_CONTACT` vacío) y después el del 3100 (`pnpm start`). El proyecto `rfaf-unconfigured` ejecuta solo `rfaf-onboarding.spec.ts` contra 3101 y `mobile-chromium` lo ignora. Con `BASE_URL` (ejecución remota) no hay servidores ni proyecto RFAF. Un solo `next build` sirve a los dos porque `RFAF_CONTACT` se lee en tiempo de ejecución.
- **Variable.** `RFAF_CONTACT` (solo servidor, correo o URL para el User-Agent): `.env.example` lleva el nombre y el valor va en `.env.local` y en Vercel.

### Importar plantilla y calendario (paso 3.2, D-46)

- **Flujo.** La sección «Importar desde la RFAF» de `/admin/equipos/[teamId]` (solo administradores, `maxDuration = 60`) es un formulario de cliente (`RfafImportForm`) con una Server Action (`importRfafTeamAction`) que solo lee el identificador del equipo y, si el equipo no tiene enlaces guardados, los dos enlaces. La acción llama a `importRfafTeam` de la composición, que ejecuta `importTeamFromSource`: `asAdmin`, equipo, enlaces (los guardados ganan; si no, se validan los enviados antes de pedir nada), una importación con `TeamImporter`, guardado de los enlaces nuevos con INSERT (solo tras una consulta correcta), mapeo puro `buildImportPayload` y una sola llamada al RPC. Al navegador solo vuelven cifras (`ImportSummary`).
- **Puertos y casos de uso** (`src/application/importer/`). `TeamSourceStore` (`find`, `add`, solo INSERT) y `TeamImportStore` (`importTeam`) y los tipos `ImportRows`, `ImportCounts` e `ImportSummary` en `team-importer.ts`; `SourceAlreadyRegistered` en `source-registration.ts`; `buildImportPayload` y `cleanText` (60 puntos de código) en `import-payload.ts`; `importTeamFromSource` y `teamSourceStatus` en `team-import.ts`. `team-onboarding.ts` exporta `checkLinks` e `importFailureOf` para reutilizarlos.
- **Adaptadores** (`src/infrastructure/supabase/`). `createTeamSourceStore` (lectura e INSERT de `team_sources`; 23505 pasa a `SourceAlreadyRegistered`) y `createTeamImportStore` (llama a `import_team_from_source`; los errores nunca llevan texto de la base ni nombres). Ambos corren con la sesión del administrador, así que RLS aplica.
- **Base de datos.** `public.import_team_from_source(uuid, jsonb, jsonb)` devuelve `{players_added, players_skipped, matches_added, matches_skipped}`. Desde el paso 3.3 el cuerpo y el resultado cambian (vincula y devuelve también los vinculados): ver «Actualizar desde la RFAF». `security invoker`, `search_path` vacío, `revoke` a `public` y `anon`, `grant execute` a `authenticated`. Orden: comprobación de administrador (42501), forma y tamaño de las listas (22023, máximo 200), `select … for update` de la fila del equipo (P0002 si no existe) y dos sentencias con CTE que deduplican con la normalización en línea (`translate` + `regexp_replace` + `lower` + `btrim`) e insertan. Los jugadores se anexan tras el mayor `sort_order`; los partidos copian `teams.format` y dejan `kit_id`, `competition` y `kickoff_at` a nulo. No toca `team_sources`.
- **Composición.** `src/composition/admin.ts` expone `importRfafTeam` y `rfafSourceStatus` (reexportados en `index.ts`); `adminRequest` devuelve también el cliente de sesión para construir los almacenes. El importador sigue siendo `createRfafImporter()` de 3.1.
- **Pruebas.** pgTAP `18_import_team_from_source.test.sql`; Vitest de mapeo, caso de uso, almacenes, composición, formulario y página; integración `tests/integration/rfaf-import.test.ts` (caso de uso, almacenes y RPC reales contra la pila local, con `createFixtureFetch`); e2e `rfaf-onboarding.spec.ts` solo con caminos sin red. No hay interruptor de fixtures alcanzable en producción (D-45).

### Actualizar desde la RFAF (paso 3.3, D-47)

- **Flujo.** Solo para equipos con fila en `team_sources`. La página `/admin/equipos/[teamId]` carga solo `rfafSourceStatus` y elige el modo: sin fila, el formulario de enlaces y la importación de un clic (3.2); con fila, `RfafRefreshForm`. La acción `refreshRfafTeamAction` (`step=preview|confirm`) llama a `refreshRfafTeam` de la composición. *Vista previa*: `asAdmin`, equipo y enlaces guardados (`no-source` sin fila, cero peticiones), una importación con `TeamImporter` (4 peticiones), `buildImportPayload` con las referencias, lectura de las filas con `TeamSourceState`, `buildRefreshPlan` y la huella; no escribe nada. *Confirmar* (`teamId`, `step`, `fingerprint`): repite todo, y si la huella coincide llama una vez al RPC con el payload completo; si no, no escribe y devuelve el plan nuevo marcado como obsoleto. Los avisos no entran en la huella.
- **Plan puro.** `buildRefreshPlan(entrada, filas)` (sin reloj ni E/S) devuelve `{additions, links, warnings, fixturesWithoutDate}` con la misma decisión por fila que el SQL (orden en D-47). Avisos: `player-missing`, `match-missing`, `match-date-changed`, `ambiguous` y `ref-conflict`; los de partido llevan `hasEvents`. `refreshFingerprint(plan, digest)` ordena y resume solo añadidos y vínculos.
- **Referencias.** `source-ref.ts`: `normalizeKey` replica la expresión SQL, `playerRef` y `matchRef` derivan `source_ref` del texto ya limpio (`cleanText`); un partido sin jornada no tiene referencia.
- **Base de datos** (`20261219090000_rfaf_refresh.sql`). `players.source_ref` y `matches.source_ref` (texto nulo, 1 a 200, índice único parcial `(team_id, source_ref) where source_ref is not null`); disparador `app_private.guard_source_ref` en ambas tablas (42501 salvo administrador; una vez puesto, no cambia; la llamada a `is_club_admin()` va en un `IF` anidado); `grant update (source_ref)`; `team_source_state(uuid)` (`security invoker`, `stable`, `search_path` vacío, solo administrador, P0002 si el equipo no existe) devuelve `{players, matches}` con identificador, nombre o rival, fecha, local, jornada, `source_ref`, archivado y `has_events`. `import_team_from_source` conserva firma y concesiones y pasa a un bucle plpgsql tras el `FOR UPDATE`; devuelve además `players_linked` y `matches_linked`, y `skipped = recibidos - añadidos - vinculados`. `team_sources` no cambia.
- **Adaptadores y composición.** `createTeamSourceState` (`team-source-state.ts`; 42501 y P0002 pasan a `SourceStateDenied` y `SourceStateNotFound`, sin texto de la base) y `createTeamImportStore` (envía `source_ref` y lee las cifras de vinculados). `refreshRfafTeam` en `src/composition/admin.ts` construye el importador solo al empezar la consulta y pasa el resumen SHA-256 de `node:crypto`; `index.ts` lo reexporta. Una prueba de arquitectura (`tests/architecture/refresh-trigger.test.ts`) fija que solo el caso de uso, la composición, la acción, el formulario y los mensajes lo nombran, y que no hay cron ni temporizador.
- **Pruebas.** pgTAP `19_rfaf_refresh.test.sql` (columnas, índices, disparador, `team_source_state`, cada paso de la decisión, atomicidad, límites) y `18` ampliado; Vitest de referencias, plan, huella, caso de uso, lector, almacén, composición, acción, formulario y página; integración `tests/integration/rfaf-refresh.test.ts` (paridad plan/RPC en nueve escenarios y confirmación obsoleta tras una edición del entrenador); e2e `rfaf-onboarding.spec.ts` con la ruta sin red del refresco.

### Traza de diagnóstico de la importación (paso 3.4, D-53)

- **Flujo.** El cliente (`client.ts`) emite un evento `hop` por cada respuesta (también la vacía y su repetición, que lleva `repeat: true`; D-54), antes de decidir qué hacer con ella (redirección, 403, 429 o error), y un evento `transport` si la petición no llega a tener respuesta. El adaptador (`adapter.ts`) envuelve `parseSquad`, `parseCalendar` y `toFixtures` con `traced()`, que emite un evento `parse` solo si fallan con un `ImporterError` y vuelve a lanzar ese mismo error. Todos salen por la dependencia opcional `onTrace`. La composición (`createRfafImporter`) crea un búfer propio al empezar cada importación, lo llena con `onTrace` y, cuando la importación termina, escribe **una sola línea** por el sumidero `log`: `rfaf-import {"v":1,"outcome":"failed",...}` con `console.error` si falla y `rfaf-import {"v":1,"outcome":"ok","requests":N}` con `console.info` si funciona. Después descarta el búfer.
- **Saneado en el adaptador.** `src/infrastructure/rfaf/trace.ts` es el único sitio que convierte datos en bruto en datos de evento: `safePath` (ruta y nombres de parámetros ordenados, sin valores, host, usuario ni fragmento), `describeRedirect` (ruta del mismo host o solo el nombre del host de otro), `safeToken` (identificadores cortos), `sanitizeTitle` (espacios colapsados, 80 caracteres y `[team]` en lugar de los nombres de equipo conocidos) y `pageMarkers` (recuentos y booleanos de la estructura de la página). Desde el paso 3.6 (D-55) añade `safeNames` (nombres de cabeceras o cookies en minúsculas, sin repetidos, ordenados, como mucho 30; el nombre inválido se descarta, nunca se acorta), `cookieNames` (nombre de cada `Set-Cookie`, sin valor ni atributos) y `safeHeaderValues` (valores de una lista cerrada de siete cabeceras; lo que no cumple el filtro pasa a `"invalid"`). Los valores en bruto no salen de la carpeta.
- **Privacidad.** Lista cerrada de campos (D-53): estados, rutas, tipos de contenido sin parámetros, tamaños, si hubo cookie (sí o no), `repeat` (solo `true`, solo en el `hop` de la repetición de sesión), identificadores de error, analizador y motivo, título acotado y marcadores numéricos. Desde el paso 3.6 (D-55), en el `hop`: `headers` y `cookies` (solo nombres) y `headerValues` (solo la lista cerrada `server`, `via`, `x-powered-by`, `content-length`, `x-cache`, `x-served-by` y `cf-ray`, ausente si no hay ninguna). Nunca cuerpos, valores de cabeceras ni de cookies, salvo la lista cerrada de `headerValues`, ni atributos de cookies, valores de consulta, nombres de jugadores, equipos o rivales, el User-Agent ni `RFAF_CONTACT`. Límites: 50 eventos y 16 KB por línea, con `droppedEvents`.
- **Capas.** El adaptador no usa `console` (prueba de arquitectura) y la composición solo alcanza el tipo `RfafTraceEvent` por la entrada pública (`index.ts`, que no añade ninguna exportación en tiempo de ejecución). Dominio y aplicación no conocen la traza. Un `log` que falle o una traza que no se pueda serializar se descartan sin cambiar el resultado de la importación; sin `log` (o con uno vacío) no se escribe nada.

## Quién puede llamar a servicios externos

| Servicio | Navegador | Código de servidor | Dominio |
|---|---|---|---|
| RFAF (`www.rfaf.es`) | No | Sí, solo en importar y actualizar | No |
| Supabase Auth | No (el navegador no tiene cliente de Supabase, D-35) | Sí: inicio y cierre de sesión con la publicable; `auth.admin.*` solo con la clave secreta, desde un único módulo y tras comprobar el rol de administrador | No |
| Supabase (datos) | No (D-35) | Sí, con la sesión de quien llama y RLS; nunca con la clave secreta. Única excepción a la sesión: la página de familias llama al RPC `family_calendar` como `anon`, con la clave publicable y sin cookies (paso 5.1, D-51) | No |
| Web Share API | Sí (informe PDF, `navigator.share` con archivo; descarga como alternativa) | No | No |

## Acceso y roles (paso 1.5)

Decisiones: D-05, D-18, D-23 y D-35. Todo el acceso a Supabase es de servidor: el navegador no tiene cliente.

**Roles.**
- Administrador del club: está en `app_private.club_admins`. Da de alta entrenadores a mano (sin registro público, sin correo: pone la contraseña inicial, de al menos 10 caracteres), cambia contraseñas, desactiva y reactiva entrenadores, crea equipos (formatos F7, F8 o F11) y asigna o quita entrenadores. No borra cuentas, no se desactiva a sí mismo ni a otro administrador y no cambia la contraseña de otro administrador. Puede ser también entrenador (los roles son compatibles).
- Entrenador: tiene una cuenta propia y una fila en `memberships` por equipo. Ve solo sus equipos y su propia fila de membresía y de perfil. No edita su perfil ni su contraseña en este paso.
- Familias: sin cuenta; enlace `/familias/<token>` de solo lectura por equipo, con token largo, aleatorio y regenerable (D-07). Fuera del modelo de este paso; construido en el paso 5.1 (ver «Enlace de familias», D-51).

**Tablas y políticas (RLS activa, `anon` sin permisos).**

| Tabla | Entrenador | Administrador |
|---|---|---|
| `teams` | Lee sus equipos | Lee todos; inserta y actualiza |
| `memberships` | Lee su propia fila | Lee todas; inserta y borra |
| `profiles` | Lee su propia fila | Lee todas |
| `app_private.club_admins` | Sin acceso (esquema no expuesto) | Sin acceso directo; lo lee `app_rls.is_club_admin()` |

Borrar una cuenta de Auth elimina sus membresías y su perfil; borrar un equipo con membresías está restringido. Un disparador (`handle_new_user`) crea el perfil de cada cuenta nueva.

**Funciones de RLS.** Viven en el esquema `app_rls` (`is_active`, `is_club_admin`, `is_team_member`, `club_admin_ids`): `security definer`, `search_path` vacío, `usage` y `execute` solo para `authenticated`. Ninguna política consulta su propia tabla (sin recursión). Las funciones exigen además que la cuenta no esté bloqueada (`banned_until`), porque un token de acceso emitido antes del bloqueo vale hasta una hora. `public.is_club_admin()` y `public.club_admin_ids()` son envoltorios `security invoker` para que el servidor sepa qué es la persona que llama.

**Flujo.**

1. `src/proxy.ts` renueva la cookie de sesión con `getClaims()` y redirige de forma optimista: sin sesión en `/equipos` o `/admin` va a `/entrar?next=…` (solo rutas relativas del mismo origen); con sesión en `/entrar` va a `/equipos`. No decide permisos.
2. Las páginas y las Server Actions llaman a `@/composition`, que construye por petición el cliente de sesión (cookies `HttpOnly`, `Secure` en producción) y verifica a la persona con `getUser()` (consulta al servidor de Auth y ve los bloqueos al instante). Si el servidor de Auth ya no acepta la sesión, la página redirige a `/entrar?sesion=caducada` y el Proxy deja pasar exactamente esa marca para evitar un bucle de redirecciones.
3. Los casos de uso de administración comprueban el rol antes de tocar ningún puerto. Los datos se escriben con la sesión de quien llama (RLS). La clave secreta solo se usa en `src/infrastructure/supabase/admin.ts` para `auth.admin.*` (crear usuario confirmado, cambiar contraseña, bloquear y desbloquear, listar), y la composición la crea una sola vez y solo cuando un administrador llega a un adaptador de cuentas.
4. La base de datos decide siempre con RLS, aunque falle una comprobación anterior.

**Primer administrador (arranque, una sola vez).** No hay interfaz para crear administradores. Sin ningún administrador no se puede dar de alta a nadie, así que se crea a mano:

1. En el panel de Supabase del proyecto alojado, `Authentication → Users → Add user`: correo y contraseña de al menos 10 caracteres, con el correo marcado como confirmado. El disparador crea su perfil.
2. En el `SQL Editor` del mismo proyecto, con el correo de esa cuenta en lugar del marcador:

```sql
insert into app_private.club_admins (user_id)
select id
from auth.users
where email = '<correo-del-administrador>'
on conflict (user_id) do nothing;
```

3. Comprobar que `select count(*) from app_private.club_admins;` devuelve 1 y entrar en `/entrar`: debe aparecer la administración en `/admin`.

En local y en los e2e se usa la misma sentencia con el id de la cuenta (`adminBootstrapSql` en `tests/e2e/support/admin-bootstrap.ts`), ejecutada con `docker exec` contra `supabase_db_gestiona-equipo`.

**Pasos manuales en producción (los hace la persona).**

1. Supabase alojado, `Authentication`: desactivar el registro público (`Allow new users to sign up`) y fijar la longitud mínima de contraseña en 10. `config.toml` solo configura el stack local.
2. Vercel: definir `SUPABASE_SECRET_KEY` como variable de entorno solo de servidor (sin prefijo `NEXT_PUBLIC_`), igual que `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`. `.env.example` ya lleva los tres nombres, sin valores.
3. Aplicar las migraciones al proyecto alojado (el flujo `migrations.yml` lo hace al fusionar en `main`).
4. Crear el primer administrador con el SQL anterior.

## Base de datos local (paso 0.3)

- El CLI de Supabase es una `devDependency` con versión exacta; los scripts son `pnpm db:start`, `db:stop`, `db:reset` y `db:status` y necesitan Docker.
- Puertos por defecto: API 54321, base de datos 54322, Studio 54323, correo de pruebas 54324 (sección `[local_smtp]` del CLI 3.5). Postgres 17. Registro público, `analytics`, `storage` y semilla desactivados (D-25).
- `app_private` es un esquema interno que la API no expone (no figura en `[api] schemas`). Toda tabla de `public` debe activar RLS en su migración; una prueba estática lo vigila.
- Solo puede estar levantado un stack de Supabase local con los puertos por defecto: hay que parar el de otro proyecto (`supabase stop` en su carpeta) antes de `pnpm db:start`.

## Integración continua (paso 0.4)

- Flujo: `.github/workflows/ci.yml`, estándar de CI compartido con otros proyectos del usuario (D-26). Tres trabajos paralelos, `checks`, `e2e` y `db` (este desde el paso 1.5), sin dependencia entre sí. Se ejecuta en `pull_request` y `push` a `main` y en `workflow_dispatch`, con permisos `contents: read` y cancelación de ejecuciones superadas.
- `checks`, en orden: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
- `e2e`: instala Chromium con `playwright install --with-deps chromium` (con caché de `~/.cache/ms-playwright`), arranca Supabase local (`pnpm db:start`), exporta sus variables con `scripts/local-supabase-env.ts`, ejecuta `pnpm test:e2e` y, si falla, sube `test-results/` como artefacto.
- `db`: `pnpm db:start`, `pnpm test:db` (pgTAP con el CLI fijado) y, desde el paso 1.8, `pnpm test:integration` (suites de contrato de los adaptadores contra la pila local). `playwright.config.ts` activa `retries: 2` y `trace: "on-first-retry"` en CI.
- Versiones: Node sale de `.nvmrc` y pnpm de `packageManager` en `package.json`; el flujo no repite ninguna.
- La CI usa solo la pila local de Supabase que levanta en el propio trabajo (con Docker del ejecutor); no usa ningún secreto.
- Guardia: `tests/infra/ci-workflow.test.ts` (con `tests/infra/helpers/workflow.ts`) comprueba el contrato del flujo sin red.

## Despliegue (paso 0.5)

- Vercel (plan Hobby) despliega desde `main` con su Git integration; `vercel.json` fija las funciones en `fra1`. Supabase (plan Free) está en `eu-central-1` (Fráncfort; el proyecto se recreó allí el 2026-12-14 porque estaba en `eu-west-2`). Decisión: D-27.
- Flujo tras fusionar en `main`: Vercel construye y publica en producción y emite `repository_dispatch` `vercel.deployment.success`; `smoke.yml` (si `environment == 'production'`) ejecuta `pnpm test:smoke` contra `vars.PRODUCTION_URL`. En paralelo, si cambian `supabase/migrations/**` o `migrations.yml`, `migrations.yml` aplica `supabase link` y `supabase db push --remote` con el Environment `production`.
- Como migraciones y despliegue corren en paralelo, las migraciones deben ser compatibles hacia atrás con el código desplegado (ampliar y después contraer).
- Los secretos de Supabase (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_ID`) solo existen como secretos del Environment `production` (rama `main`) y solo los ven los pasos `link` y `db push`. La CI (`ci.yml`) no usa secretos ni ejecuta migraciones, y no define `BASE_URL`.
- `SUPABASE_ACCESS_TOKEN` está acotado al proyecto de producción actual (Fráncfort); si se recrea el proyecto hay que crear un token nuevo acotado a él y revocar el anterior. En Vercel, `SUPABASE_SECRET_KEY` está solo en Producción y marcada como sensible; `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` apuntan al proyecto nuevo.
- `playwright.config.ts` usa `BASE_URL` (no vacío) como destino remoto y entonces no arranca servidor local; sin `BASE_URL` conserva el servidor local de siempre. Un `BASE_URL` vacío falla (`tests/e2e/support/e2e-target.ts`).
- Guardias: `tests/infra/vercel-config.test.ts`, `smoke-workflow.test.ts`, `migrations-workflow.test.ts`, `workflows-security.test.ts` (invariantes de todos los flujos) y `no-secrets.test.ts`.

## Copias de seguridad (paso 1.11)

- Decisión: D-41. Procedimientos, configuración manual, custodia de claves y ensayos de restauración: [`docs/BACKUPS.md`](BACKUPS.md).
- Flujo: `.github/workflows/backup.yml` (diario y `workflow_dispatch`, Environment `production`) instala dependencias y `age` y ejecuta un único paso, `pnpm exec tsx scripts/backup/main.ts`, que es el único con secretos. El paso:
  1. escribe una fila en `app_private.backup_heartbeat` (actividad; omitida solo con la entrada `skip_keepalive`);
  2. ejecuta `supabase db dump --remote` tres veces (roles, esquema, datos) en un directorio temporal de `RUNNER_TEMP`;
  3. comprueba los volcados (no vacíos, `CREATE TABLE`, `COPY auth.users` y, con la escritura de actividad, la tabla y la fila de actividad);
  4. crea el `tar.gz`, lo cifra con `age -R scripts/backup/recipients.txt` y comprueba la cabecera de `age`;
  5. sube con `aws s3 cp` a Backblaze B2 en la UE (`https://s3.<región>.backblazeb2.com`, con `<región>` = `eu-central-NNN`, validada por el código) y verifica el tamaño con `head-object`;
  6. añade el nombre del objeto y la fecha UTC al resumen del trabajo y borra el directorio temporal (siempre, también al fallar).
- Estructura: `scripts/backup/backup-core.ts` (lógica pura: entorno, nombre del objeto, plan de órdenes como listas de argumentos, comprobaciones, resumen y redacción de secretos), `run-backup.ts` (cableado con efectos inyectados; `spawnSync` sin shell) y `main.ts` (entrada fina). Nada de esto toca la aplicación: es infraestructura y no pasa por las capas de `src/`.
- Cualquier fallo deja la ejecución en rojo y GitHub avisa por correo. El trabajo nunca borra objetos: la retención de 30 días es una regla de ciclo de vida de B2 configurada a mano.

| Secreto del Environment `production` | Qué es |
|---|---|
| `SUPABASE_BACKUP_DB_URL` | Cadena de conexión del *session pooler* (puerto 5432), con la contraseña codificada |
| `B2_REGION` | Región de B2 (`eu-central-NNN`, p. ej. `eu-central-003`); forma el punto de acceso y se rechaza cualquier valor que no sea de la UE |
| `B2_BUCKET` | Nombre del bucket privado de B2 |
| `B2_KEY_ID` y `B2_APPLICATION_KEY` | Clave de aplicación de B2 limitada al bucket (leer, listar y escribir; sin borrar) |

- Guardias: `tests/infra/backup-workflow.test.ts` (contrato del flujo y de los scripts, con mutaciones), `backup-heartbeat-migration.test.ts`, `backup-recipients.test.ts` (exactamente dos claves públicas `age1...`, ninguna privada), `workflows-security.test.ts` (los secretos solo en `migrations.yml` y `backup.yml`), `no-secrets.test.ts` (escanea `scripts/backup/**` y rechaza `AGE-SECRET-KEY-`) y la prueba pgTAP `16_backup_heartbeat.test.sql`.

## Secretos y datos personales

- Las claves solo existen en el entorno del servidor y nunca usan el prefijo `NEXT_PUBLIC_`.
- `.env.local` se ignora en git y `.env.example` solo contiene nombres de variables.

| Variable (nuestro nombre) | Qué es | Origen en local |
|---|---|---|
| `SUPABASE_URL` | URL de la API del proyecto | `API_URL` |
| `SUPABASE_PUBLISHABLE_KEY` | Clave publicable (`sb_publishable_...`); solo servidor (el navegador no tiene cliente, D-35); desde el paso 5.1 también la usa el cliente `anon` de la página de familias | `PUBLISHABLE_KEY` |
| `SUPABASE_SECRET_KEY` | Clave secreta (`sb_secret_...`), nunca sale del servidor; la lee solo `src/infrastructure/supabase/admin.ts` | `SECRET_KEY` |

`pnpm exec supabase status -o env` (CLI 3.5.0) imprime estos nombres: `ANON_KEY`, `API_URL`, `DB_URL`, `FUNCTIONS_URL`, `GRAPHQL_URL`, `JWT_SECRET`, `MAILPIT_URL`, `MCP_URL`, `PUBLISHABLE_KEY`, `REST_URL`, `SECRET_KEY`, `SERVICE_ROLE_KEY` y `STUDIO_URL`. Solo se copian a mano los tres de la tabla a `.env.local`; los valores no se escriben en documentos ni en el repositorio.
- Los secretos de las copias de seguridad (tabla de la sección anterior) existen solo en el Environment `production` de GitHub, nunca en `.env.local`, `.env.example` ni en Vercel. Las claves privadas de `age` solo están en los gestores de contraseñas de los dos custodios.
- Datos de menores: campos mínimos y alojamiento en la UE (Supabase y funciones de Vercel; las copias, en Backblaze B2 región UE, cifradas). Fotos y documentos, bloqueados hasta cerrar D-17.

## Abierto

Nada de esto está decidido. No se adelanta en ningún documento.

| Tema | Se decide en |
|---|---|
| Librería de PDF | Paso 1.10 |

Ver también `docs/DECISIONS.md`.
