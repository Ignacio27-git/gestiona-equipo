# Decisiones

Registro de las decisiones tomadas y de las que siguen abiertas. Fuente: sesión de planificación del 2026-12-03 y confirmación del usuario.

**Cómo añadir una decisión.** Añadir una entrada con el siguiente ID (`D-NN`) con contexto, decisión, alternativas descartadas y consecuencias, y una fila en el índice. Si una decisión sustituye a otra, indicarlo en ambas. Al cerrar una decisión abierta, pasarla a «Tomadas» con su resultado y conservar el ID.

**Estados:** `Tomada` · `Abierta` · `Sustituida`

## Índice

| ID | Decisión | Estado | Fecha |
|---|---|---|---|
| D-01 | Método de trabajo | Tomada | 2026-12-03 |
| D-02 | Idioma de la documentación y del código | Tomada | 2026-12-03 |
| D-03 | Stack | Tomada | 2026-12-03 |
| D-04 | Núcleo de gestión transversal y adaptadores de importación | Tomada | 2026-12-03 |
| D-05 | Multiequipo y roles desde el primer día | Tomada | 2026-12-03 |
| D-06 | Importador automático de la RFAF | Tomada | 2026-12-03 |
| D-07 | Acceso de las familias con enlace secreto | Tomada | 2026-12-03 |
| D-08 | Jugadores: dorsal por equipación, posición opcional, invitados | Tomada | 2026-12-03 (enmendada 2026-12-10) |
| D-09 | Formato de partido configurable | Tomada | 2026-12-03 |
| D-10 | Reglas de cambios configurables | Tomada | 2026-12-03 |
| D-11 | Partido en vivo basado en eventos | Tomada | 2026-12-03 |
| D-12 | Primero sin conexión | Tomada | 2026-12-03 |
| D-13 | Goles y marcador | Tomada | 2026-12-03 |
| D-14 | Informe de minutos en PDF | Tomada | 2026-12-03 (enmendada 2026-12-14) |
| D-15 | `gestorMinutosRFAF` solo como referencia de ideas | Tomada | 2026-12-03 |
| D-16 | Estadísticas visibles para las familias | Abierta | Paso 4.2 |
| D-17 | Foto de la ficha federativa y privacidad | Abierta | Candidatas |
| D-18 | Cuentas de entrenadores: una por entrenador | Tomada | 2026-12-10 |
| D-19 | Solicitar permiso a la RFAF | Tomada | 2026-12-09 |
| D-20 | Versionar `AGENTS.md` | Tomada | 2026-12-03 |
| D-21 | Herramientas del esqueleto (paso 0.2) | Tomada | 2026-12-03 |
| D-22 | Cache Components de Next.js | Abierta | Fase de familias |
| D-23 | Raíz de composición de la aplicación | Tomada | 2026-12-10 |
| D-24 | Interfaz limitada a tipos del dominio | Tomada | 2026-12-10 |
| D-25 | Supabase local y migraciones (paso 0.3) | Tomada | 2026-12-03 |
| D-26 | Integración continua (paso 0.4) | Tomada | 2026-12-03 |
| D-27 | Despliegue en Vercel y Supabase (paso 0.5) | Tomada | 2026-12-09 (enmendada 2026-12-14) |
| D-28 | El administrador importa los equipos desde URLs de la RFAF | Tomada | 2026-12-09 |
| D-29 | Dirección visual: «Pizarra táctica» | Tomada | 2026-12-09 |
| D-30 | Sistema de diseño: tokens, tema, fuente y muestrario (paso D.2) | Tomada | 2026-12-09 |
| D-31 | Equipo, formato y reglas de cambios en el dominio (paso 1.1) | Tomada | 2026-12-09 |
| D-32 | Jugadores, equipaciones, dorsales e invitados en el dominio (paso 1.2) | Tomada | 2026-12-10 |
| D-33 | Motor de eventos del partido (paso 1.3) | Tomada | 2026-12-10 (enmendada 2026-12-11) |
| D-34 | Goles y marcador derivado (paso 1.4) | Tomada | 2026-12-10 (enmendada 2026-12-11) |
| D-35 | Acceso, roles y aislamiento por equipo (paso 1.5) | Tomada | 2026-12-10 |
| D-36 | Equipos, equipaciones y plantilla: datos, permisos, archivo y orden (paso 1.6) | Tomada | 2026-12-10 |
| D-37 | Partidos: modelo, hora de Madrid, formato congelado y archivo (paso 1.7) | Tomada | 2026-12-11 |
| D-38 | Partido en vivo: persistencia, consola e invitados (paso 1.8) | Tomada | 2026-12-11 (enmendada 2026-12-11) |
| D-39 | Goles en vivo y correcciones manuales (paso 1.9) | Tomada | 2026-12-11 |
| D-40 | Librería de PDF del informe de minutos (paso 1.10) | Tomada | 2026-12-14 |
| D-41 | Copias de seguridad cifradas fuera de la plataforma (paso 1.11) | Tomada | 2026-12-14 |
| D-42 | Paleta deportiva «Estadio» (paso D.3) | Tomada | 2026-12-15 |

---

## Tomadas

### D-01 · Método de trabajo

- **Contexto.** El usuario aprobó una metodología unificada para todos sus proyectos; este proyecto la aplica desde el paso 0.1.
- **Decisión.**
  - **Pasos.** Un paso por sesión, cada uno con su ciclo SDD completo (`/gentle-sdd-new`) y su propio prompt de arranque.
  - **Preflight SDD por defecto:** modo `auto`, almacén `engram` (los artefactos SDD solo van a Engram), entrega `single-pr` y presupuesto de revisión de 800 líneas. La excepción de tamaño está autorizada de antemano y se anota en el registro de desviaciones.
  - **Preguntas bloqueantes** con `AskUserQuestion`, antes de la propuesta y después del diseño.
  - **Strict TDD** desde el paso 0.2, con tabla de evidencias RED→GREEN en la verificación.
  - **Git.** Una rama ASCII `feature-N-nombre` por fase; un PR por fase y, como mucho, un PR `-closeout`. Commits convencionales en inglés con ámbito, sin atribución a IA. El `push` lo hace el usuario.
  - **Cierre.** Un paso está hecho cuando su cambio está archivado; una fase, cuando su PR está fusionado.
  - **Documentos.** `CLAUDE.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/DESIGN-ROADMAP.md` y `docs/PROMPTS.md` (opcional, solo lecciones). Se actualizan según el registro obligatorio de `CLAUDE.md`.
  - **Formato de este registro.** Índice en tabla más entradas largas (contexto, decisión, alternativas, consecuencias). El índice permite ver todas las decisiones de un vistazo; las entradas largas conservan el porqué y lo que se descartó, que en una sola fila de tabla se pierde.
- **Alternativas descartadas.** Artefactos en `openspec/` o híbridos: duplican la fuente de verdad. Registro de decisiones solo en tabla (formato de proyectos anteriores): pierde el contexto y las alternativas.
- **Consecuencias.** Trazabilidad y revisión humana en cada paso. El repositorio no lleva carpetas de artefactos SDD. Cada paso declara cómo se revisa.
- **Aclaración (2026-12-03, paso 0.2).** Se versiona `openspec/config.yaml` con `sdd.artifact_store: engram`. Ese archivo solo indica dónde están los artefactos y nunca guarda ninguno. Sin él, `gentle-ai sdd-status` usa `openspec` por defecto, no encuentra el cambio y bloquea las fases. Se aplica a este proyecto y a todos los siguientes.

### D-02 · Idioma de la documentación y del código

- **Contexto.** Convención de los proyectos anteriores.
- **Decisión.** Documentación del proyecto en español neutro; código, identificadores, nombres de archivo, artefactos SDD y mensajes de commit en inglés.
- **Alternativas descartadas.** Todo en un único idioma.
- **Consecuencias.** Los textos de la interfaz, en español, viven separados del código.

### D-03 · Stack

- **Contexto.** Hace falta servidor propio para el importador de la RFAF, Auth con permisos por fila y una app instalable que funcione sin cobertura.
- **Decisión.** Next.js 16 (App Router), React 19, TypeScript estricto, Tailwind 4, pnpm y Node 22. Supabase (Postgres, Auth, RLS, migraciones versionadas) en región UE. PWA con IndexedDB (p. ej., Dexie). El importador de la RFAF es una ruta de servidor de Next.js. Despliegue en Vercel con funciones en región UE. Vitest + Testing Library, Playwright y Strict TDD.
- **Alternativas descartadas.** SPA con Vite: necesitaría un servidor aparte para el importador.
- **Consecuencias.** Un único proyecto para interfaz y servidor; los datos (de menores) quedan alojados en la UE.

### D-04 · Núcleo de gestión transversal y adaptadores de importación

- **Contexto.** Los datos pueden llegar a mano o desde la RFAF, y en el futuro de otras fuentes.
- **Decisión.** Núcleo de gestión independiente de la fuente y adaptadores de importación (entrada manual, importador RFAF). Arquitectura hexagonal en `src/{domain,application,infrastructure,app}` con dominio puro.
- **Alternativas descartadas.** Modelo de datos acoplado a las páginas de la RFAF.
- **Consecuencias.** La app funciona entera solo con entrada manual; el importador se puede cambiar o quitar sin tocar el núcleo. El dominio se prueba con TDD sin red.

### D-05 · Multiequipo y roles desde el primer día

- **Contexto.** La app se compartirá con otros equipos del mismo club (uso cerrado).
- **Decisión.** Varios equipos desde el inicio. Roles: administrador (el usuario; da acceso a mano, sin registro público), entrenadores (miembros del club invitados; gestionan sus equipos y partidos) y familias (solo lectura, ver D-07).
- **Alternativas descartadas.** Un solo equipo y añadir multiequipo después: obligaría a migrar datos y permisos.
- **Consecuencias.** Todas las tablas llevan el equipo y las políticas RLS se diseñan desde el paso 1.5.

### D-06 · Importador automático de la RFAF

- **Contexto.** La RFAF no tiene API pública. `rfaf.es` usa la plataforma Novanet NOVA (páginas `/pnfg/NPcd/NFG_*`: `NFG_VisEquipos`, `NFG_VisCalendario_Vis`, `NFG_CmpJornada`, `NFG_CmpPartido`, `NFG_VisClasificacion`), codificación ISO-8859-15 y cookie de sesión obligatoria. Su `robots.txt` tiene `Disallow: /` para bots genéricos y el aviso legal prohíbe la reproducción sin autorización.
- **Decisión.** Robot de servidor. El usuario elige delegación → competición → grupo → equipo; se importan plantilla (nombre, dorsal) y calendario UNA vez a nuestra base de datos y después la app solo usa nuestra base de datos. Botón opcional «Actualizar desde la RFAF» para refrescar calendario y plantilla. **El usuario acepta el riesgo legal a sabiendas.** Mitigaciones: solo bajo demanda y por equipo, sin rastreo, ritmo bajo, User-Agent honesto, campos mínimos, importador aislado, entrada manual siempre disponible y, opcionalmente, pedir permiso a la RFAF (D-19).
- **Alternativas descartadas.** Copiar y pegar o bookmarklet (demasiado difícil para entrenadores no técnicos); solo entrada manual.
- **Consecuencias.** El importador puede romperse si cambia la web de la RFAF; se prueba con fixtures guardados y nunca bloquea el resto de la app.
- **Modificada por D-28 (2026-12-09).** Ya no se navega delegación → competición → grupo → equipo: el administrador importa cada equipo a partir de las URLs de la RFAF.

### D-07 · Acceso de las familias con enlace secreto

- **Contexto.** Las familias quieren ver calendario y estadísticas sin gestionar cuentas.
- **Decisión.** Enlace secreto de solo lectura por equipo con un token largo y aleatorio (p. ej., `/familias/<token>`), regenerable por el entrenador o el administrador. Sin login. Ven el calendario y las estadísticas del equipo (alcance exacto en D-16).
- **Alternativas descartadas.** Usuario y contraseña compartidos («12345»): adivinables, datos de menores y no revocables.
- **Consecuencias.** Regenerar el token revoca el acceso al instante; las páginas de familias no se indexan.

### D-08 · Jugadores: dorsal por equipación, posición opcional, invitados

- **Contexto.** El equipo tiene dos equipaciones con dorsales distintos y a veces juegan jugadores de otros equipos.
- **Decisión.** El nombre es obligatorio. El dorsal se modela por equipación. Sin posiciones. Se pueden añadir jugadores invitados solo para un partido.
- **Alternativas descartadas.** Un único dorsal por jugador; posiciones.
- **Consecuencias.** El partido registra qué equipación se usa. La foto de la ficha federativa queda aplazada (D-17).
- **Enmienda (paso 1.6, 2026-12-10).** Se añade una posición **opcional** por jugador: portero, defensa, medio o delantero (`GK`, `DEF`, `MID`, `FWD`; en pantalla PT, DEF, MED y DEL). Un jugador sin posición es válido. La plantilla se puede ordenar por posición (de portero a delantero o al revés, los jugadores sin posición siempre al final), por dorsal de una equipación o a mano. «Sin posiciones» deja de valer; el resto de la decisión no cambia. Detalle en D-36.

### D-09 · Formato de partido configurable

- **Contexto.** Fútbol 7 y fútbol 11 tienen jugadores y tiempos distintos.
- **Decisión.** Por equipo (y modificable en cada partido): jugadores en el campo, número de periodos y duración del periodo. Los valores predefinidos solo son sugerencias: F7 = 7 jugadores, 2×30'; F11 = 11 jugadores, 2×45'.
- **Alternativas descartadas.** Formato fijo (como el 11×45 de la referencia, D-15).
- **Consecuencias.** El cálculo de minutos no asume ningún formato.

