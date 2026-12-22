# Pruebas manuales con la app real

Reúne en un solo sitio las comprobaciones de «Revisar» de cada paso de `docs/ROADMAP.md` que hay que hacer a mano, sobre la app desplegada y en dispositivos reales. Quedan fuera las que solo piden ejecutar tests, que ya pasan en la CI.

## Cómo usar este documento

- Marca cada prueba al hacerla: cambia `[ ]` por `[x]` si pasa o por `[!]` si hay un problema.
- Anota en «Comentarios» cualquier problema: qué hiciste, qué esperabas y qué viste, con el dispositivo y el navegador. Si todo fue bien, puedes dejarlo vacío.
- Un `[!]` se resuelve con su propio cambio. Cuando esté corregido, vuelve a hacer la prueba y márcala `[x]`, dejando el comentario con la referencia del commit.
- Rellena la fecha y los dispositivos de cada sesión.

**Antes de empezar.** Para las pruebas de partidos, crea un equipo de prueba con jugadores inventados y bórralo al terminar, para no mezclar datos falsos de menores con los reales (regla 11). Para la importación desde la RFAF usa el equipo real. Hace falta un iPhone, un Android y un ordenador, además de la cuenta de administrador y una de entrenador de prueba.

App: <https://gestiona-equipo-one.vercel.app/>

## Sesión 1 · Acceso e instalación

Fecha: · Dispositivos:

| Estado | N.º | Prueba | Paso | Comentarios |
|---|---|---|---|---|
| [ ] | 1.1 | Abrir la raíz de la app sin sesión: lleva a «Entrar» y, tras entrar, a «Mis equipos». | Cierre F5 | |
| [ ] | 1.2 | Comprobar que no existe ninguna página de registro público. | 1.5 | |
| [ ] | 1.3 | Como administrador, ver «Administración» junto a «Salir» en «Mis equipos» y dar acceso a un entrenador de prueba. | 1.5, cierre F5 | |
| [ ] | 1.4 | Entrar como ese entrenador: solo ve sus equipos y no ve «Administración». | 1.5 | |
| [ ] | 1.5 | Instalar la app en la pantalla de inicio del iPhone (Safari) y abrirla desde el icono; se ve la imagen de arranque. | 4.1 | |
| [ ] | 1.6 | Instalar la app en Android (Chrome) y abrirla desde el icono; el icono adaptable no recorta la marca. | 4.1 | |
| [ ] | 1.7 | La cabecera no queda bajo la barra de estado ni el notch, en vertical y en horizontal. | 4.1 | |

## Sesión 2 · Partido en vivo (equipo de prueba)

Fecha: · Dispositivos:

| Estado | N.º | Prueba | Paso | Comentarios |
|---|---|---|---|---|
| [ ] | 2.1 | Crear un equipo de F7 y comprobar los valores sugeridos; el formulario solo ofrece 7, 8 u 11 jugadores en el campo. | 1.6, 2.2 | |
| [ ] | 2.2 | Añadir jugadores con dorsales distintos en cada equipación; recargar y comprobar que todo sigue guardado. | 1.6 | |
| [ ] | 2.3 | Crear un partido pasado y otro futuro y verlos en «Jugados» y «Próximos». | 1.7 | |
| [ ] | 2.4 | Cambiar la duración de un partido y comprobar que el equipo conserva la suya; el formulario del partido no ofrece los jugadores en el campo. | 1.7, 2.2 | |
| [ ] | 2.5 | Poner la alineación con una formación, arrancar el reloj y ver los imanes en sus huecos. | 2.3 | |
| [ ] | 2.6 | Hacer dos cambios; el suplente ocupa el hueco del que sale. | 1.8, 2.4 | |
| [ ] | 2.7 | Intercambiar un defensa con un medio: solo cambian sus huecos; anular el intercambio y ver que vuelven. | 2.4 | |
| [ ] | 2.8 | Cambiar la formación en directo: los imanes se recolocan y los minutos no cambian. | 2.4 | |
| [ ] | 2.9 | Bloquear la pantalla un minuto, desbloquear y comprobar que el reloj sigue bien. | 1.8 | |
| [ ] | 2.10 | Pausar, terminar el periodo, deshacerlo y comprobar los minutos y los colores. | 1.8 | |
| [ ] | 2.11 | Apuntar un gol de un invitado y uno del rival; el marcador es correcto. | 1.9 | |
| [ ] | 2.12 | Anular un gol y un cambio desde las correcciones y recuperarlos. | 1.9 | |
| [ ] | 2.13 | Añadir después del partido un cambio olvidado con su minuto y comprobar los minutos recalculados; una corrección fuera de las reglas avisa pero se guarda. | 1.9 | |
| [ ] | 2.14 | Terminar el partido y compartir el PDF por WhatsApp; el resultado es correcto y en cada fila los tiempos suman el total. | 1.10 | |
| [ ] | 2.15 | Hacer una corrección después del final y comprobar que el siguiente PDF la refleja. | 1.10 | |
| [ ] | 2.16 | En el ordenador, «Descargar PDF» descarga el archivo. | 1.10 | |
| [ ] | 2.17 | Abrir un partido jugado antes de la Fase 2 (si existe) y comprobar que se ve y se calcula como antes. | 2.2, 2.3 | |

