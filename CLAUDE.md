# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

Tetris en JavaScript vanilla + HTML5 Canvas. Sin `package.json`, sin build, sin linter, sin tests. Tres archivos: `index.html`, `style.css`, `game.js`. El README y la UI están en español; mantén ese idioma en textos visibles.

## Ejecutar

- Abrir `index.html` directamente, o servir estático: `python3 -m http.server 8000` (o `npx serve .`) y abrir `http://localhost:8000`.
- No hay comando de test. Verificar cambios jugando en el navegador.

## Arquitectura

Todo el juego vive en `game.js` (script clásico, `'use strict'`, estado global con `let`, sin módulos). `game.js` se carga al final de `<body>` y obtiene el DOM por `id` (`board`, `next-canvas`, `score`, `lines`, `level`, `overlay`, `overlay-title`, `overlay-score`, `restart-btn`). Renombrar un `id` en `index.html` rompe el juego.

Flujo: al cargar solo se muestra `#start-screen` (tabla de records + "Jugar"); el juego no arranca solo y "Jugar" llama a `init()`. `init()` reinicia todo el estado y arranca `requestAnimationFrame(loop)`. `loop` acumula `dropAccum` y baja la pieza cuando supera `dropInterval`; si no puede bajar llama `lockPiece()` → `merge()` → `clearLines()` → `spawn()`. `spawn()` llama `endGame()` si la pieza nueva colisiona.

Puntos no obvios:
- Piezas: matrices cuyos valores son el índice de color (1–7) en `COLORS`/`PIECES`; el mismo valor se guarda en `board` al fijar. `0` = vacío. Añadir pieza exige entrada en ambos arrays y cambiar el `7` hardcodeado en `randomPiece`.
- Rotación: `rotateCW` + `tryRotate` con kicks horizontales `[0,-1,1,-2,2]`. No es SRS.
- `collide` permite `ny < 0` (sobre el tablero) sin error; `merge` no lo protege.
- Records (sección `// ==== Records ====`): top 5 en `localStorage['tetris-records']` como `{name, score, lines, combo, date}` (se sanea al leer; JSON corrupto → lista vacía). `combo` = piezas consecutivas que limpian líneas (`clearLines` lo incrementa o lo pone a 0); se guarda `bestCombo` de la partida. `endGame()` llama `showGameOverRecords()`: input de nombre + "Guardar" solo si la puntuación entra en el top. El `keydown` global ignora eventos cuyo target es un `INPUT` y también si aún no hay partida (`current` sin definir / `#start-screen` visible).
- Pausa y game over reutilizan el mismo `#overlay`; ambos cancelan el frame con `cancelAnimationFrame(animId)`. `togglePause` reanuda llamando `loop` directo tras resetear `lastTime`.
- Puntos: soft drop +1/fila, hard drop +2/celda, líneas `LINE_SCORES[n] * level`. Velocidad: `max(100, 1000 - (level-1)*90)` ms, recalculada en `clearLines`; nivel = `floor(lines/10)+1`.
- Tamaño del canvas: `index.html` fija `width=300 height=600` (= `COLS*BLOCK` × `ROWS*BLOCK`). Cambiar `COLS`, `ROWS` o `BLOCK` exige ajustar el canvas a mano. El canvas `next-canvas` es 120×120 y `drawNext` asume cuadrícula 4×4 con bloque de 30.
- Controles en `keydown` usan `e.code` (no `e.key`): `ArrowLeft/Right/Down/Up`, `KeyX`, `Space`, `KeyP`.