### D-10 · Reglas de cambios configurables

- **Contexto.** En F7 hay cambios ilimitados con reentrada; en F11, no.
- **Decisión.** Por equipo: reentrada sí/no y número máximo de cambios (cifra o ilimitado). Por defecto: F7 con reentrada e ilimitados; F11 sin reentrada y límite que fija el entrenador. Las reglas avisan, nunca bloquean las correcciones manuales.
- **Alternativas descartadas.** Reglas que bloquean.
- **Consecuencias.** El dominio devuelve avisos junto al resultado, no errores.

### D-11 · Partido en vivo basado en eventos

- **Contexto.** El reloj debe sobrevivir a recargas y al bloqueo de pantalla, y los cambios olvidados se apuntan después.
- **Decisión.** Alineación inicial; reloj con pausa y reanudación manuales, fin de periodo y el siguiente periodo empieza en 0; se puede deshacer un fin de periodo accidental. Los jugadores solo suman minutos con el reloj en marcha. La vista en vivo muestra el tiempo acumulado de cada jugador y resalta con color a los que menos llevan. Cambios en vivo o a mano después con un minuto manual. Eventos que solo se añaden (alineación, inicio/pausa/reanudación/fin de periodo, cambio, gol y correcciones como eventos nuevos); minutos derivados de eventos → intervalos; reloj calculado a partir de instantes guardados; wake lock.
- **Alternativas descartadas.** Contador en memoria; editar o borrar eventos.
- **Consecuencias.** Historial completo y auditable; cualquier vista se recalcula desde los eventos.

### D-12 · Primero sin conexión

- **Contexto.** En los campos suele faltar cobertura.
- **Decisión.** El partido en vivo funciona sin conexión: los eventos se guardan en local (IndexedDB) y se sincronizan al volver la red. Un único dispositivo registra cada partido. La importación de la RFAF y la administración necesitan conexión.
- **Alternativas descartadas.** App solo en línea; edición simultánea desde varios dispositivos.
- **Consecuencias.** Sin conflictos de fusión: cada partido tiene un único escritor.

### D-13 · Goles y marcador

- **Contexto.** El informe necesita el resultado y los goleadores.
- **Decisión.** Gol propio = goleador + minuto (los invitados pueden marcar). Gol rival = solo minuto. Marcador derivado. Sin asistencias.
- **Alternativas descartadas.** Asistencias; goleadores del rival.
- **Consecuencias.** Datos mínimos del rival.

### D-14 · Informe de minutos en PDF

- **Contexto.** El club pide los minutos al terminar el partido, normalmente por WhatsApp.
- **Decisión.** PDF generado en el cliente (funciona sin conexión) y compartido con la Web Share API con archivo; si no está disponible, se descarga.
- **Alternativas descartadas.** PDF generado en el servidor (necesita red).
- **Consecuencias.** La librería de PDF va en el cliente; se elige en el paso 1.10 (D-40).
- **Enmienda (2026-12-14, paso 1.10).** El informe lleva el resultado final pero no los goleadores: es solo de minutos por jugador y periodo. Decisión del usuario al diseñar el paso 1.10; el PDF no lista goles. Los goleadores siguen guardándose y mostrándose en la consola (D-13, D-34).

### D-15 · `gestorMinutosRFAF` solo como referencia de ideas

- **Contexto.** Se estudió `github.com/jpersan07/gestorMinutosRFAF`: datos solo manuales, 11×45 fijo, basado en eventos y reloj por instantes.
- **Decisión.** Se reutilizan ideas, nunca código: el repositorio no tiene licencia.
- **Alternativas descartadas.** Partir de su código.
- **Consecuencias.** Todo el código se escribe desde cero.

### D-18 · Cuentas de entrenadores: una por entrenador

- **Contexto.** Abierta desde el paso 0.1 y cerrada al empezar el paso 1.5, antes de diseñar Auth y RLS. D-05 exige roles y aislamiento por equipo.
- **Decisión.** Cada entrenador tiene su propia cuenta, dada de alta a mano por el administrador; no hay registro público (respuesta del usuario el 2026-12-10).
- **Alternativas descartadas.** Una cuenta compartida del club: sin identidad por persona no hay aislamiento por equipo con RLS, cualquiera con la contraseña vería y editaría todos los equipos y no se podría retirar el acceso a una sola persona.
- **Consecuencias.** RLS filtra por el usuario autenticado y su relación con cada equipo. Retirar el acceso a un entrenador no afecta a los demás. Se puede saber qué cuenta registró cada evento si más adelante hace falta.

### D-19 · Solicitar permiso a la RFAF

- **Contexto.** Abierta desde D-06 y cerrada al empezar el paso 0.6, antes de la primera petición a `rfaf.es`. El `robots.txt` de la RFAF tiene `Disallow: /` para bots genéricos y el aviso legal prohíbe la reproducción sin autorización.
- **Decisión.** No se solicita permiso a la RFAF (respuesta del usuario el 2026-12-09). El importador se apoya solo en las mitigaciones de D-06: bajo demanda y para un equipo, sin rastreo, a ritmo bajo, con un User-Agent honesto y con los campos mínimos, en código de servidor aislado. El uso es privado y cerrado dentro del club.
- **Alternativas descartadas.** Pedir permiso y esperar la respuesta antes de hacer ninguna petición (bloquea el paso 0.6 sin plazo). Pedir permiso y seguir mientras tanto (el usuario prefiere no abrir esa vía).
- **Consecuencias.** Se mantiene el riesgo legal que el usuario aceptó en D-06. Si la RFAF se opone o bloquea el acceso, el importador se desactiva y la app sigue funcionando con entrada manual (D-04). Las mitigaciones de D-06 dejan de ser opcionales: el adaptador las aplica y sus pruebas las comprueban.

### D-20 · Versionar `AGENTS.md`

- **Contexto.** Abierta desde el paso 0.1 y cerrada en el paso 0.2. Las versiones recientes de `create-next-app` pueden generar un `AGENTS.md` con instrucciones para agentes.
- **Decisión.** `AGENTS.md` se versiona en el repositorio (confirmación del usuario el 2026-12-03).
- **Alternativas descartadas.** Ignorarlo en `.gitignore` como archivo local de cada persona.
- **Consecuencias.** Cualquier agente que lea `AGENTS.md` recibe las mismas reglas del proyecto. Debe mantenerse alineado con `CLAUDE.md`, que sigue siendo la guía principal; si se cambia una regla en uno, se revisa el otro en el mismo commit. `CLAUDE.md` empieza con `@AGENTS.md`, así que Claude Code también carga las reglas de Next.js que `next dev` mantiene en `AGENTS.md`; el puntero de `AGENTS.md` a `CLAUDE.md` es un enlace normal (sin `@`) para no crear un bucle de importación.

### D-21 · Herramientas del esqueleto (paso 0.2)

- **Contexto.** El paso 0.2 fija las herramientas con las que se construye el resto. Se generó con `create-next-app@16.5.0` y se aplicaron las decisiones confirmadas del paso.
- **Decisión.**
  - Node `>=22.22.2` y `pnpm@11.25.0` fijados (`.nvmrc`, `engines`, `packageManager`); `minimumReleaseAge` de pnpm se mantiene por defecto; sin Prettier.
  - TypeScript `~6.0` con `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride` y `noFallthroughCasesInSwitch`; alias `@/*` → `src/*`.
  - `lint` ejecuta `eslint` (no `next lint`); `typecheck` ejecuta `next typegen && tsc --noEmit` porque los tipos de rutas se generan y no se versionan.
  - Vitest con jsdom y Testing Library; Playwright solo con Chromium móvil (Pixel 7), contra `pnpm build && pnpm start` en el puerto 3100.
  - Reglas de capas con `@typescript-eslint/no-restricted-imports` por carpeta, sin dependencias nuevas, probadas con ESLint desde Vitest. Entre carpetas solo se importa con `@/`; `../` está prohibido en `src/`. El dominio no puede usar `Date.now()` ni `new Date()` sin argumentos.
  - Sin `next/font` ni imágenes de ejemplo: lo visual lo deciden los pasos D.1 y D.2.
- **Alternativas descartadas.** `eslint-plugin-boundaries` (dependencia extra); la regla base `no-restricted-imports` (no distingue `import type`); un archivo de ejemplo que infringe las reglas dentro de `src/` (rompería `pnpm lint`).
- **Consecuencias.** Las reglas de arquitectura fallan en `pnpm lint` y están protegidas por `pnpm test`. El tamaño del PR superó el umbral de 400 líneas con la excepción autorizada por D-01.

### D-23 · Raíz de composición de la aplicación

- **Contexto.** Abierta desde el paso 0.2 y cerrada en el paso 1.5, al conectar la primera pieza real. `src/app/` no puede importar `@/infrastructure` (D-21), pero alguien debe ensamblar los adaptadores y los casos de uso.
- **Decisión.** Una carpeta propia, `src/composition/`, con su propia capa en las reglas de ESLint (respuesta del usuario durante el diseño, 2026-12-10).
  - Contiene `index.ts` (la fachada que usan las páginas y las Server Actions), `session.ts` (el cliente de sesión por petición, a partir de las cookies), `proxy.ts` (la renovación de sesión del Proxy) y `admin.ts` (el cableado de la administración).
  - Todos sus módulos son solo de servidor (`import "server-only"`).
  - Puede importar dominio, aplicación e infraestructura, pero no React, los SDK de almacenamiento (`@supabase/*` queda en infraestructura) ni `@/app`. Solo la importan `src/app/` y `src/proxy.ts`: dominio, aplicación e infraestructura no pueden. `src/proxy.ts` queda sometido a las mismas reglas que `src/app/`.
  - Construye los adaptadores por petición, con las cookies de esa petición. Nada se guarda entre peticiones, salvo el cliente de clave secreta, que se crea una sola vez y solo cuando un administrador llega a un adaptador de cuentas.
- **Alternativas descartadas.** Un módulo de servidor dentro de `src/application/` (la aplicación importaría infraestructura y se rompería la regla de dependencias); ensamblar en cada página (duplica el cableado y deja a la UI al lado de los adaptadores); una excepción puntual de ESLint para `src/app/` (habría que revisarla página a página).
- **Consecuencias.** Las páginas y las acciones llaman a `@/composition` y reciben casos de uso ya cableados. Una prueba de arquitectura (`tests/architecture/layer-boundaries.test.ts`) fija quién puede importar la composición, así que quitar la regla hace fallar `pnpm test`. Los pasos siguientes añaden su cableado aquí. Ver D-35.

### D-24 · Interfaz limitada a tipos del dominio

- **Contexto.** Abierta desde el paso 0.2 y cerrada en el paso 1.6, al construir la primera interfaz que necesita valores del dominio (límites del formato, posiciones, modos de orden, límites del dorsal). La regla de ESLint solo deja a `src/app/` importar tipos de `@/domain`.
- **Decisión.** Se mantiene la regla tal cual. Los valores que la interfaz necesita en tiempo de ejecución llegan por `src/application/team/presentation.ts`, que los reexporta (`FORMAT_BOUNDS`, `SHIRT_NUMBER_BOUNDS`, `POSITIONS`, `SORT_MODES`, `NAME_MAX_LENGTH` y los tipos `Position` y `SortMode`). Es el mismo patrón que `format-options.ts` en el paso 1.5.
- **Alternativas descartadas.** Relajar la regla para permitir valores del dominio en `src/app/` (se perdería la frontera que D-21 y D-23 protegen; cada importación nueva sería una excepción más).
- **Consecuencias.** Un valor nuevo del dominio que la interfaz necesite se añade a `presentation.ts` con su prueba; una prueba estática (S-TSP-12) y `pnpm lint` fallan si una pantalla importa valores del dominio directamente.

### D-25 · Supabase local y migraciones (paso 0.3)

