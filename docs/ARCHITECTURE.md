# Arquitectura

Arquitectura hexagonal: núcleo de gestión puro en el centro, independiente de la fuente de los datos; los adaptadores de importación (entrada manual, RFAF) y de persistencia (Supabase, IndexedDB) quedan fuera. Fuente de verdad del plan: `docs/ROADMAP.md`.

> **Estado.** Todavía no hay código. Todo lo de este documento está **planificado** y se confirma (o se corrige) en el paso que lo construye.

## Capas y reglas de dependencia

Las dependencias apuntan hacia dentro. Estas reglas son vinculantes.

| Capa | Contiene | Puede importar | No puede |
|---|---|---|---|
| Dominio | Equipo, formato, reglas de cambios, jugadores, eventos del partido, reloj, minutos, goles | Nada externo | React, Next.js, Supabase, IndexedDB, RFAF, E/S, relojes |
| Aplicación | Casos de uso y puertos (almacén de eventos, repositorios, importador, generador de informes) | Dominio | Adaptadores concretos, UI |
| Infraestructura | Adaptadores: Supabase, IndexedDB, importador RFAF, PDF | Aplicación, Dominio | UI |
| UI | Páginas y componentes de Next.js | Aplicación; tipos del dominio | Adaptadores de servidor, claves secretas |

- El dominio no lee el reloj: recibe los instantes como datos (D-04, D-11).
- Ningún tipo de la RFAF sale de su adaptador; el importador entrega modelos del dominio (D-04, D-06).

## Mapa de carpetas (planificado)

| Ruta | Contenido |
|---|---|
| `src/domain/` | Núcleo de gestión, TypeScript puro |
| `src/application/` | Casos de uso y puertos |
| `src/infrastructure/` | Adaptadores: `supabase/`, `local-store/` (IndexedDB), `rfaf/` (solo servidor), `pdf/` |
| `src/app/` | Rutas y UI (App Router) |
| `supabase/migrations/` | Migraciones versionadas |
| `tests/e2e/` | Pruebas E2E con Playwright |

Los tests unitarios viven junto al código (`*.test.ts(x)`). Los nombres finales se fijan en el paso 0.2.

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

El spike del paso 0.6 crea el adaptador aislado (`src/infrastructure/rfaf/`); la Fase 2 lo reutiliza.

1. El usuario elige delegación → competición → grupo → equipo; cada paso es una petición de servidor bajo demanda.
2. El adaptador abre sesión (cookie), decodifica ISO-8859-15 y lee las páginas `NFG_*` necesarias, a ritmo bajo y con un User-Agent honesto.
3. Traduce plantilla (nombre, dorsal) y calendario a modelos del dominio y los guarda una vez en nuestra base de datos.
4. Después la app solo lee nuestra base de datos. «Actualizar desde la RFAF» repite el proceso a petición del usuario.
5. Si el importador falla, la entrada manual sigue disponible (D-06).

## Quién puede llamar a servicios externos

| Servicio | Navegador | Código de servidor | Dominio |
|---|---|---|---|
| RFAF (`rfaf.es`) | No | Sí, solo en importar y actualizar | No |
| Supabase Auth | A definir en el paso 1.5 | Sí | No |
| Supabase (datos) | Según RLS, a definir en el paso 1.5 | Sí | No |
| Web Share API | Sí (informe PDF) | No | No |

## Acceso y roles (planificado)

- Administrador: da acceso a mano; sin registro público (D-05).
- Entrenadores: gestionan sus equipos y partidos; RLS por equipo.
- Familias: sin cuenta; enlace `/familias/<token>` de solo lectura por equipo, con token largo, aleatorio y regenerable (D-07).

## Secretos y datos personales

- Las claves solo existen en el entorno del servidor y nunca usan el prefijo `NEXT_PUBLIC_`.
- `.env.local` se ignora en git y `.env.example` solo contiene nombres de variables.
- Datos de menores: campos mínimos y alojamiento en la UE (Supabase y funciones de Vercel). Fotos y documentos, bloqueados hasta cerrar D-17.

## Abierto

Nada de esto está decidido. No se adelanta en ningún documento.

| Tema | Se decide en |
|---|---|
| Acceso del navegador a Supabase (RLS, cliente o solo servidor) y cuentas de entrenadores (D-18) | Paso 1.5 |
| Librería de PDF | Paso 1.10 |
| Estrategia de caché del service worker | Paso 3.1 |
| Permiso de la RFAF (D-19) | Paso 0.6 |

Ver también `docs/DECISIONS.md`.
