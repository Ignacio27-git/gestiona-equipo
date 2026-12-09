# Product

<!-- impeccable:product-schema 1 -->

> Los encabezados siguen el esquema de la skill `impeccable` (en inglés, porque la herramienta los lee); el contenido está en español (D-02).

## Platform

web

App web instalable (PWA), primero el móvil. Se usa sobre todo en el teléfono; el escritorio sirve para administrar y revisar.

## Users

- **Entrenadores (usuario principal).** Técnicos del club con titulación, acostumbrados a herramientas deportivas. Durante el partido están de pie en la banda, con el móvil en una mano, a pleno sol o con lluvia, y con prisa: el partido no se para para mirar la app. Su trabajo: repartir los minutos de juego de forma equilibrada, hacer los cambios a tiempo, apuntar los goles y entregar al club el informe de minutos al terminar.
- **Administrador.** Da de alta a mano a los entrenadores e importa los equipos desde las URLs de la RFAF (D-05, D-28). Trabaja con más calma, a menudo en el ordenador.
- **Familias.** Sin cuenta, con un enlace secreto de solo lectura por equipo (D-07). Consultan el calendario y, según se decida en D-16, estadísticas. Uso tranquilo, en casa o en la grada.

## Product Purpose

Controlar los minutos que juega cada jugador para repartirlos de forma equilibrada, llevar el marcador y los goles, y generar al final del partido un informe de minutos en PDF para el club, que se comparte normalmente por WhatsApp (D-11, D-13, D-14).

Éxito: el entrenador sabe en todo momento, de un vistazo, quién lleva menos minutos y cuánto queda; el partido queda registrado sin errores aunque no haya cobertura; el informe sale en segundos al pitido final.

## Positioning

El tiempo de cada jugador se deriva de eventos guardados (alineación, reloj, cambios, goles), no de un cronómetro en memoria: sobrevive a recargas, bloqueos de pantalla y falta de red, y cualquier olvido se corrige después con un evento nuevo. Formato y reglas de cambios configurables (F7, F11 u otros). Los datos del equipo pueden llegar del importador de la RFAF o a mano.

## Operating Context

- **Partido en vivo.** Banda del campo, de pie, una mano, luz solar directa, a veces guantes o lluvia, cobertura irregular. Interacciones de un toque y lectura instantánea; la pantalla se mantiene encendida (wake lock).
- **Antes del partido.** Elegir equipación (dorsales por equipación, D-08), alineación inicial e invitados.
- **Después del partido.** Correcciones (cambios olvidados con minuto manual), informe PDF y envío por WhatsApp.
- **Formato de origen.** Benjamín, fútbol 7, 4ª Andaluza Grupo 4 (RFAF, delegación de Granada): 7 jugadores, 2×30'. Uso cerrado dentro del club.

## Capabilities and Constraints

- Multiequipo y roles desde el primer día: administrador, entrenadores y familias (D-05).
- Jugadores con nombre obligatorio, dorsal por equipación, sin posiciones; invitados solo para un partido (D-08).
- Reloj con pausa y reanudación manuales, fin de periodo (el siguiente empieza en 0) y deshacer fin de periodo (D-11).
- Las reglas de cambios avisan, nunca bloquean (D-10).
- Gol propio = goleador y minuto; gol rival = solo minuto; sin asistencias (D-13).
- El partido en vivo funciona sin conexión (D-12).
- Datos de menores: solo los campos imprescindibles, alojamiento en la UE, sin fotos ni documentos hasta cerrar D-17.
- Pendiente: qué estadísticas ven las familias (D-16).

## Brand Commitments

- Nombre: **Gestiona Equipo**. Identidad propia; no usa colores ni escudo del club.
- Voz: tutea, cercana y deportiva. Frases cortas, vocabulario de banquillo («cambio», «al campo», «al banquillo», «descanso»), energía sin exageración. Nada de marketing ni bromas a costa de los jugadores.
- Ningún elemento de la RFAF (logotipos, nombre como marca) en la interfaz propia.

## Evidence on Hand

- Formato real del equipo de origen (F7, 2×30') y fixtures anonimizados del importador (`src/infrastructure/rfaf/__fixtures__/`).
- No hay testimonios, logotipos, fotos ni datos reales de jugadores para usar en el diseño: las maquetas usan nombres ficticios.

## Product Principles

1. **El partido no espera a la app.** Toda acción en vivo cabe en un toque y nunca depende de la red.
2. **Equidad visible.** Quién lleva menos minutos se lee de un vistazo, y no solo por el color (también por orden y por texto).
3. **Nada se pierde, todo se corrige.** Los errores se arreglan con eventos nuevos; la app avisa, no bloquea.
4. **Lo mínimo de cada menor.** Solo los datos imprescindibles.

## Accessibility & Inclusion

- Lectura a pleno sol: contraste alto (AA como mínimo; AAA en el reloj y los minutos).
- Objetivos táctiles grandes para el pulgar, también con guantes.
- La información de minutos no depende solo del color (daltonismo).
- Tema claro y oscuro.