- **Contexto.** El paso 0.3 levanta el stack local de Supabase y fija las convenciones de migraciones y de variables de entorno. No hay tablas de dominio todavía.
- **Decisión.**
  - CLI de Supabase como `devDependency` con versión exacta (`supabase@3.5.0`; se exige 3.x ≥ 3.3.0 porque `supabase config convert` aparece en 3.1 y las versiones recientes generan `config.jsonc`). Los scripts `db:start`, `db:stop`, `db:reset` y `db:status` llaman a ese binario local (pnpm añade `node_modules/.bin` al PATH del script). No hay `minimumReleaseAgeExclude` para `supabase`.
  - `supabase/config.toml` (generado por `supabase init`, convertido de `config.jsonc` y sin comentarios de plantilla): `project_id = "gestiona-equipo"`, puertos por defecto (API 54321, base de datos 54322, Studio 54323, correo de pruebas 54324), Postgres 17, registro público desactivado (`enable_signup = false`, D-05), `analytics` y `storage` desactivados (sin fotos ni documentos hasta cerrar D-17) y semilla desactivada hasta el paso 1.6 (solo datos ficticios, D-17). Los secretos solo se escriben como `env(...)`.
  - Primera migración (`baseline`): esquema `app_private` (no expuesto por la API: no está en `[api] schemas` y se le retiran los permisos a `anon` y `authenticated`) y la función `app_private.set_updated_at()` para disparadores, con `search_path` vacío y sin `EXECUTE` para los roles de la API. Sin tablas de dominio.
  - Nombres de migración `<14 dígitos UTC>_<snake_case>.sql`. Toda tabla creada en `public` debe activar RLS en el mismo archivo; una prueba estática lo comprueba (límites: no entiende SQL dinámico ni `create table ... as`).
  - Variables de entorno solo de servidor: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` (claves nuevas `sb_publishable_`/`sb_secret_`), nunca con `NEXT_PUBLIC_`. `.env.example` solo lleva los nombres.
  - Las pruebas estáticas de `tests/infra/` (sin Docker ni red) protegen todo lo anterior; `pnpm test` las ejecuta.
- **Alternativas descartadas.** CLI global (versión distinta en cada máquina); `config.jsonc` (el resto del ecosistema y la documentación usan TOML); nombres `NEXT_PUBLIC_` (exponen claves al navegador); tablas de dominio ya (no hay paso que las use; cada tabla llega con su paso); dependencia de un analizador TOML o SQL (una función pequeña basta para estos archivos).
- **Consecuencias.** `pnpm db:start` necesita Docker. Las claves locales salen de `pnpm exec supabase status -o env` y se copian a `.env.local` (ignorado). Las migraciones siguientes añaden su RLS en el mismo archivo. Postgres alojado: la versión por defecto de Supabase es la 17, según el changelog de Supabase (https://supabase.com/changelog/46080-self-hosted-supabase-upgrading-from-pg-15-to-17-breaking-change), igual que la local. El paso 0.5 ejecuta igualmente `SHOW server_version;` sobre el proyecto alojado como comprobación final. Los puertos por defecto chocan con cualquier otro proyecto de Supabase local que esté levantado: hay que pararlo antes de `pnpm db:start`. D-23 pasa al paso 1.5. El CLI 3.5.0 llama `[local_smtp]` a la sección del servidor de correo de pruebas que antes se llamaba `[inbucket]`.

### D-26 · Integración continua (paso 0.4)

- **Contexto.** Hasta ahora ninguna puerta automática comprueba que la rama compila y pasa las pruebas; el paso 0.5 (despliegue) depende de ello. El usuario quiere un único estándar de CI compartido entre sus proyectos (`ignacio-freelance`, Worth4Team y este); el cambio se adoptó tras la verificación del paso.
- **Decisión.**
  - Un único flujo `.github/workflows/ci.yml` con dos trabajos paralelos e independientes (sin `needs`) en `ubuntu-latest`: `checks` (`timeout-minutes: 15`) y `e2e` (`timeout-minutes: 20`). Se ejecuta en `pull_request` y `push` a `main` y en `workflow_dispatch`; no se usa `pull_request_target`.
  - `checks`: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build`, cada uno en su paso; el primero que falla detiene el trabajo.
  - `e2e`: instalación, caché de `~/.cache/ms-playwright` con clave `runner.os` + hash de `pnpm-lock.yaml`, `pnpm exec playwright install --with-deps chromium` y `pnpm test:e2e`. Si falla, sube `test-results/` como artefacto `playwright-test-results` (7 días). `playwright.config.ts` usa `retries: 2` y `trace: "on-first-retry"` solo en CI, para que el artefacto lleve trazas.
  - Las versiones salen del repositorio: Node con `node-version-file: .nvmrc` (22), sin `node-version` literal, y pnpm con `pnpm/action-setup` sin `version`, que lee `packageManager` (`pnpm@11.25.0`). `pnpm/action-setup` va antes de `actions/setup-node` para que `cache: pnpm` encuentre pnpm.
  - Permisos `contents: read`, sin secretos. Concurrencia por flujo y referencia (`${{ github.workflow }}-${{ github.ref }}`) con `cancel-in-progress: true`.
  - Acciones fijadas por etiqueta mayor (`@vN`), sin `dependabot`. Versiones comprobadas el 2026-12-03 contra sus etiquetas publicadas: `actions/checkout` v7, `actions/setup-node` v7, `pnpm/action-setup` v6, `actions/cache` v6 y `actions/upload-artifact` v7.
  - `NEXT_TELEMETRY_DISABLED: "1"` en ambos trabajos (los dos ejecutan `next build`); es la única adición propia del proyecto al estándar.
  - Una prueba estática en `tests/infra/ci-workflow.test.ts` (sin red ni dependencias nuevas, con `tests/infra/helpers/workflow.ts`) lee el flujo como texto y falla si se incumple cualquiera de las reglas anteriores.
- **Alternativas descartadas.** Un único trabajo `verify` sin e2e (versión inicial; descartada al adoptar el estándar común); fijar acciones por SHA con `dependabot` (más mantenimiento del que compensa hoy); matriz de versiones de Node (el proyecto fija una); `pull_request_target` (corre con token de escritura sobre código de bifurcaciones); una dependencia de analizador YAML (una función pequeña basta, como en D-21 y D-25).
- **Consecuencias.** Protección manual de la rama `main` en GitHub (a cargo de la persona): conjunto de reglas que restringe borrados, bloquea los `force push`, exige PR con 0 aprobaciones, exige los comprobantes `checks` y `e2e` y exige la rama al día antes de fusionar. La prueba de que la CI funciona es ver `checks` y `e2e` en verde en el PR de la fase tras el `push`. Las versiones mayores de las acciones se volverán a comprobar cuando haga falta actualizarlas; `.nvmrc` (22) y `engines` no se tocan. El paso 0.5 ya no decide si hay e2e en CI; solo añade la prueba de humo contra la URL desplegada.
- **Enmienda (paso 1.5, 2026-12-10).** Con la base de datos y el acceso ya existen pruebas que necesitan Supabase local, así que la CI pasa de dos a tres trabajos paralelos e independientes, sin `needs` y sin `secrets.`: `checks` (sin cambios), `e2e` (ahora con `timeout-minutes: 25`, que arranca `pnpm db:start` y exporta las variables `SUPABASE_*` de la pila local con `scripts/local-supabase-env.ts` antes de `pnpm test:e2e`) y `db` (`timeout-minutes: 15`: `pnpm db:start` y `pnpm test:db`, que ejecuta las pruebas pgTAP con el CLI fijado). `tests/infra/ci-workflow.test.ts` valida los tres trabajos. La protección de `main` debe exigir también el comprobante `db`. El resto de la decisión no cambia.

### D-27 · Despliegue en Vercel y Supabase (paso 0.5)

- **Contexto.** El paso 0.5 publica la app todavía vacía con datos y funciones en la UE y despliegue continuo desde `main`. Los proyectos, secretos, variables y el entorno de GitHub los crea la persona a mano; el agente solo deja en el repositorio los artefactos y sus pruebas estáticas.
- **Decisión.**
  - Vercel plan Hobby, con Git integration (cada fusión en `main` despliega) y `vercel.json` mínimo que fija `regions: ["fra1"]` (Fráncfort). Supabase plan Free en `eu-central-1` (Fráncfort; ver la enmienda de 2026-12-14). Protección Standard de Vercel activa.
  - Migraciones: `.github/workflows/migrations.yml` se ejecuta en `push` a `main` con filtro de rutas (`supabase/migrations/**` y el propio flujo) y en `workflow_dispatch`. Ejecuta `pnpm exec supabase link` y `pnpm exec supabase db push --remote` con el CLI fijado en 3.5.0 (D-25). Concurrencia `migrations` sin cancelación. Nunca ejecuta `db reset`.
  - Secretos en el GitHub Environment `production`, limitado a la rama `main` y sin revisores obligatorios: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` y `SUPABASE_PROJECT_ID`, expuestos solo a los pasos `link` y `db push`, nunca al `install`. La URL de producción es la variable de repositorio no secreta `PRODUCTION_URL`.
  - Prueba de humo: `.github/workflows/smoke.yml` se dispara con `repository_dispatch` `vercel.deployment.success` (solo si `client_payload.environment == 'production'`) y a mano con `workflow_dispatch` (entrada `url` opcional). El destino es `inputs.url || vars.PRODUCTION_URL`, nunca la URL del evento, y no usa secreto de elusión de la protección. Ejecuta `pnpm test:smoke` (Playwright con `--grep @smoke`); `BASE_URL` vacío hace fallar la ejecución antes de probar nada (`resolveE2eTarget`), sin respaldo local.
  - Variables de Vercel solo de servidor: `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`, sin `NEXT_PUBLIC_`. `SUPABASE_SECRET_KEY` se aplaza al paso 1.5 (y en producción faltó hasta el 2026-12-14; ver la enmienda).
  - Las migraciones y el despliegue de Vercel corren en paralelo, así que desde el paso 1.5 cada migración debe ser compatible hacia atrás con el código desplegado (ampliar y después contraer).
  - Contratos estáticos en `tests/infra/` para `vercel.json`, ambos flujos, invariantes comunes a todos los flujos y el escaneo de secretos.
- **Alternativas descartadas.** CLI de Supabase con `supabase/setup-cli` (otra versión que mantener, aparte de la de D-25); `workflow_run` tras la CI para migrar (la ruleset ya exige `checks` y `e2e` antes de fusionar); secretos de repositorio en lugar de Environment (legibles desde cualquier rama del repositorio); revisor obligatorio en el Environment (aprobación manual en cada ejecución); usar `client_payload.url` como destino (bajo la protección Standard la URL generada puede devolver 401 y no se admite secreto de elusión); ejecutar toda la suite e2e contra producción (futuros flujos escribirían datos).
- **Consecuencias.**
  - Riesgo asumido: el plan Hobby de Vercel es solo para uso no comercial; si el uso del club se considera comercial habrá que pasar a Pro.
  - Supabase Free pausa el proyecto tras un periodo de inactividad y no incluye copias de seguridad. **Enmendada el 2026-12-14 (D-41):** ya no se exige pasar a Pro antes de guardar datos reales de menores; se mantiene Free y la puerta pasa a ser una copia cifrada fuera de la plataforma con restauración probada. D-17 sigue abierta.
  - Hasta crear a mano el Environment `production`, los secretos y la variable `PRODUCTION_URL`, no se puede fusionar el PR (la fusión lanza las migraciones). `repository_dispatch` solo se dispara si el flujo está en la rama por defecto; si el primer despliegue no lo lanza, se usa `workflow_dispatch`.
  - Verificación en el paso: el CLI 3.5.0 exige `--remote` para que `db push` apunte al proyecto enlazado (por defecto es local) y `--yes` para cambios alojados; ver el registro de desviaciones del ROADMAP.
  - **Enmienda del 2026-12-14 (región).** El proyecto de producción estaba en `eu-west-2` (Londres, fuera de la UE) y no en `eu-central-1`, contra lo escrito aquí y en la regla 11 de CLAUDE.md; se descubrió en la primera ejecución de `Backup`. Se recreó en `eu-central-1` (Fráncfort) con `migrations.yml`, se rehizo la cuenta de administrador, se actualizaron los secretos de producción (`SUPABASE_PROJECT_ID`, `SUPABASE_DB_PASSWORD`, `SUPABASE_BACKUP_DB_URL`) y las variables de Vercel, y se eliminó el proyecto de Londres. El `SUPABASE_ACCESS_TOKEN` es nuevo y está acotado al proyecto nuevo (el anterior se revocó). `SUPABASE_SECRET_KEY` se añadió a Vercel (solo Producción, sensible). Ajustes de acceso a datos del proyecto: Data API activada, concesiones automáticas (`grants`) en tablas nuevas **desactivadas** y RLS automática en tablas nuevas **activada**.

### D-28 · El administrador importa los equipos desde URLs de la RFAF

- **Contexto.** Durante el paso 0.6 la captura real se hizo con URLs que el usuario copió tras navegar a mano por rfaf.es: el calendario (`NFG_VisCalendario_Vis`, que trae todas las jornadas de la temporada) y el equipo (`NFG_VisEquipos`). Las páginas de listas (delegación, competición, grupo) no se capturaron. El usuario, como administrador (D-05), ya da de alta a mano a los entrenadores.
- **Decisión.** El administrador carga cada equipo pegando las URLs de la RFAF del calendario y del equipo. El importador no navega por las páginas de listas. Modifica D-06 en ese punto; el resto de D-06 (importación única, mitigaciones, entrada manual) sigue vigente. Las URLs (con sus códigos públicos) se guardan para poder refrescar sin volver a navegar.
- **Alternativas descartadas.** Navegación delegación → competición → grupo → equipo para cualquier entrenador (D-06 original): más peticiones por importación (de 10 a 15 frente a unas 4), más parsers frágiles y entrada de datos de menores sin control del administrador.
- **Consecuencias.** El administrador controla qué equipos y qué datos entran. Una importación mide 4 peticiones (2 páginas y 2 redirecciones dentro del mismo host). Cada equipo nuevo y cada temporada (los códigos cambian) pasan por el administrador. Si en el futuro hace falta la navegación, se añade dentro del adaptador sin tocar el núcleo (D-04). Quién puede pulsar «Actualizar desde la RFAF» se decide en la Fase 2.

### D-29 · Dirección visual: «Pizarra táctica»

- **Contexto.** Paso D.1. D-21 dejó la tipografía y lo visual para los pasos D.1 y D.2. El uso principal es en la banda del campo, de pie, con una mano, a pleno sol y con prisa.
- **Decisión.** El usuario eligió «Pizarra táctica» (2026-12-09) en la ronda de decisión de `impeccable`. El detalle está en `DESIGN.md`.
  - El partido en vivo es una pizarra magnética: un campo de fieltro verde ocupa el centro y cada jugador es una ficha imantada con su dorsal, sus minutos y su diferencia con el reparto justo.
  - Un cambio se hace tocando una ficha del banquillo y después una del campo.
  - Tema claro por defecto (pleno sol) y tema oscuro de pizarra para partidos con focos.
  - El amarillo de rotulador se reserva para «necesita minutos» y siempre va con una señal que no depende del color: anillo discontinuo, orden y cifra.
  - Una sola familia tipográfica: Archivo variable (pesos y anchuras), con cifras tabulares, alojada en el propio proyecto (licencia OFL).
- **Alternativas descartadas.**
  - «Ficha técnica» (prensa deportiva; fue la asignada por el sorteo).
  - «Talonario de cupones».
  - «Panel de salidas».
  - El estándar de la categoría: app oscura de tarjetas con acento lima, que sufre a pleno sol.
- **Consecuencias.** D.2 convierte los tokens de `DESIGN.md` en el sistema de diseño de la aplicación, con contraste AA comprobado. La aplicación usará Archivo alojada en el propio proyecto (cómo cargarla en Next.js se decide en D.2). El umbral de «necesita minutos» queda provisional hasta el paso 1.8. **Enmendada el 2026-12-15 (D-42):** la dirección, la tipografía y la disposición no cambian; sí las partes de paleta: el tema oscuro pasa de gris verdoso a azul marino nocturno y el amarillo se declara exclusivo de «necesita minutos» también para avisos e insignias.

### D-30 · Sistema de diseño: tokens, tema, fuente y muestrario (paso D.2)

- **Contexto.** Paso D.2. D-29 fijó la dirección y D-21 dejó para D.2 cómo cargar la tipografía. Hacía falta convertir los tokens de `DESIGN.md` en código, con contraste comprobado y sin depender de la pantalla de referencia.
- **Decisión.**
  - **Fuente.** Archivo variable con `@font-face` en `globals.css` (dos archivos con `unicode-range`, pesos 100–900, anchura 62–125 %, `font-display: swap`), servida desde `public/fonts/` y con precarga solo de la parte latina desde `layout.tsx`. Ninguna petición a fuentes de terceros.
  - **Tokens.** Variables CSS de `:root` con los nombres de `DESIGN.md` (más `--felt-2`, `--shadow`, `--lift` y `--line-strong`), expuestas a Tailwind con `@theme inline` para que cada utilidad lea la variable en el punto de uso. Un `@utility type-*` por rol tipográfico.
  - **Tema.** Sigue `prefers-color-scheme`; `[data-theme="light"|"dark"]` lo fuerza en cualquier elemento, no solo en `html`. El muestrario lo pone en un contenedor (`ThemeScope`) para que el servidor pinte el tema correcto sin parpadeo ni script. `?theme=` fija el tema inicial; automático quita el atributo. No se guarda la elección (se decide en el paso de ajustes). El `theme-color` del navegador sigue solo al sistema.
  - **Muestrario.** Ruta pública `/muestrario` con `robots: noindex`, datos ficticios y sin etiqueta `@smoke`.
  - **Componentes.** `src/app/_components/<nombre>/`, presentacionales, con datos simples por props (`owed` es un booleano: el umbral sigue en el dominio, paso 1.8), sin reloj ni RFAF ni fotos.
  - **Contraste.** Un test de Vitest (sin dependencias nuevas) lee `globals.css` y comprueba una lista de pares en los dos temas: 4,5:1 para texto y 3:1 para texto grande y elementos no textuales.
  - **Cuatro decisiones de contraste** (confirmadas por el usuario tras el diseño):
    1. Foco blanco (`on-felt`) dentro del campo; azul fuera. El azul medía 1:1 contra el fieltro claro.
    2. Nuevo token `--line-strong` (claro `#7d877e`, oscuro `#7f8a84`) para los contornos de control; `--line` queda para separadores.
    3. Los minutos del imán (19 px, peso 800) se aceptan como texto grande con AAA (5,25:1 y 6,63:1); un test bloquea ≥ 19 px y peso ≥ 700. No se oscurecen los imanes.
    4. El aro de los imanes del banquillo en oscuro (2,32 a 2,79:1; con D-42, 3,50:1 el rojo y 2,70:1 el azul) es solo una señal de apoyo; el portero lleva además la marca «PT». Se mantiene la regla de los mismos imanes en ambos temas.
  - **Botón de cambio.** El rótulo es siempre «Cambio»; el estado armado se comunica con `aria-pressed` y el aspecto (corrige `DESIGN.md`, que decía «Cancelar»).
