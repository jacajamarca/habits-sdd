# Checklist de accesibilidad — Fase 8 (RF-26)

Revisión manual y automatizada de la interfaz. Cada punto indica cómo se ha
comprobado y el resultado. Los E2E viven en `tests/e2e/accessibility.spec.js` y
`tests/e2e/shell.spec.js`.

## Semántica

- [x] `html` declara `lang="es"` y el título de la página describe la app.
  - Verificación: `shell.spec.js` («el shell usa HTML semántico en español»).
- [x] La estructura usa `header`, `main`, `footer`, `section`, `article`, `nav`
  implícito y encabezados jerárquicos (`h1` → `h2` → `h3`).
  - Verificación: `shell.spec.js` y revisión del DOM renderizado.
- [x] Existe un enlace «Saltar al contenido» que recibe el foco con `Tab` y mueve
  el foco a `main`.
  - Verificación: `shell.spec.js` («el enlace de salto recibe el foco…»).
- [x] Las tarjetas se anuncian como artículos etiquetados por el nombre del
  hábito y el calendario como región etiquetada.
  - Verificación: árbol de accesibilidad de Playwright en los E2E.

## Foco

- [x] Todos los elementos interactivos muestran un foco visible de 3 px con
  contraste suficiente (`:focus-visible` global).
  - Verificación: `shell.spec.js` («el foco es visible… a 320 y 1280 px»).
- [x] Al abrir un diálogo el foco va al primer control: el campo de nombre o el
  botón «Cancelar» en las confirmaciones.
  - Verificación: `accessibility.spec.js` («los diálogos enfocan su primer control…»).
- [x] El foco queda atrapado dentro del diálogo: `Tab` y `Mayús+Tab` ciclan entre
  sus controles y no escapan a la página ni al navegador.
  - Verificación: `accessibility.spec.js` recorre el diálogo con `Tab` y comprueba
  que el foco sigue dentro.
- [x] `Escape` cierra el diálogo sin ejecutar la acción.
  - Verificación: `accessibility.spec.js` (crear, renombrar y eliminar).
- [x] Al cerrar, el foco vuelve al botón que abrió el diálogo.
  - Verificación: `accessibility.spec.js` comprueba el retorno en cada caso.
- [x] Si el control enfocado desaparece o queda deshabilitado tras una acción, el
  foco pasa a una alternativa estable (`data-focus-fallback`).
  - Verificación: reordenar con teclado en `accessibility.spec.js`.

## Etiquetas y estado

- [x] Cada control tiene nombre accesible visible o `aria-label` («Subir Leer»,
  «Bajar Leer», «Marcar hoy: Leer», «Archivar Leer», «Eliminar Leer»).
  - Verificación: consultas `getByRole` por nombre en toda la suite E2E.
- [x] El campo de nombre está asociado a su `label` y describe las restricciones
  y el error con `aria-describedby`.
  - Verificación: `habits-core.spec.js` («valida el nombre dentro del diálogo…»).
- [x] El botón de hoy expone su estado con `aria-pressed` además del texto
  «Marcar hoy» / «Desmarcar hoy».
  - Verificación: `accessibility.spec.js` («permite marcar, desmarcar y reordenar…»).
- [x] Los avisos usan `aria-live`: `#feedback` con `role="status"` y los errores
  del diálogo con `role="alert"`. No se usa `aria-live` en contenido estático.
  - Verificación: revisión de `index.html`, `dialogs.js` y anuncios E2E.
- [x] El estado nunca se comunica solo por color: cada día del calendario lleva
  símbolo (✓, ×, ○, –), etiqueta accesible y leyenda visible; las tarjetas
  muestran texto de estado («Completado hoy», «Pendiente hoy», etc.).
  - Verificación: `habits-core.spec.js` y `calendar.js`.

## Teclado

- [x] Se puede completar el flujo principal solo con teclado: crear, renombrar,
  marcar/desmarcar, archivar/desarchivar, reordenar y eliminar.
  - Verificación: `accessibility.spec.js` (marcado y reordenado solo con teclado)
  y el resto de flujos con `Enter`/`Tab` en el diálogo.
- [x] El orden de tabulación sigue el orden visual y lógico de la página.
  - Verificación: recorrido manual y árbol de accesibilidad.

## Contraste AA

Comprobación automática de los pares principales en `accessibility.spec.js`.
Todos superan 4.5:1 (texto normal) y 3:1 (componentes).

| Par | Ratio |
|---|---|
| Texto principal `#16202a` sobre `#ffffff` | 16.48:1 |
| Texto atenuado `#4a5866` sobre `#f4f7fb` | 6.79:1 |
| Texto primario `#0b4f9c` sobre blanco | 8.04:1 |
| Blanco sobre primario `#0b4f9c` | 8.04:1 |
| Éxito `#0f6b3f` sobre blanco | 6.57:1 |
| Peligro `#a61b1b` sobre blanco | 7.52:1 |
| Aviso `#5c3d00` sobre `#fff4d6` | 9.03:1 |
| Completado `#0b4f2f` sobre `#eaf7ef` | 8.76:1 |
| No completado `#7f1414` sobre `#fdecec` | 9.14:1 |
| Pendiente `#5c3d00` sobre `#fff4d6` | 9.03:1 |
| Fuera de seguimiento `#4a5866` sobre `#f4f7fb` | 6.79:1 |

## Responsive y tamaño táctil

- [x] A 320, 375 y 1280 px no hay desbordamiento horizontal.
  - Verificación: `accessibility.spec.js` y `shell.spec.js`.
- [x] Todos los controles visibles miden al menos 44 × 44 px (botones, iconos,
  campo de texto y enlaces de acción).
  - Verificación: `accessibility.spec.js` mide cada control en los tres anchos.
- [x] Los textos largos y los nombres de hasta 60 caracteres se parten sin
  desbordar (`overflow-wrap: anywhere` en títulos, avisos y diálogos).
  - Verificación: caso de nombre largo en `accessibility.spec.js`.
- [x] Se respeta `prefers-reduced-motion` para animaciones y transiciones.
  - Verificación: `base.css`.

## Resultado

- [x] Sin fallos abiertos.
- [x] `pnpm lint && pnpm format:check && pnpm test && pnpm test:e2e` en verde
  (equivalente con binarios locales en este entorno).