## Sesión 3 · Sin conexión, sincronización y RFAF

Fecha: · Dispositivos:

| Estado | N.º | Prueba | Paso | Comentarios |
|---|---|---|---|---|
| [ ] | 3.1 | Con el modo avión, abrir la pantalla del partido: carga. | 4.1 | |
| [ ] | 3.2 | Con el modo avión, registrar un partido completo con cambios y goles. | 4.2 | |
| [ ] | 3.3 | Cerrar la app y reabrirla sin conexión: el partido sigue intacto. | 4.2 | |
| [ ] | 3.4 | Quitar el modo avión y ver el estado «sincronizado». | 4.3 | |
| [ ] | 3.5 | Abrir el mismo partido en otro dispositivo: los minutos coinciden. | 4.3 | |
| [ ] | 3.6 | Cortar la red a mitad del envío y comprobar que no se duplican eventos. | 4.3 | |
| [ ] | 3.7 | Tomar el relevo desde el segundo dispositivo, tras la confirmación. | 4.3 | |
| [ ] | 3.8 | Como administrador, pegar las URLs del equipo real y ver la vista previa de plantilla y calendario. | 3.1 | |
| [ ] | 3.9 | Pegar una URL de otro dominio o de otra página de la RFAF: se rechaza sin hacer ninguna petición. | 3.1 | |
| [ ] | 3.10 | Importar el equipo y comparar plantilla y calendario con la web de la RFAF; la app funciona después sin volver a consultarla. | 3.2 | |
| [ ] | 3.11 | Pulsar «Actualizar desde la RFAF», revisar la vista previa y aplicar: los partidos jugados y sus minutos no cambian. | 3.3 | |

## Sesión 4 · Familias, estadísticas y copias

Fecha: · Dispositivos:

| Estado | N.º | Prueba | Paso | Comentarios |
|---|---|---|---|---|
| [ ] | 4.1 | Con dos partidos terminados, abrir «Estadísticas» y comprobar a mano los minutos de un jugador (enteros, truncados, como en los PDF). | 5.2 | |
| [ ] | 4.2 | Ordenar la tabla por una columna, salir y volver: recuerda el orden. | 5.2 | |
| [ ] | 4.3 | Generar el enlace de familias y abrirlo en un móvil sin sesión: calendario, marcadores y goles de la temporada. | 5.1, 5.2 | |
| [ ] | 4.4 | En el enlace de familias no aparecen minutos ni ningún acceso al informe (D-16). | 5.2 | |
| [ ] | 4.5 | Regenerar el enlace y comprobar que el antiguo deja de funcionar. | 5.1 | |
| [ ] | 4.6 | Ver la última copia de seguridad y su fecha. | 1.11 | |
| [ ] | 4.7 | Restaurar una copia en un entorno de prueba siguiendo `docs/BACKUPS.md` (sección 7, «Restaurar») y comprobar los datos. | 1.11 | |

## Al terminar

| Estado | N.º | Prueba | Comentarios |
|---|---|---|---|
| [ ] | 5.1 | Borrar el equipo de prueba y el acceso del entrenador de prueba. | |
| [ ] | 5.2 | Anotar en la nota del paso correspondiente de `docs/ROADMAP.md` las pruebas hechas y los problemas encontrados. | |