- **Alternativas descartadas.** `next/font/local` (sin `unicode-range` por archivo ni eje de anchura); `light-dark()` (no cubre sombras); CSS Modules para los imanes; poner `data-theme` en `html` desde un efecto (parpadeo); `useSearchParams` (exige Suspense); oscurecer los imanes para un AAA de 7:1; subir `--line` en lugar de crear `--line-strong` (engrosaría separadores y marco).
- **Consecuencias.** **Enmendada el 2026-12-15 (D-42):** los valores de los tokens de color cambian (`--line-strong` pasa a `#707e94` en claro y `#6d7f9b` en oscuro, y los ratios de las cuatro decisiones de contraste se miden de nuevo; ver `DESIGN.md`); los nombres, el mecanismo de tema, la fuente y el muestrario siguen igual. Cualquier cambio de token que baje un par del umbral rompe `pnpm test`. Los pasos siguientes usan `src/app/_components/` y los tokens, no la referencia. El tema no se guarda hasta que haya ajustes. El botón de fin de periodo del reloj se pospone al paso 1.6.

### D-31 · Equipo, formato y reglas de cambios en el dominio (paso 1.1)

- **Contexto.** Paso 1.1. D-09 y D-10 fijan formato y reglas de cambios configurables; faltaba concretar límites, presets, errores y cómo se congela el formato de un partido.
- **Decisión.**
  - **Presets.** F7 = 7 jugadores, 2×30', reentrada, cambios ilimitados; F8 = 8, 2×30', reentrada, ilimitados; F11 = 11, 2×45', sin reentrada, límite sin fijar. Son sugerencias congeladas (`Object.freeze` en profundidad).
  - **Límites del formato.** Jugadores en el campo 1–11, periodos 1–4 y minutos por periodo 1–60, todos enteros. El máximo de cambios limitado es un entero ≥ 1 sin límite superior.
  - **Límite de cambios.** Tres casos: `unlimited` (elección explícita), `limited` con `max` y `unset` (el entrenador aún no ha elegido). Tanto `unset` como `unlimited` significan «sin avisos por número de cambios»; no se convierten en número.
  - **Equipo.** `id` y `name` se recortan y no pueden quedar vacíos; el nombre admite 60 caracteres como máximo. El formato es obligatorio y explícito al crear el equipo (lo elige el administrador del club); no hay formato por defecto y un formato ausente es un error en el campo `format`.
  - **Errores como valores.** Cada operación devuelve `Result` con todos los errores de campo (`required`, `not-integer`, `out-of-range`, `not-boolean`, `unknown-kind`), nunca excepciones. El importador de la RFAF mantiene sus excepciones propias (D-06).
  - **Actualizaciones inmutables.** `renameTeam` y `changeTeamFormat` devuelven un equipo nuevo y no tocan el original.
  - **Instantánea por partido.** `resolveMatchFormat(formatoDelEquipo, cambios?)` combina campo a campo (el límite de cambios se sustituye entero), valida y devuelve un formato congelado. Un cambio posterior del equipo no altera una instantánea ya resuelta; el paso 1.7 la guarda con el partido.
- **Alternativas descartadas.** Un formato por defecto al crear el equipo; `number | null` para el límite de cambios; lanzar excepciones; fusión profunda del límite; un código de error propio para el nombre largo (se reutiliza `out-of-range` con `max`).
- **Consecuencias.** Las pantallas leen `min` y `max` de cada error para sus mensajes. Los avisos de cambios (D-10) los generará un paso posterior; este solo modela las reglas. Los límites del formato quedan en `FORMAT_BOUNDS`, única fuente de verdad.

### D-32 · Jugadores, equipaciones, dorsales e invitados en el dominio (paso 1.2)

- **Contexto.** Paso 1.2. D-08 fija el dorsal por equipación, sin posiciones, y los invitados de un solo partido; faltaba concretar el modelo de equipaciones, los límites, los errores y la dependencia entre módulos.
- **Decisión.**
  - **Equipaciones en el equipo.** `Team.kits` es obligatorio al crear el equipo (sin equipación por defecto), con al menos una y sin máximo. El `id` es único (se compara recortado) y el nombre también (recortado y sin distinguir mayúsculas); ambos máximos de 60 caracteres. Quitar la última equipación se rechaza. `addKit`, `renameKit` y `removeKit` devuelven un equipo nuevo.
  - **Cambio incompatible de `createTeam`.** El equipo del paso 1.1 no tenía equipaciones; ahora `createTeam({ id, name, format, kits })` las exige. No hay consumidores externos todavía.
  - **Dorsal.** Opcional, entero de 1 a 99, uno por equipación (`Record` de id de equipación a número, clave ausente = sin dorsal). No es único: dos jugadores pueden compartirlo y un jugador puede repetirlo entre equipaciones o usar otro distinto en cada una.
  - **Jugador.** `{ id, teamId, name, shirtNumbers }`; nada más (D-08, D-17). `createPlayer` recibe el equipo, toma de él el `teamId` y comprueba que las equipaciones existan.
  - **Poda atómica.** El equipo no guarda jugadores. `removeKitAndPrune(team, players, kitId)` en el módulo `player` quita la equipación y borra su dorsal solo a los jugadores de ese equipo; si falla, nada cambia. **Enmienda (paso 1.6): la poda desaparece.** `removeKit` pasa a llamarse `archiveKit` y `removeKitAndPrune` y `pruneKitNumbers` se eliminan: archivar una equipación no borra dorsales (D-36), y la regla de «al menos una equipación» cuenta solo las activas.
  - **Invitado.** `GuestPlayer` es un tipo aparte, ligado a un único partido (`matchId` opaco, inmutable), con dorsal opcional sin equipación y sin equipo ni origen. Esta capacidad no lo convierte en jugador del equipo.
  - **Errores.** El modelo de errores pasa a `src/domain/shared/field-error.ts`. Códigos nuevos: `unknown-kit`, `duplicate` (un único código para ids y nombres de equipación repetidos) y `mismatch` (jugador de otro equipo). Campos nuevos: `kits`, `kits.id`, `kits.name`, `kitId`, `teamId`, `matchId` y `shirtNumber`. Los errores por equipación llevan `kitId`; los de `createTeam` llevan `index`. «Última equipación» reutiliza `out-of-range` con `min: 1` en `kits`.
  - **Dependencia.** `player` importa de `team` y de `shared`; `team` no importa de `player`.
- **Alternativas descartadas.** Permitir nombres de equipación repetidos (los nombres son lo que elige el entrenador; los ids no se ven); un `Map` para los dorsales (no sirve para JSON ni IndexedDB); campos por ruta con plantilla (`shirtNumbers.${id}`); un código `last-kit`; que `removeKit` conozca a los jugadores (dependencia al revés); un dorsal único por equipación; congelar en profundidad los resultados.
- **Consecuencias.** El paso 1.3 y siguientes reciben `Player` y `GuestPlayer` como datos. El paso 1.7 puede reubicar `MatchId`. Las pantallas leen `kitId`, `index`, `min` y `max` de cada error para sus mensajes.

### D-33 · Motor de eventos del partido (paso 1.3)

- **Contexto.** Paso 1.3. D-11 y D-12 fijan el partido como eventos que solo se añaden y el almacén por puerto; D-10 fija que las reglas de cambios avisan y no bloquean. Faltaba concretar la unión de eventos, qué se rechaza y qué se avisa, las anulaciones, el reparto de capas y el reintento idempotente.
- **Decisión.**
  - **Eventos.** Unión cerrada con `switch` exhaustivo (`assertNever`): `lineup-set`, `bench-player-added`, `bench-player-removed`, `period-started`, `clock-paused`, `clock-resumed`, `period-ended`, `substitution` y `void`. El paso 1.9 añade el cambio manual como miembro nuevo y el compilador señala cada reductor. Cada evento lleva `id` opaco, instante `at` (milisegundos, entero seguro) y, al guardarse, un `sequence` por partido desde 1. Orden canónico: `at` ascendente, empates por `sequence`.
  - **Anulaciones.** `VOIDABLE_TYPES` = `substitution`, `clock-paused`, `clock-resumed`, `period-ended` y `void`. Las altas y bajas de banquillo no se anulan: se corrigen con el evento inverso. Anular una anulación reactiva el original y varias anulaciones sobre un mismo destino se combinan con O. Una anulación debe apuntar a un `sequence` menor.
  - **Frontera entre errores y avisos.** `checkAppend` rechaza lo imposible al añadir: id vacío o repetido, instante no entero, ids de jugador vacíos o repetidos, `targetId` vacío, anulación de un id desconocido (`unknown-event`) o no anulable (`not-voidable`), deshacer un fin de periodo cuando ya empezó el siguiente, también al reactivarlo con una anulación de la anulación (`next-period-started`), y una alineación después del primer inicio. `projectMatch` nunca falla con un registro estructuralmente válido: solo devuelve errores por ids vacíos o repetidos, instantes no enteros o un `now` no entero. Todo lo ya guardado que no cumpla una regla se ignora o se aplica con un aviso.
  - **Avisos.** Los de las reglas de cambios (`reentry`, `max-substitutions`, `out-not-on-field`, `in-already-on-field`, `too-many-on-field`, `starters-count`) y del reloj (`period-state`, `period-over-duration`, `period-count`) nunca bloquean. Se aprobaron cuatro más: `in-not-called-up`, `bench-player-on-field`, `lineup-after-start` y `void-ignored`. `max-substitutions` solo aplica al modo `limited` (D-31) y cuenta cada cambio una vez, sin los anulados. `reentry` avisa solo cuando el formato tiene `reentry === false`.
  - **Reloj y minutos.** Todo en milisegundos enteros; los segundos se truncan una vez al final. `now` solo cierra el tramo en marcha de un periodo abierto y, si es anterior al último instante, suma 0. Cada periodo empieza en 0. Un cambio con el reloj en pausa o entre periodos no acredita tiempo. Deshacer un fin de periodo deja el reloj en pausa hasta una reanudación explícita. Un jugador quitado de la convocatoria que ya jugó conserva sus minutos.
  - **Reparto equitativo.** `fairShareSeconds(transcurrido, jugadoresEnCampo, convocados)` = `floor(transcurrido × jugadoresEnCampo / convocados)`, y 0 si no hay convocados (sin división por cero ni error). No hay umbral de «necesita minutos» (paso 1.8). *Aplicado en el paso 1.8: ver D-38 (`isOwed` y `OWED_RULE`, provisional hasta D.1).*
  - **Caso de uso en este paso.** `recordMatchEvent` (`checkAppend` + `append`) vive en `src/application/match` y se prueba con el adaptador en memoria, en lugar de aplazarse al paso 1.7.
  - **Ubicación del adaptador.** El adaptador en memoria vive en `src/infrastructure/memory/`; el puerto y la suite de contrato (`describeEventStoreContract`) viven con la aplicación y los reutilizará la Fase 3. Es una desviación aceptada de la lista de archivos de la propuesta. Los tests de `src/application/**` pueden importar `@/infrastructure/memory` y nada más de infraestructura.
  - **Idempotencia por id (D-12).** Añadir un id ya guardado con contenido idéntico es un éxito sin efecto que devuelve el registro existente (mismo `sequence`); el mismo id con otro contenido es un error `duplicate`. `recordMatchEvent` resuelve el reintento antes de validar, y `MatchEventStore.append` devuelve `Result` en lugar de lanzar. El contenido se compara sin el `sequence` y sin importar el orden de las claves.
  - **Enmienda (paso 1.9, 2026-12-11).** La unión gana el miembro `late-substitution` (`outPlayerId`, `inPlayerId` y `minute` obligatorio, D-39) y `VOIDABLE_TYPES` lo incluye. Nueva constante `CORRECTABLE_TYPES` (`goal-scored`, `opponent-goal-scored`, `substitution` y `late-substitution`): los tipos que la consola puede anular y recuperar. `foldMatch` pasa de una a **dos pasadas**: la primera recorre solo los eventos de reloj (`period-started`, `clock-paused`, `clock-resumed`, `period-ended`, `period-reopened`) y guarda, por periodo, los tramos en marcha; la segunda mezcla los eventos con minuto manual válido en su instante del tiempo jugado y pliega todo en ese orden. Los avisos de la primera pasada se descartan y un registro cerrado sigue sin depender de `now`. `resolveVoids` exporta `activeVoidsByTarget(log)` (destino a anulación activa). Avisos nuevos: `late-substitution-clamped` y `late-substitution-period`.
- **Alternativas descartadas.** Anulaciones de altas y bajas de banquillo; rechazar en la proyección lo que un evento tardío rompe con retraso (un registro de solo añadir quedaría inservible); calcular los minutos con intersección explícita de intervalos (el paso de reloj antes de cada evento da el mismo resultado con menos código); una unión abierta de tipos; un error propio distinto de `FieldError`; poner el adaptador en memoria en `application`.
- **Consecuencias.** Las pantallas y los informes leen `MatchProjection` y sus `warnings` sin recalcular. Los pasos 1.4 (goles) y 1.9 (cambios manuales) añaden miembros a la unión y el compilador indica qué reductores faltan. La Fase 3 solo implementa `MatchEventStore` y pasa la misma suite de contrato. Las pantallas deben pasar siempre por `recordMatchEvent` para que se apliquen las reglas de añadir.

### D-34 · Goles y marcador derivado (paso 1.4)

- **Contexto.** Paso 1.4. D-13 fija goleador y minuto en el gol propio, solo minuto en el rival, marcador derivado y sin asistencias; D-33 fija la unión cerrada de eventos y la frontera entre errores al añadir y avisos al proyectar. Faltaba concretar la forma de los eventos, el gol en propia puerta del rival, el minuto y qué hacer con un gol guardado que no cumpla las reglas.
- **Decisión.** Extiende D-13 y D-33.
  - **Eventos.** La unión gana `goal-scored` (gol de nuestro equipo) y `opponent-goal-scored` (gol en contra). `goal-scored` lleva exactamente una atribución: `scorer` (id opaco, también invitados) o `opponentOwnGoal: true`. `opponentOwnGoal?: boolean`: `false` equivale a ausente, así que entonces el goleador es obligatorio. `opponent-goal-scored` no lleva goleador ni indicador; si un registro guardado trae esos campos de más, se ignoran. Ambos llevan un `minute?: { period, minute }` opcional y los dos tipos son anulables (`VOIDABLE_TYPES`); corregir un gol es anular y añadir otro (D-11).
  - **Gol en propia puerta del rival.** Cuenta en nuestro marcador, sin goleador (`scorer: null`, `opponentOwnGoal: true`). Esto amplía D-13, que solo hablaba de goleador y minuto; sigue sin haber goleadores del rival.
  - **Qué se rechaza al añadir.** `checkAppend` rechaza: goleador vacío o ausente (`scorer/required`), goleador y propia puerta a la vez (`opponentOwnGoal/mutually-exclusive`), indicador que no es booleano (`opponentOwnGoal/not-boolean`), `minute` que no es un objeto (`minute/required`), `minute.period` o `minute.minute` que no son enteros (`not-integer`) o menores que 1 (`out-of-range` con `min: 1`) y un gol sin ningún `period-started` guardado en su mismo instante o antes (`at/match-not-started`, la misma comprobación canónica que la regla de la alineación). Alineación y banquillo no cambian.
  - **Minuto.** Se calcula en el pliegue, tras avanzar el reloj hasta el gol: `floor(msDelPeriodo / 60000) + 1`, sin tope (con el reloj parado en 25:00 el minuto es 26 y el descuento sigue creciendo). Con el reloj en pausa, entre periodos o tras el final se usa el tiempo congelado del periodo actual o del último. Un `minute` manual válido manda (`minuteSource: "manual"`) y `at` solo ordena; si difiere del calculado no hay aviso.
  - **Marcador y lista.** `projectMatch` devuelve `score: { own, opponent }` y `goals: GoalEntry[]` en orden canónico, con `{ eventId, side, scorer, opponentOwnGoal, period, minute, minuteSource }`. Se cuentan desde la lista en `summarize`, nunca se guardan. Sin asistencias ni cuenta por jugador. Un gol anulado sale de ambos y no genera avisos; anular la anulación lo reactiva.
  - **Avisos.** Nuevos, todos con `eventId`: `clock-not-running` (gol con el reloj en pausa, entre periodos o tras el final; se cuenta), `scorer-not-on-field` (el goleador no está en el campo en ese instante; se cuenta; nunca para propia puerta ni gol en contra; sin más datos que el `eventId`), `goal-before-start`, `goal-ignored`, `manual-minute-ignored` y `manual-minute-period` con `{ period, currentPeriod, max }` (el periodo manual es posterior al que corre en ese instante o supera `format.periods`; se cuenta). Un gol ignorado emite un único aviso, el primero que corresponda, en este orden fijo: `goal-before-start`, `goal-ignored`; el reloj avanza siempre antes.
  - **Gol guardado que no cumple las reglas.** Es inalcanzable por `checkAppend`, pero `projectMatch` sigue siendo total (D-33). Un gol anterior al primer `period-started` se ignora con `goal-before-start` (no se inventa un minuto). Una atribución rota (ambos, ninguno, goleador vacío o que no es texto, indicador que no es booleano) se ignora con `goal-ignored`: no entra en `goals` ni en el marcador. Un `minute` manual mal formado no ignora el gol: cuenta con el minuto calculado y `manual-minute-ignored`. `validateLog` sigue siendo solo estructural. Un indicador guardado que no sea booleano se trata como atribución rota porque el pliegue reutiliza `checkGoalAttribution`.
  - **Reparto del código.** `goals.ts` reúne tipos y funciones puras (`derivedMinute`, `isValidGoalMinute`, `checkGoalAttribution`, `checkGoalMinute`, `checkGoal`); las usan tanto `checkAppend` como el pliegue, así que hay una sola definición de validez. Se exportan los tipos `GoalMinute`, `GoalEntry`, `GoalSide` y `Score`.
  - **Comparación de reintentos.** `sameEventContent` ordena ahora las claves de los objetos anidados en cualquier profundidad (los arreglos conservan el orden). Con `minute` anidado, un reintento con otro orden de claves se habría tomado por un `duplicate`. Corrección menor y acotada en `events.ts`, aprobada por el usuario.
  - **Enmienda (paso 1.9, 2026-12-11).** Un gol con `minute` manual válido deja de plegarse en su posición de registro: se coloca en el tiempo jugado (periodo y minuto) y se evalúa en ese instante (decisión 12 de D-39). Entonces: (a) nunca emite `clock-not-running`, que queda solo para los goles en vivo sin minuto; (b) `scorer-not-on-field` se comprueba con quienes estaban en el campo en ese minuto, aunque después salieran o entraran; (c) si el minuto supera el tiempo jugado del periodo se ajusta al final del último tramo sin ningún aviso, porque el descuento sigue siendo legítimo; (d) `manual-minute-period` pasa a significar **periodo inerte** (el periodo supera `format.periods` o no ha empezado nunca), en lugar de «posterior al periodo que corre en ese instante»: el gol se queda en su posición de registro, cuenta, no se comprueba el goleador y emite ese aviso; (e) `GoalEntry.period`, `minute` y `minuteSource: "manual"` quedan tal como se escribieron; (f) `goals` se emite en **orden de partido** (el del tiempo jugado), no en el de registro, sin afectar al marcador. Un `minute` guardado mal formado sigue el camino de antes (minuto calculado y `manual-minute-ignored`). La frase de «Minuto» según la cual `at` solo ordena sigue siendo cierta para el reloj, pero el minuto manual ya no es solo una etiqueta.
- **Alternativas descartadas.** Llamar al indicador `ownGoal` (ambiguo: ¿de quién?); un tipo literal `true` (no reutiliza `not-boolean`); guardar el marcador o contadores (una única fuente: la lista); un contador de goles por jugador y asistencias (D-13); limitar el minuto a la duración del periodo (el descuento se vería como minuto 25); avisar cuando el minuto manual difiere del calculado; rechazar en `validateLog` un gol guardado roto (la proyección dejaría de ser total); contar a ciegas un gol con atribución rota (se inventaría un autor o un bando); usar «el registro tiene algún `period-started`» para el rechazo (no respeta el orden canónico por `at`).
- **Consecuencias.** Las pantallas leen `score` y `goals` sin recalcular, y los informes (paso 1.10) y las estadísticas (D-16) parten de la misma lista. Que el goleador sea del equipo o un invitado de este partido no lo comprueba el dominio: lo valida la aplicación. *Resuelto en el paso 1.8 (D-38): `participants.ts` exporta el validador del goleador, que usa el paso 1.9 (D-39).* Los pasos siguientes deben pasar siempre por `recordMatchEvent` para que se apliquen las reglas de añadir.

### D-35 · Acceso, roles y aislamiento por equipo (paso 1.5)

- **Contexto.** Paso 1.5. D-05 exige roles y multiequipo desde el primer día, D-18 fija una cuenta por entrenador sin registro público y D-25 mantiene `app_private` fuera de la API. Faltaba concretar el modelo de datos, dónde viven las funciones de RLS, si el navegador habla con Supabase, quién crea las cuentas y qué puede hacer cada rol. Las respuestas del usuario son del 2026-12-10, antes y después de la implementación.
- **Decisión.** Extiende D-05 y D-18.
  - **Datos.** Tablas `teams` (nombre y formato en `jsonb`), `memberships` (entrenador en equipo, rol `coach`) y `profiles` (nombre visible), todas con RLS en la migración que las crea. El rol de administrador del club vive en `app_private.club_admins` (nadie de la API lo lee directamente). Un disparador en `auth.users` (`handle_new_user`) crea el perfil de cada cuenta nueva, también la del primer administrador.
  - **Funciones de RLS en `app_rls`.** `is_active`, `is_club_admin`, `is_team_member` y, desde la migración `admin_directory`, `club_admin_ids` viven en un esquema nuevo `app_rls` (`security definer`, `search_path` vacío). Solo `authenticated` tiene `usage` y `execute`; `anon` y `public` no tienen nada, y `app_rls` no está en `[api] schemas`. Así `app_private` sigue sin ningún permiso para los roles de la API (D-25), que es lo que comprueba una prueba estática sobre todas las migraciones. Es una desviación de la propuesta, que las ponía en `app_private`. Las funciones comprueban además `auth.users.banned_until`, porque un token de acceso ya emitido vale hasta una hora. `public.is_club_admin()` y `public.club_admin_ids()` son envoltorios `security invoker` que devuelven al llamante solo lo que le corresponde (un administrador activo obtiene los administradores; el resto, nada).
  - **Políticas.** Administrador: ve y gestiona todo. Entrenador: ve sus equipos y solo su propia fila de `memberships` y de `profiles`, no la de sus compañeros. Escritura solo para administradores en `teams` (insertar y actualizar) y en `memberships` (insertar y borrar). Ninguna política consulta la tabla que protege (se pasa por las funciones definer, sin recursión). `anon` no tiene permisos.
  - **Claves foráneas.** Borrar una cuenta de Auth elimina en cascada sus membresías y su perfil. Borrar un equipo está restringido mientras tenga membresías (`on delete restrict`).
  - **Solo servidor.** El navegador no tiene cliente de Supabase: las páginas y las Server Actions llaman a `@/composition` (D-23) y los datos salen por RLS con la sesión de la persona. D-25 se mantiene (variables sin `NEXT_PUBLIC_`). Las cookies de sesión son `HttpOnly` (y `Secure` en producción). El Proxy (`src/proxy.ts`) solo renueva la sesión y redirige de forma optimista, con `getClaims()` y un `matcher` estrecho (`/entrar`, `/equipos/:path*`, `/admin/:path*`); las páginas y las Server Actions comprueban con `getUser()` (ve los bloqueos al instante) y la base de datos decide con RLS. `getSession()` está prohibido en `src/` por ESLint.
  - **Administración.** Pantallas bajo `/admin` para dar de alta entrenadores, cambiar su contraseña, desactivarlos y reactivarlos, crear equipos y asignar o quitar entrenadores. Las escrituras de datos van con la sesión de quien llama (RLS); la clave secreta (`SUPABASE_SECRET_KEY`) solo se usa para las operaciones de `auth.admin.*`. La lee un único módulo (`src/infrastructure/supabase/admin.ts`), solo lo importa la composición y no existe ninguna llamada a `deleteUser`; `tests/architecture/secret-key.test.ts` lo vigila. Cada caso de uso de administración comprueba el rol antes de tocar un puerto y cualquier fallo del proveedor se devuelve como `unavailable`, sin su texto.
  - **Contraseñas y cuentas.** El administrador pone la contraseña inicial y se la comunica al entrenador; no hay correo (sin SMTP). Mínimo de 10 caracteres, validado en la aplicación y en `supabase/config.toml` (local). El correo se guarda en minúsculas y es único; el nombre visible no.
  - **Roles.** Administrador y entrenador son compatibles en la misma cuenta. El administrador puede quitar membresías y desactivar o reactivar solo a entrenadores (bloqueo de Auth: los datos se conservan); no puede desactivarse a sí mismo ni a otro administrador, y no se borran cuentas. Desactivar o cambiar la contraseña revoca los refresh tokens existentes (comprobado en el paso 1.5). El entrenador no edita su perfil ni su contraseña en este paso. El primer administrador se crea con SQL documentado en `docs/ARCHITECTURE.md`; no hay interfaz para crear administradores.
  - **Equipos.** Solo se crean con los formatos F7, F8 o F11 (el servidor valida con `validateMatchFormat`); los campos editables llegan en el paso 1.6.
  - **Confirmado tras implementar (2026-12-10).** El administrador tampoco puede cambiar la contraseña de otra cuenta de administrador (evita que un administrador tome la cuenta de otro), y la lista de entrenadores incluye las cuentas de administrador marcadas como tales.
  - **Pruebas.** pgTAP (`pnpm test:db`, 7 archivos y 108 aserciones: aislamiento entre equipos, administrador, `anon`, disparador, cuentas desactivadas, endurecimiento de las funciones) y el trabajo `db` en la CI (ver la enmienda de D-26). Los e2e contra la pila local cubren inicio y cierre de sesión, redirecciones y los flujos de administración.
- **Alternativas descartadas.** Cliente de Supabase en el navegador con RLS (amplía la superficie de ataque y obliga a una caché de sesión en el cliente; ninguna pantalla lo necesita aún); funciones de RLS en `app_private` con `grant usage` (rompe D-25); funciones en `public` (quedarían expuestas como RPC); escribir los datos con la clave secreta (se salta RLS); crear el perfil con una inserción explícita tras `createUser` (exigiría una compensación que sería un borrado); invitación por correo (requiere SMTP y decide el entrenador, no el administrador); borrar cuentas (pierde la autoría de los datos; se desactiva); que el administrador reinicie la contraseña de otro administrador.
- **Consecuencias.** Un paso posterior que lea o escriba datos del equipo usa la sesión de quien llama y añade sus políticas en su propia migración. Un entrenador desactivado puede conservar su sesión hasta una hora, pero RLS ya no le devuelve datos. Los e2e con autenticación crean cuentas ficticias con la clave secreta, así que solo corren contra la pila local; el e2e deja en la base local cuentas bloqueadas `baja-*` en cada ejecución. Pasos manuales en producción (los ejecuta la persona y se anotan en `docs/ROADMAP.md`): desactivar el registro y fijar la contraseña mínima en 10 en el panel de Supabase alojado (`config.toml` solo vale en local), definir `SUPABASE_SECRET_KEY` en Vercel solo para el servidor, aplicar las migraciones y crear el primer administrador. Las familias no tienen cuenta (D-07) y quedan fuera de este modelo.

### D-36 · Equipos, equipaciones y plantilla: datos, permisos, archivo y orden (paso 1.6)

- **Contexto.** Paso 1.6, primera interfaz de gestión. D-05 y D-35 fijan roles y aislamiento por equipo; D-08 y D-32 fijan el dorsal por equipación. Faltaba concretar el modelo de datos de equipaciones y plantilla, qué puede hacer cada rol, cómo se archiva y recupera, cómo se ordena la plantilla y dónde se recuerda el orden elegido. Las respuestas del usuario son del 2026-12-10 (diseño y verificación de las preguntas abiertas).
- **Decisión.** Extiende D-08, D-32 y D-35.
  - **Datos.** Migración `20261211090000_team_squad.sql`, aditiva (no toca `teams`): `kits` (id, equipo, nombre, `archived_at`), `players` (id, equipo, nombre, posición opcional, `sort_order`, `archived_at`) y `player_kit_numbers` (equipo, jugador, equipación, dorsal de 1 a 99; clave `(player_id, kit_id)`). Las tres con RLS en la misma migración. Claves compuestas `(team_id, id)`: un dorsal no puede apuntar a la equipación o al jugador de otro equipo. Nombres recortados de 1 a 60 caracteres; el nombre de una equipación **activa** es único por equipo sin distinguir mayúsculas (índice parcial), y un nombre archivado se puede reutilizar. El dorsal no es único entre jugadores (D-32).
  - **Permisos.** Un entrenador miembro de un equipo ve, crea y modifica equipaciones, jugadores y dorsales de ese equipo, y puede borrar dorsales (dejar un dorsal vacío); un entrenador que no es miembro no ve nada. El administrador del club hace lo mismo en todos los equipos (edita plantillas desde el enlace de `/admin`). Nadie tiene `DELETE` sobre equipaciones ni jugadores: solo se archivan. Permisos por columna: `update(name, archived_at)` en equipaciones, `update(name, position, sort_order, archived_at)` en jugadores y `update(number)` en dorsales, de modo que una fila no pueda cambiar de equipo. El nombre, el formato y las reglas del equipo los edita **solo el administrador** (la política de `teams` no cambia) y la pantalla `/equipos/[teamId]/formato` es solo para administradores.
  - **Atomicidad.** Cuatro funciones `security invoker` (RLS sigue aplicándose), solo para `authenticated`: `create_team(nombre, formato, equipación)` (el equipo nace con su primera equipación o no nace), `save_player` (inserta o actualiza al jugador y reemplaza sus dorsales; rechaza equipaciones archivadas o ajenas; un jugador nuevo va al final), `reorder_players` (reescribe el orden 0..n-1) y `archive_kit` (se niega a archivar la última equipación activa).
  - **Archivar y recuperar.** Archivar es poner `archived_at` con la hora de la base de datos; es reversible y conserva el id, el nombre y los dorsales. Lo archivado sale de las listas activas pero sigue resolviéndose por id (los nombres de partidos futuros no se rompen). Los dorsales de una equipación archivada se conservan, ocultos. Recuperar es poner `archived_at` a nulo, con pantalla en este paso: sección «Archivados» con «Recuperar» en la plantilla y en la lista de equipaciones. Recuperar una equipación cuyo nombre ya usa otra activa falla con un error cerrado (`equipacion-repetida`). `Team.kits` en el dominio son solo las equipaciones activas; el archivo es ciclo de vida de persistencia, no una marca del agregado.
  - **Equipos sin equipaciones.** Un equipo anterior a este paso puede tener cero equipaciones: no se inventa ninguna ni se rellena. Las páginas del equipo y de la plantilla muestran un aviso permanente para añadir la primera. Crear un equipo desde `/admin` exige el nombre de la primera equipación.
  - **Duplicados.** Un dorsal repetido en una equipación **avisa pero no bloquea** (D-32): el jugador se guarda y la plantilla muestra «Dorsal repetido» en las filas afectadas y el aviso `dorsal-repetido` tras guardar.
  - **Orden.** Por defecto, el orden manual (`sort_order` entero, última escritura gana, sin versionado). «Subir» y «Bajar» son botones de formulario en cada fila (sin arrastrar, sin JavaScript necesario, con nombre accesible por jugador) y solo aparecen en el orden manual. Los otros modos son posición (de portero a delantero), posición inversa y dorsal de una equipación; sin posición o sin dorsal van al final y los empates conservan el orden dado.
  - **Orden recordado por dispositivo.** El último modo elegido se guarda en la cookie `squad-sort` (`HttpOnly`, `SameSite=Lax`, `Secure` en producción, un año, `path=/`), que lee el servidor al pintar la plantilla; no se guarda en la cuenta ni en la base de datos. El parámetro `?orden=` (`manual`, `posicion`, `posicion-desc`, `dorsal`) manda sobre la cookie y los valores desconocidos se ignoran. Elegir un modo es un formulario que escribe la cookie desde una Server Action y redirige.
  - **Formularios y mensajes.** Formularios de componente de servidor con redirección tras el envío (sin `useActionState`); tras un rechazo, un único código cerrado en `?error=` y los avisos en `?aviso=` (`guardado`, `creado`, `archivado`, `recuperado`, `dorsal-repetido`); solo los códigos de una lista cerrada se traducen a texto. La confirmación de archivar una equipación vive en la URL (`?confirmar=archivar&equipacion=<id>`) y solo se ofrece si hay más de una equipación activa; archivar un jugador es directo porque es reversible.
  - **Contrato de adaptadores.** Una suite compartida (`describeSquadStoreContract`) pasa sobre el adaptador en memoria; el adaptador de Supabase se prueba con un cliente falso (mapeo de errores) y la semántica SQL con pgTAP (archivos 08, 09 y 10).
- **Alternativas descartadas.** Los dorsales como `jsonb` dentro de `players` (no hay claves foráneas que impidan apuntar a otro equipo); un indicador `archived` en `Kit` y `Player` del dominio (rompería los invariantes de D-32 y mezclaría persistencia con dominio); funciones `security definer` (se saltarían RLS); orden con rangos fraccionarios o versionado (un solo escritor por equipo en la práctica); arrastrar y soltar (sin JavaScript no funciona, más dependencias, peor accesibilidad); guardar el orden elegido en la cuenta (el entrenador lo cambia según el momento y el dispositivo); borrado definitivo de jugadores y equipaciones (se pierde el historial que usarán los partidos y los informes); revalidar la caché desde la acción (no hay caché que revalidar: las páginas son dinámicas).
- **Consecuencias.** Los pasos 1.7 y siguientes leen jugadores y equipaciones por id aunque estén archivados. Un cambio de formato no reescribe los partidos ya creados (nota fija en la pantalla). Rollback: revertir el PR y añadir una migración compensatoria que elimine las tres tablas y las cuatro funciones (migraciones solo hacia delante, D-25). El código nuevo antes de aplicar la migración responde `unavailable`. La comprobación visual con el MCP de Playwright queda anotada en `docs/DESIGN-ROADMAP.md`.

### D-37 · Partidos: modelo, hora de Madrid, formato congelado y archivo (paso 1.7)

- **Contexto.** Paso 1.7, calendario manual. D-09 fija el formato de partido configurable, D-31 la instantánea `resolveMatchFormat`, D-36 las equipaciones con archivo y D-04 un modelo que no depende del origen de los datos. Faltaba concretar cómo se guarda la fecha y la hora, en qué zona se introducen, cuándo un partido pasa a «Jugados», qué se puede cambiar del formato en un partido, cómo se elige la equipación y quién gestiona los partidos. Las respuestas del usuario son del 2026-12-10 (preguntas previas a la propuesta y preguntas abiertas del diseño).
- **Decisión.** Extiende D-09, D-31 y D-36.
  - **Fecha y hora.** El partido guarda `match_date` (`date`, obligatoria) y `kickoff_at` (`timestamptz`, nula si la hora está por confirmar). Una comprobación de la base de datos los ata: `(kickoff_at at time zone 'Europe/Madrid')::date = match_date`. No se inventa un instante falso para los partidos sin hora; la pantalla muestra «Hora por confirmar».
  - **Zona horaria.** La fecha y la hora se introducen y se muestran en hora de Madrid (`Europe/Madrid`). La conversión vive en la capa de aplicación (`src/application/match/madrid-time.ts`) y usa `Intl` (Node 22 con ICU completo), sin dependencias nuevas. El dominio no lee ningún reloj: recibe instantes y fechas como datos (D-04).
  - **Cambio de hora.** Una hora local que no existe por el adelanto de primavera (por ejemplo, 02:30 del último domingo de marzo) se rechaza con un error cerrado (`nonexistent-time` en el dominio, `hora-inexistente` en la interfaz). Una hora ambigua por el retraso de otoño se resuelve con la primera aparición (horario de verano, CEST).
  - **Próximos y jugados.** Se decide por el día natural de Madrid frente a un `now` inyectado (`Clock` en la aplicación): un partido con fecha anterior a hoy está jugado; los de hoy siguen en «Próximos» hasta la medianoche de Madrid, tengan hora o no. Un criterio mixto basado en los eventos del partido (por ejemplo, pasar a jugado al empezar) queda para el paso 1.8.
  - **Formato congelado.** Cada partido guarda su propia instantánea del formato (`format jsonb`). Al crearlo, la base es el formato del equipo; al editarlo, la instantánea actual del partido. Solo se pueden cambiar los campos de D-09 (jugadores en el campo, número de periodos y minutos por periodo); las reglas de cambios se copian tal cual. Cambiar el formato de un partido no toca el del equipo, y cambiar el del equipo no reescribe los partidos ya creados.
  - **Equipación.** Referencia opcional a una equipación del equipo, con clave foránea compuesta `(team_id, kit_id)` para que no pueda apuntar a la de otro equipo. Si el equipo tiene exactamente una equipación activa, el formulario la preselecciona; con varias, ninguna; con cero, el partido se guarda sin equipación. El valor nuevo debe ser una equipación activa o la que ya tenía el partido (una equipación archivada sigue resolviéndose, D-36).
  - **Editar, archivar y recuperar.** Los partidos se editan, se archivan y se recuperan; nadie tiene `DELETE`. Archivar es poner `archived_at` con la hora de la base de datos. Un partido archivado no se puede editar hasta recuperarlo: su página es de solo lectura con «Recuperar partido», y una edición enviada a un partido archivado responde como no encontrado. El calendario tiene las secciones «Próximos», «Jugados» y «Archivados» (esta solo si hay alguno).
  - **Campos.** Rival (1 a 60 caracteres), local o visitante (`is_home`), jornada opcional (entero de 1 a 99) y competición opcional (hasta 60 caracteres). Sin campo, dirección ni notas.
  - **Permisos.** Cualquier miembro del equipo (y el administrador del club) ve, crea, edita, archiva y recupera los partidos del equipo. El formato y las reglas del equipo siguen siendo solo del administrador (D-36). RLS con `app_rls.is_club_admin() or app_rls.is_team_member(team_id)` y permisos por columna en `update`, de modo que un partido no pueda cambiar de equipo.
  - **Origen de los datos.** El modelo no conoce la RFAF (D-04): el importador de la Fase 2 será otra fuente que cree partidos con el mismo modelo (fecha, hora o nula, local o visitante). Una prueba de arquitectura (`tests/architecture/match-source-independence.test.ts`) vigila que el dominio y la aplicación de partidos no importen nada del importador ni lean el reloj en el dominio.
- **Alternativas descartadas.** Guardar siempre `kickoff_at` con una marca `time_confirmed` a medianoche de Madrid (un instante falso); una biblioteca de zonas horarias como `date-fns-tz` o Luxon (una dependencia para una sola zona) o `Temporal` (no disponible sin opción en Node 22); desplazar la hora inexistente a la siguiente válida (cambia en silencio lo que escribió la persona); pasar a «Jugados» al llegar la hora de inicio (los partidos sin hora no tienen instante y un partido en curso saltaría de sección); una marca de archivado en el `Match` del dominio (el archivo es ciclo de vida de persistencia, como en D-36); permitir cambiar las reglas de cambios por partido; borrar partidos.
- **Consecuencias.** El paso 1.8 lee el formato congelado del partido y no el del equipo, valida el goleador (pendiente de D-34) cuando existan alineación e invitados y puede revisar el criterio de «Jugados» con los eventos. El importador (paso 2.2 y siguientes) crea partidos sin hora con `kickoff_at` nulo. Migración `20261212090000_matches.sql`, aditiva; rollback: revertir el PR y añadir una migración compensatoria que elimine `matches` (migraciones solo hacia delante, D-25). El código nuevo antes de aplicar la migración responde `unavailable`. Pruebas: tablas de los dos cambios de hora de 2026 ejecutadas con varias zonas del proceso, suite de contrato del almacén, pgTAP 11 y 12, y e2e del calendario.

### D-38 · Partido en vivo: persistencia, consola e invitados (paso 1.8)

- **Contexto.** Paso 1.8. D-11 y D-12 fijan el partido como eventos que solo se añaden y el almacén por puerto; D-10 que los avisos no bloquean; D-32 los invitados; D-33 y D-34 el motor y el marcador; D-37 el formato congelado. Faltaba concretar cómo se guardan los eventos y los invitados, cómo se añade un evento desde el móvil, quién calcula el reloj, qué eventos admite la consola, cuándo se fijan los invitados y la convocatoria, y la regla de «necesita minutos». Las respuestas del usuario son del 2026-12-11.
- **Decisión.** Extiende D-11, D-12, D-32, D-33, D-34 y D-37.
  - **Persistencia.** Tabla `match_events` (clave `(match_id, event_id)`, `sequence` único por partido, instante `at` en milisegundos y el evento completo en `jsonb`) solo con `SELECT` e `INSERT` para los miembros del equipo y el administrador. No existe ningún permiso ni política de `UPDATE` o `DELETE`, y un disparador rechaza ambos incluso al propietario (se permite solo el borrado en cascada al eliminar un equipo). Una corrección es siempre un evento nuevo (D-11).
  - **Añadir un evento.** La función `append_match_event(p_match_id, p_event)` (`security invoker`, sujeta a RLS) bloquea la fila del partido, asigna el siguiente `sequence` sin carreras e inserta con `on conflict do nothing`; si el id ya existe devuelve la fila guardada, y el adaptador compara el contenido (`sameEventContent`) para distinguir el reintento idempotente de un `duplicate`. Es el mismo precedente que el RPC de D-36.
  - **Una Server Action por evento.** `recordLiveEventAction` recibe un solo evento (`id` e instante generados en el cliente al pulsar) y devuelve `{ ok: true, log }` o un código cerrado con `retryable` (solo para `unavailable`). Es fina: valida, delega en `recordLiveEvent` y no contiene reglas. Reintentar reenvía el mismo evento y es seguro por idempotencia (S4.18). Sin sesión redirige al acceso.
  - **Reloj en el cliente.** El navegador guarda el registro, proyecta con `buildLiveView` (función pura de aplicación) y un `now` inyectado por `useNow`, y no se persiste ningún contador de tiempo. Tras recargar o bloquear la pantalla el reloj sale de los instantes guardados (D-11). El primer render usa el instante del servidor (`renderedAt`) para no desajustar la hidratación.
  - **Lista de eventos admitidos.** La consola solo registra `lineup-set` (antes del primer inicio; después, `match-started`), `period-started`, `clock-paused`, `clock-resumed`, `period-ended`, `substitution` y `void` del último `period-ended` mientras no haya empezado otro periodo (si no, `undo-not-allowed`). `bench-player-added`, `bench-player-removed` y los goles responden `event-not-allowed`. Los avisos de D-10 nunca rechazan; solo rechazan los fallos estructurales (no ser miembro, partido archivado o desconocido, evento mal formado, jugador ajeno o fantasma `unknown-player`).
  - **Orden de las comprobaciones.** Miembro, partido activo, formato del evento, reintento idempotente, lista de eventos, participantes y `checkAppend`. El reintento se comprueba antes de la lista para que reenviar una alineación o una anulación ya guardadas no se rechace como `match-started` o `undo-not-allowed`.
  - **Errores.** El análisis reutiliza `TeamFailure.invalid` con `FieldError` (no se crea un `invalid-event`); `LiveFailure` añade `match-started`, `event-not-allowed` y `undo-not-allowed`.
  - **Invitados.** Tabla `match_guests` (nombre de 1 a 60 caracteres y dorsal opcional de 1 a 99) con solo `SELECT` e `INSERT`. Se crean únicamente en la pantalla de alineación y antes del primer `period-started` (`match-started` en caso contrario, comprobado en el servidor). No se editan ni se quitan nunca en el paso 1.8. Un invitado pertenece a un solo partido y no pasa a ser jugador del equipo. Solo nombre y dorsal (regla 11).
  - **Convocatoria fija.** Los invitados y la convocatoria se fijan en la alineación: tras el saque inicial la consola no ofrece añadir jugadores al banquillo ni invitados, y los cambios solo ocurren entre los convocados.
  - **Regla de «necesita minutos» (resuelve el umbral pendiente de D-33).** `isOwed(jugados, reparto)` en `src/domain/match/minutes.ts`, igual que el prototipo (`docs/design/reference.html`): en minutos enteros, con `fair = round(reparto / 60)`, y es «necesita minutos» si `fair - jugados >= max(2, round(0,4 × fair))`. Las constantes viven en `OWED_RULE = { floorMinutes: 2, ratio: 0.4 }` y son **provisionales** hasta cerrar el paso D.1. Se muestra con contorno discontinuo y la diferencia con texto; «necesita minutos» queda solo para lectores de pantalla y una leyenda visible explica el contorno en la tabla de minutos (prototipo confirmado por el usuario).
  - **Validador del goleador (resuelve el punto pendiente de D-34).** `participants.ts` acepta un goleador que sea jugador del equipo o invitado de este partido y rechaza el resto con un error tipado; está exportado para el paso 1.9. Es distinto del aviso `scorer-not-on-field` de D-10. El marcador de la consola solo se muestra; no hay botones de gol. *Ampliado en el paso 1.9: ver D-39.*
  - **Sustitución.** Dos toques en cualquier orden (camino accesible, con foco en «Cambio») o arrastre del banquillo al campo (`use-magnet-drag`, delegación sobre el contenedor y `touch-action: none` en las fichas), y la misma barra de confirmación con los avisos previstos. Terminar un periodo pide confirmación y ofrece «Deshacer» hasta que empiece el siguiente. El partido termina implícitamente al acabar el último periodo (sin evento nuevo).
  - **Sin conexión y varios dispositivos.** La consola exige conexión: un fallo al guardar muestra «Reintentar» (o «Descartar» si el servidor lo rechazó) y bloquea las acciones, nunca se pierde en silencio. No hay protección entre varios dispositivos más allá de la idempotencia; llega con el paso 3.3. Pantalla encendida (Wake Lock) como mejora, sin que la corrección dependa de ella (D-12).
  - **Enmienda (paso 1.9, 2026-12-11).** La lista de eventos admitidos se amplía con `goal-scored`, `opponent-goal-scored` y `late-substitution`; el goleador pasa por el mismo `participants.ts`. La anulación se admite si su destino es el último `period-ended` deshacible, un evento efectivo de `CORRECTABLE_TYPES` o una anulación activa de uno de ellos (recuperar); en otro caso, `undo-not-allowed`. Goles, cambios olvidados y anulaciones se añaden también **después del final implícito** del partido mientras no esté archivado. En la consola, tras el final el reloj y los cambios en vivo quedan desactivados; el servidor sigue admitiéndolos (se comprueban solo las reglas de añadir). El resto de tipos sigue respondiendo `event-not-allowed`. Sin migración: `append_match_event` no cambia.
- **Alternativas descartadas.** Calcular el `sequence` en el adaptador (carreras entre dos dispositivos); una columna por campo del evento (la unión evoluciona); solo políticas sin disparador; sustituir al jugador en `players` por el invitado; permitir editar o quitar invitados; aceptar toda la unión de eventos; un reloj que se guarda y se incrementa; una biblioteca de arrastrar y soltar; un modal para terminar el periodo; hora del servidor para los eventos.
- **Consecuencias.** Migración `20261213090000_live_match.sql`, aditiva; rollback: revertir el PR y añadir una migración compensatoria que elimine la función, las dos tablas y el disparador (solo hacia delante, D-25). El código nuevo antes de aplicar la migración responde `unavailable`. Nuevo `pnpm test:integration` (suite de contrato contra Supabase local, también en CI). El paso 1.9 añade goles y correcciones manuales sobre este registro y reutiliza el validador del goleador, `isOwed` y `LiveView`; el informe (paso 1.10) reutiliza `isOwed`. Pruebas: pgTAP 13 a 15, contrato del almacén de eventos e invitados, pruebas unitarias y de componentes, y e2e de la jornada completa en 360, 390 y 1440 px con tema claro y oscuro.

### D-39 · Goles en vivo y correcciones manuales (paso 1.9)

- **Contexto.** Paso 1.9. D-11 fija que toda corrección es un evento nuevo; D-13 el goleador y el minuto; D-33 y D-34 el motor y los goles; D-38 la lista de eventos admitidos y el validador del goleador; D-10 que los avisos no bloquean. Faltaba concretar la forma del cambio olvidado, cómo se sitúa un minuto manual en el tiempo jugado, qué pasa con los goles que llevan minuto manual, qué se puede anular y recuperar y hasta cuándo se puede corregir. Las respuestas del usuario son del 2026-12-11 (preguntas previas, diseño y la decisión 12 sobre los goles con minuto manual).
- **Decisión.** Extiende D-11, D-13, D-33, D-34 y D-38.
  - **Cambio olvidado.** Evento propio `late-substitution { outPlayerId, inPlayerId, minute: { period, minute } }` con el minuto obligatorio y expresado en **tiempo jugado**: el minuto `m` de un periodo es el desplazamiento `(m - 1) × 60 s` sobre el tiempo en marcha de ese periodo (las pausas no cuentan; el minuto 1 es el inicio del periodo). `at` solo ordena el registro. Se admite en cualquier periodo, también tras el final implícito del partido mientras no esté archivado.
  - **Colocación.** `placeManualMinute(timeline, minute, format)` devuelve un instante exacto, uno **ajustado** o **inerte**. Exacto si el desplazamiento cabe en el tiempo jugado del periodo; si lo supera, se ajusta al final del último tramo en marcha (en un periodo abierto, hasta `now`); inerte si el periodo supera `format.periods` o no ha empezado nunca. Los eventos colocados se mezclan con los demás en el orden (instante colocado, el mayor entre su `sequence` y el del inicio de su periodo, los no colocados antes, `sequence`), de modo que uno guardado antes de que el periodo empezara cae después de su `period-started`.
  - **Se evalúa en su instante.** Plegar el cambio en su momento real hace que los cambios en vivo posteriores se reevalúen sobre la cadena correcta (quién está en el campo, reentrada, máximo de cambios, jugador que no estaba en el campo): un cambio olvidado puede quitar avisos de cambios posteriores. Los minutos de cada jugador se recalculan solos.
  - **Avisos nuevos, nunca bloquean (D-10).** `late-substitution-clamped { period, minute, playedSeconds }` (el minuto supera lo jugado y se ajusta) y `late-substitution-period { period, max }` (periodo inerte: sin transición ni cuenta de cambios; pasa a surtir efecto cuando el periodo se juega). Un minuto guardado mal formado no rompe la proyección: el evento queda inerte con `manual-minute-ignored`.
  - **Goles con minuto manual (decisión 12).** Se colocan con la misma función y se evalúan en su minuto, con el ajuste silencioso y el periodo inerte descritos en la enmienda de D-34; `goals` sale en orden de partido. Un gol en vivo, sin minuto, no cambia: el minuto se deriva del reloj y `clock-not-running` sigue avisando.
  - **Qué se rechaza al añadir.** `checkAppend` aplica al cambio olvidado las reglas de los jugadores de un cambio, el minuto obligatorio (`minute/required`, `not-integer`, `out-of-range`) y la regla de tiempo de los goles (`at/match-not-started`). `parse-event` reconoce el tipo nuevo y la anulación ampliada. Los fallos del goleador y de los jugadores ajenos siguen siendo estructurales (D-38).
  - **Anular y recuperar.** Se puede anular un evento efectivo de `CORRECTABLE_TYPES` y recuperar una anulación activa de uno de ellos (anular la anulación, D-33). No se admite anular una anulación que no sea de uno de esos tipos, ni la doble anulación de un mismo evento efectivo, y recuperar no puede volver a terminar un periodo. Una anulación solo revierte: no hay edición ni borrado (D-11).
  - **Interfaz.** `GoalButtons`: «Gol nuestro» abre el selector del goleador y «Gol del rival» graba con un toque; ambos siguen activos tras el final. `ScorerPicker` agrupa «En el campo», «Banquillo», «Invitados» (sin crear invitados nuevos) y «En propia puerta del rival»; un toque graba. Un goleador que no está en el campo avisa en «Avisos», no bloquea. La sección «Correcciones» ofrece «Añadir cambio olvidado» y «Añadir gol olvidado» (jugadores convocados, periodo de 1 al número de periodos del formato, minuto de 1 en adelante) con una barra de confirmación que muestra los avisos previstos (`previewEvent`; la confirmación no se desactiva por avisos) y una lista de cambios y goles con «Anular» y «Recuperar». La consola sigue exigiendo conexión: las correcciones solo se hacen en línea (D-38).
- **Alternativas descartadas.** Un `minute` opcional en `substitution` (no hay una pista del compilador por reductor y mezcla dos intenciones); un `at` calculado en el cliente (el instante real dejaría de ser el del registro); aplicar el cambio sobre el estado final o recortar tramos (los cambios en vivo posteriores se evaluarían con una cadena equivocada); rechazar cambios fuera de las reglas o de un periodo (D-10); ajustar al `period-ended.at` (rompe la independencia de `now` en un periodo abierto); mantener los goles con minuto manual en su posición de registro y buscar los tramos del goleador (descartado por el usuario en la decisión 12); un aviso nuevo por el ajuste de un gol (el descuento es legítimo); permitir anular cualquier tipo anulable; limitar las correcciones al partido en curso.
- **Consecuencias.** El informe (paso 1.10) lee `goals` en orden de partido y los minutos ya recalculados por las correcciones. Sin migración; rollback antes de un uso real, porque un cambio olvidado guardado no se podría interpretar al revertir. Pruebas: unitarias de dominio, aplicación y componentes (2375 en total), integración del almacén con el cambio olvidado y las anulaciones, y e2e (84 en total, 15 nuevas; las de diseño, a 360 y 390 px).

### D-40 · Librería de PDF del informe de minutos (paso 1.10)

- **Contexto.** D-14 fija un PDF generado en el cliente y compartido con la Web Share API, con descarga como alternativa, y deja la librería para el paso 1.10. El informe es una tabla pequeña (resultado y minutos por jugador y periodo, sin goleadores: enmienda de D-14) que se genera en el móvil y debe cargarse solo cuando se usa. El usuario la confirmó el 2026-12-14 tras comparar tres candidatas.
- **Decisión.** `jspdf` con el plugin `jspdf-autotable` (ambas MIT; versiones vigentes al decidir: 4.2.1 y 5.0.9). Se importan de forma dinámica en el cliente, nunca en el paquete inicial, y usan las fuentes estándar del PDF, que cubren los acentos y la ñ del español.
- **Alternativas descartadas.** `pdfmake` (tablas declarativas y fuente Roboto incluida, pero unas tres veces más pesada); `@react-pdf/renderer` (la más pesada y con roces con React 19 y Next.js); `pdf-lib` (sin publicar versiones desde 2022 y sin tablas: la maquetación y los saltos de página serían manuales).
- **Consecuencias.** Dos dependencias nuevas de cliente (`pnpm-workspace.yaml` añade `core-js: false` a `allowBuilds`, porque `jspdf` arrastra `core-js` y pnpm 11 bloquea los comandos hasta decidir su `postinstall`, que es solo un aviso). Formato aprobado: A4 vertical, en español, tiempos `mm:ss` por periodo y total a partir de segundos exactos, `(POR)` e `(INV)` con leyenda. Dos acciones separadas: «Compartir informe» solo si `navigator.canShare({ files })` lo permite y «Descargar PDF» siempre; el PDF se genera antes de pulsar para que `share()` ocurra dentro del gesto. Única excepción de capas: `src/app` puede importar `@/infrastructure/pdf` (su entrada pública; el informe se genera en el navegador), vigilada por ESLint y `tests/architecture/layer-boundaries.test.ts`; `jspdf` solo se carga con `import()` dentro del adaptador. La API es imperativa (coordenadas), así que la maquetación queda aislada en el adaptador del renderizador. El fragmento de la librería solo estará disponible sin conexión cuando el paso 3.1 lo guarde en caché. Un carácter fuera de la codificación de las fuentes estándar (p. ej., ć u ő en el nombre de un invitado) no se vería bien sin incrustar una fuente.

### D-41 · Copias de seguridad cifradas fuera de la plataforma (paso 1.11)

- **Contexto.** Supabase Free no incluye copias ni protege de la pausa. Las copias contienen datos de menores: deben quedar en la UE, cifradas y con acceso restringido. El usuario confirmó la opción C (copia propia cifrada) el 2026-12-14, sin pasar a Pro.
- **Decisión.**
  - `.github/workflows/backup.yml`: una ejecución diaria (`cron: "17 3 * * *"`, UTC) y `workflow_dispatch`, un único trabajo en el Environment `production`, `contents: read`, concurrencia `backup` sin cancelación y 20 minutos de límite. Toda la lógica está en `scripts/backup/` (TypeScript con `tsx`, probada con un ejecutor falso): `pnpm exec tsx scripts/backup/main.ts`.
  - Escritura de actividad: antes del volcado se actualiza una única fila de `app_private.backup_heartbeat` (esquema no expuesto, RLS activa, sin políticas ni permisos para `anon` ni `authenticated`; D-25). Si falla, falla el trabajo.
  - Volcado en tres ficheros con `supabase db dump --remote=<session pooler>` (roles, esquema y datos con `COPY`, incluido `auth.users`), comprobaciones previas al cifrado, `tar` y cifrado con `age -R scripts/backup/recipients.txt` para dos custodios (claves X25519 públicas en el repositorio; las privadas solo en sus gestores de contraseñas).
  - Subida con `aws s3 cp` a Backblaze B2 en la región UE Central (`https://s3.<región>.backblazeb2.com`, API compatible con S3; el código solo acepta `eu-central-NNN`), con verificación del tamaño. Retención de 30 días con una regla de ciclo de vida de B2 (ocultar a los 30 días y borrar al día siguiente) configurada a mano; el trabajo nunca borra. Sin artefactos de GitHub ni caché de los volcados.
  - Secretos del Environment `production`, solo en el paso de copia: `SUPABASE_BACKUP_DB_URL`, `B2_REGION`, `B2_BUCKET`, `B2_KEY_ID`, `B2_APPLICATION_KEY`. La lista permitida de secretos de `workflows-security.test.ts` pasa a `migrations.yml` y `backup.yml`.
  - Alertas: cualquier fallo deja la ejecución en rojo y GitHub envía su correo por defecto; no hay servicio de alertas propio.
  - Entrada `skip_keepalive` (booleana, por defecto `false`) para el ensayo previo a fusionar, cuando la tabla de actividad aún no existe en producción; la ejecución programada siempre escribe. Se pasa solo por el `env` del paso.
  - Documentación y ensayos de restauración: `docs/BACKUPS.md`.
- **Alternativas descartadas.** Cloudflare R2 (descartado el 2026-12-14: exige tarjeta de crédito y cobra automáticamente por encima del nivel gratuito, sin tope de gasto; el proyecto debe ser totalmente gratuito); pasar a Supabase Pro (coste, y sigue siendo una copia dentro del mismo proveedor); subir los volcados como artefactos de GitHub (sin control de la UE ni de la retención); guardarlos en el repositorio.
- **Consecuencias.**
  - Riesgo asumido: el repositorio es público y GitHub desactiva los flujos programados tras 60 días sin actividad; mitigación documentada (comprobación periódica y reactivación), sin automatización extra.
  - Riesgo asumido: Supabase Free sigue pudiendo pausar el proyecto; la copia ya subida a B2 no depende de ello.
  - Coste: 0 dólares dentro de los 10 GB gratuitos de B2; sin tarjeta no se puede generar ningún cargo. La región de la cuenta (UE Central) se elige al crear la cuenta y no se puede cambiar después.
  - Enmienda a D-27: no se exige Pro antes de datos reales de menores; la puerta es esta copia más una restauración probada (ensayos de `docs/BACKUPS.md`). D-17 sigue abierta.
  - La primera ejecución real (spike) se hace desde `feature-1-core` con el Environment ampliado temporalmente y `skip_keepalive`; la escritura de actividad se verifica tras fusionar. Ver el registro de desviaciones del ROADMAP.

### D-42 · Paleta deportiva «Estadio» (paso D.3)

- **Contexto.** Paso D.3, antes de cerrar la fase 1. Los colores de D.1/D.2 (pizarra blanquecina, tinta verdosa y oscuro gris verdoso) no transmitían un aire deportivo. Además, el amarillo `marker` se había colado en avisos y en la insignia «Dorsal repetido», diluyendo su significado de «necesita minutos». El usuario eligió el candidato A «Estadio» el 2026-12-15 tras comparar varias paletas.
- **Decisión.**
  - **Valores.** Se sustituyen los valores de los 21 tokens de color (nombres, tipografía, disposición y forma de los tokens de sombra no cambian). Claro: `board` `#f5f8fb`, `board-2` `#e2e9f1`, `ink` y `primary` `#0d1421`, `ink-2` `#46546a`, `line` `#c6d0dc`, `line-strong` `#707e94`, `felt` `#10853a`, `felt-2` `#0d7632`, `magnet` `#d7192a`, `magnet-gk` y `focus` `#1b4fd6`. Oscuro: azul marino nocturno (`board` `#0d1626`, `board-2` `#162238`), `ink` `#eef3fa`, `line-strong` `#6d7f9b`, `felt` `#0f7031`, `focus` `#8fb4ff`. El amarillo `marker` (`#ffd21f`) y los imanes siguen iguales en los dos temas. Los valores completos están en `DESIGN.md` y `src/app/globals.css`; las sombras cambian solo de color.
  - **Amarillo exclusivo.** `marker` solo significa «necesita minutos». Los avisos pasan a raya lateral `line-strong` con texto de tinta (15 avisos) y «Dorsal repetido» a contorno interior de 1,5 px de tinta, sin relleno.
  - **Dos pruebas de guarda.** `src/app/marker-exclusivity.test.ts` impide usar `marker` fuera de una lista permitida de componentes de «necesita minutos» y `src/app/globals.contrast.test.ts` comprueba que los colores de `DESIGN.md` coinciden con `globals.css`.
- **Alternativas descartadas.** Los otros candidatos de la comparación; un token nuevo `notice` para los avisos; recolorear los imanes o el amarillo; una regla de ESLint o un componente `<Notice>` (se mantiene el cambio de una palabra en cada aviso; el test impide la regresión).
- **Consecuencias.** Enmienda las partes de paleta de D-29 (el oscuro es azul marino) y de D-30 (valores de `--line-strong` y ratios de las decisiones de contraste). Los 24 pares de contraste cumplen su umbral en ambos temas sin bajar ninguno. El PDF del informe, el manifiesto de la PWA y los iconos no cambian. Revertir es deshacer los commits de D.3: los nombres de token no cambian.

---

## Abiertas

Sin resultado decidido. Cada una se cierra en el paso indicado. No se adelanta en ningún documento.

| ID | Tema | Detalle | Estado | Se decide en |
|---|---|---|---|---|
| D-16 | Estadísticas para las familias | Qué ven exactamente (minutos por jugador, goles, resultados) | Abierta | Paso 4.2 |
| D-17 | Foto de la ficha federativa | Datos de menores: consentimiento de los padres para menores de 14 (LOPDGDD, art. 7), alojamiento en la UE, quién la ve y cuánto se conserva | Abierta | Candidatas |
| D-22 | Cache Components de Next.js | El esqueleto los deja desactivados (no hay datos que cachear). Revisar si compensan cuando haya páginas de lectura, como el enlace de las familias | Abierta | Fase de familias |
