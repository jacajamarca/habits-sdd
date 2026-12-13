# Tareas: hábitos y rachas diarias

- **Plan:** `specs/habits-streaks/plan.md`
- **Spec:** `specs/habits-streaks/spec.md`
- **Regla:** el orden es el orden de dependencia. Cada tarea asume las anteriores y está pensada para ≤30 min. No se marca hasta que `pnpm lint && pnpm format:check && pnpm test` pase; si toca UI, además su E2E.

## Fase 0 — Acuerdos y base

- [x] **T01 · Actualizar spec: archivo y racha** — RF-04, RF-05, RF-15, RF-16, RF-19 · ~20 min
  - Hecho cuando: `spec.md` refleja archivo desde el día siguiente y racha sobre días elegibles, sin contradicciones en esos RF, y queda marcada para aprobación.

- [x] **T02 · Actualizar spec: calendario, backup, errores, multitarea, nombres, orden y accesibilidad** — RF-01, RF-07, RF-10, RF-18, RF-22, RF-23, RF-24, RF-26 · ~25 min
  - Hecho cuando: las 12 enmiendas de la sección 8 del plan están en `spec.md`, los 26 RF tienen criterio de verificación y la spec pasa a v1.1 aprobada.

- [x] **T03 · Crear `package.json`, scripts y `.gitignore`** — RF-25, RF-26 · ~15 min
  - Hecho cuando: `pnpm install` termina sin errores, `pnpm build` genera `dist/` y existen los scripts `dev`, `build`, `preview`, `test`, `test:e2e`, `lint`, `format` y `format:check`.

- [x] **T04 · Configurar ESLint y Prettier** — RF-25, RF-26 · ~20 min
  - Hecho cuando: `pnpm lint` y `pnpm format:check` salen en 0, `pnpm format` no cambia archivos ya formateados y `package.json` solo declara Vite, Vitest, Playwright, ESLint y Prettier.

- [x] **T05 · Configurar Vitest y test de humo** — RF transversales · ~15 min
  - Hecho cuando: `pnpm test` ejecuta un test de humo en entorno Node y pasa, sin dependencias extra.

- [x] **T06 · Configurar Playwright y E2E de humo** — RF-25 · ~20 min
  - Hecho cuando: `pnpm build && pnpm test:e2e` ejecuta el humo contra `preview` en Chromium y pasa.

- [x] **T07 · Crear `index.html` y tokens/base CSS** — RF-25, RF-26 · ~25 min
  - Hecho cuando: `pnpm dev` muestra skip link, `header`, `main`, `footer`, `lang="es"` y no carga ningún recurso externo; el contraste de los tokens de texto y fondo cumple AA.

- [x] **T08 · Crear layout y componentes CSS base** — RF-26 · ~25 min
  - Hecho cuando: a 320 px y 1280 px no hay scroll horizontal, el foco es visible y las clases base de tarjeta, botón, aviso y diálogo renderizan sin errores.

## Fase 1 — Dominio de fechas

- [x] **T09 · Implementar parseo, formato y fecha de hoy** — RF-13, RF-14 · ~20 min
  - Hecho cuando: los unitarios cubren fechas válidas, inválidas, bisiestas y `todayLocal` con un reloj fijo, y pasan.

- [x] **T10 · Implementar suma, resta y diferencia de días** — RF-13, RF-18 · ~20 min
  - Hecho cuando: los unitarios pasan para cambios de mes, año, bisiesto y desplazamientos negativos.

- [x] **T11 · Implementar ventana de últimos 30 días** — RF-18, RF-19 · ~15 min
  - Hecho cuando: la ventana incluye hoy, tiene 30 elementos y los unitarios pasan para fin de mes, año y bisiesto.

## Fase 2 — Dominio de rachas

- [x] **T12 · Calcular días elegibles y filtrar archivos** — RF-04, RF-19 · ~25 min
  - Hecho cuando: los unitarios cubren creación, periodo abierto, periodo cerrado, corte y días fuera de seguimiento, y pasan.

- [x] **T13 · Calcular racha actual** — RF-04, RF-15 · ~25 min
  - Hecho cuando: los unitarios pasan para hoy marcado, hoy sin marcar con ayer marcado, dos días sin marcar, hueco, creación hoy y hábito archivado.

- [x] **T14 · Calcular mejor racha y total** — RF-16, RF-17 · ~20 min
  - Hecho cuando: los unitarios pasan para racha vacía, racha única, racha larga, empate, archivo que une rachas y total con marcas.

- [x] **T15 · Calcular estados del calendario** — RF-18, RF-19 · ~20 min
  - Hecho cuando: los unitarios pasan para completado, no completado, pendiente, fuera por creación y fuera por archivo.

- [x] **T16 · Crear selector de métricas y reloj inyectable** — RF-14, RF-15, RF-16, RF-17, RF-18 · ~20 min
  - Hecho cuando: una sola llamada devuelve actual, mejor, total, estado de hoy y archivado para cuatro escenarios, y el dominio no importa DOM ni almacenamiento.

## Fase 3 — Dominio de hábitos

- [x] **T17 · Normalizar y validar nombres** — RF-01, RF-10 · ~25 min
  - Hecho cuando: los unitarios pasan para vacío, solo espacios, 60/61 puntos, control chars, duplicado exacto, duplicado por mayúsculas, duplicado con archivado y renombrado a sí mismo.

- [x] **T18 · Crear y renombrar hábitos** — RF-01, RF-02 · ~20 min
  - Hecho cuando: crear devuelve un hábito con id, fecha y periodos vacíos; renombrar conserva historial; ambos casos y sus errores pasan en unitarios.

- [x] **T19 · Marcar y desmarcar el día actual** — RF-04, RF-11, RF-12, RF-13 · ~20 min
  - Hecho cuando: marcar dos veces no duplica, desmarcar elimina la marca y un hábito archivado o una fecha distinta devuelve error; unitarios en verde.

- [x] **T20 · Archivar y desarchivar** — RF-03, RF-04, RF-05, RF-19 · ~25 min
  - Hecho cuando: archivar en A crea periodo desde A+1, desarchivar en U cierra en U-1, mismo día o día siguiente no genera días archivados y los unitarios pasan.

- [x] **T21 · Reordenar hábitos activos** — RF-07 · ~15 min
  - Hecho cuando: subir/bajar intercambia con el vecino activo, ignora archivados, no mueve extremos y los unitarios pasan.

- [x] **T22 · Eliminar hábitos** — RF-06 · ~15 min
  - Hecho cuando: eliminar quita el hábito y todas sus marcas, no afecta a otros y los unitarios pasan.

## Fase 4 — Backup

- [x] **T23 · Crear sobre de exportación** — RF-23 · ~15 min
  - Hecho cuando: el sobre incluye app, versión, fecha y estado completo (creación, archivos, orden y revisión), y el unitario pasa.

- [x] **T24 · Parsear y validar estructura de importación** — RF-24 · ~25 min
  - Hecho cuando: los unitarios pasan para JSON inválido, app incorrecta, versión desconocida, campos faltantes y tipos erróneos.

- [x] **T25 · Validar invariantes y límites de importación** — RF-24 · ~30 min
  - Hecho cuando: los unitarios rechazan duplicados, fechas imposibles o futuras, marcas en archivo, nombres inválidos, periodos solapados y archivos fuera de los límites.

- [x] **T26 · Verificar round-trip exportar/importar** — RF-23, RF-24 · ~20 min
  - Hecho cuando: exportar y volver a importar produce un estado equivalente y los mensajes de error son específicos; unitarios en verde.

## Fase 5 — Persistencia

- [x] **T27 · Implementar carga, guardado y borrado** — RF-20 · ~25 min
  - Hecho cuando: los unitarios con Storage falso pasan para vacío, guardar, cargar y borrar; la clave usada es `habits-sdd:v1`.

- [x] **T28 · Manejar corrupción, indisponibilidad y cuota** — RF-21, RF-22 · ~25 min
  - Hecho cuando: los unitarios distinguen vacío, corrupto, bloqueado y cuota, y nunca sobrescriben datos ilegibles.

- [x] **T29 · Implementar revisión y evento `storage`** — RF-20, multitarea · ~25 min
  - Hecho cuando: leer una revisión distinta se detecta, el evento externo notifica y no se escribe con revisión obsoleta; unitarios en verde.

- [x] **T30 · Crear store: carga, estado y acciones básicas** — RF-20, RF-21, RF-22 · ~25 min
  - Hecho cuando: el store arranca en `ready`, `empty`, `corrupt` o `unavailable`, y las acciones básicas actualizan y persisten; unitarios en verde.

- [x] **T31 · Integrar persistencia, dirty y reintento** — RF-20, RF-21 · ~25 min
  - Hecho cuando: un fallo de escritura deja dirty, conserva el estado en memoria y un reintento guarda; unitarios en verde.

- [x] **T32 · Implementar conflicto entre pestañas** — RF-20, multitarea · ~25 min
  - Hecho cuando: una revisión cambiada aborta la escritura, el estado pasa a `conflict` y recargar restaura la versión almacenada; unitarios en verde.

- [x] **T33 · Implementar importación, reinicio y recuperación** — RF-22, RF-24 · ~25 min
  - Hecho cuando: importar sustituye, reiniciar deja estado vacío y ambos funcionan desde `corrupt`; unitarios en verde.

- [x] **T34 · Refrescar el día en el store** — RF-14 · ~15 min
  - Hecho cuando: cambiar el reloj inyectado y refrescar recalcula métricas y estado sin recargar; unitario en verde.

## Fase 6 — UI núcleo

- [x] **T35 · Crear render raíz, delegación y restauración de foco** — RF-08, RF-26 · ~25 min
  - Hecho cuando: un cambio de estado re-renderiza, el foco vuelve al mismo control por `data-focus-key` y los clics llegan por delegación.

- [x] **T36 · Crear toolbar, feedback y estado vacío** — RF-09, RF-10, RF-21 · ~25 min
  - Hecho cuando: se ven acciones de crear/exportar/importar/archivados, el aviso usa `aria-live` y sin hábitos aparece el vacío con CTA.

- [x] **T37 · Crear tarjeta de hábito con métricas** — RF-08, RF-11, RF-12 · ~25 min
  - Hecho cuando: la tarjeta muestra nombre, estado de hoy, racha actual, mejor racha y total, y el botón de hoy refleja el estado.

- [x] **T38 · Crear componente de calendario** — RF-18, RF-19, RF-26 · ~25 min
  - Hecho cuando: muestra 30 días con los cuatro estados, cada celda tiene etiqueta accesible y el estado no depende solo del color.

- [x] **T39 · Conectar marcar y desmarcar hoy** — RF-11, RF-12, RF-13 · ~20 min
  - Hecho cuando: el botón marca/desmarca, actualiza métricas y calendario, persiste y muestra error si el hábito está archivado.

- [x] **T40 · Crear diálogo de crear/renombrar con validación** — RF-01, RF-02, RF-10 · ~25 min
  - Hecho cuando: crear y renombrar abren diálogo, los errores se muestran dentro y no se cierra hasta corregir o cancelar.

- [x] **T41 · Crear confirmación de eliminación** — RF-06 · ~15 min
  - Hecho cuando: eliminar abre confirmación con el nombre, cancelar no borra y confirmar elimina y actualiza la lista.

- [x] **T42 · Crear archivo, desarchivo y vista de archivados** — RF-03, RF-05, RF-08 · ~25 min
  - Hecho cuando: archivar mueve a la vista separada, desarchivar vuelve al final de activos y las métricas archivadas se ven congeladas.

- [x] **T43 · Conectar reordenar con botones** — RF-07 · ~15 min
  - Hecho cuando: subir/bajar reordena, persiste tras recargar y los botones tienen nombre accesible.

- [x] **T44 · Añadir refresco a medianoche y al volver a la pestaña** — RF-14 · ~20 min
  - Hecho cuando: con reloj simulado, al cambiar el día la vista se actualiza sin recargar y el día anterior pasa a histórico.

## Fase 7 — Backup y errores en UI

- [x] **T45 · Implementar descarga de exportación** — RF-23 · ~20 min
  - Hecho cuando: el botón descarga un `.json` con nombre fechado, contenido válido y sin peticiones de red.

- [x] **T46 · Implementar selección y validación de importación** — RF-24 · ~25 min
  - Hecho cuando: seleccionar archivo valida tamaño y JSON, y un archivo inválido muestra el motivo sin cambiar datos.

- [x] **T47 · Implementar resumen y confirmación de importación** — RF-24 · ~20 min
  - Hecho cuando: un archivo válido muestra hábitos/marcas a sustituir y solo tras confirmar se reemplaza el estado.

- [x] **T48 · Implementar modo recuperación por corrupción** — RF-22 · ~25 min
  - Hecho cuando: datos corruptos bloquean mutaciones y ofrecen exportar crudo, importar backup o reiniciar con confirmación.

- [x] **T49 · Implementar aviso de almacenamiento no disponible** — RF-21 · ~20 min
  - Hecho cuando: un fallo de escritura muestra aviso persistente, permite reintentar/exportar y avisa al cerrar si hay cambios sin guardar.

- [x] **T50 · Implementar aviso de conflicto entre pestañas** — RF-20, multitarea · ~20 min
  - Hecho cuando: el conflicto muestra recargar/exportar, bloquea escrituras y recargar trae la versión más reciente.

- [x] **T51 · Unificar mensajes de error y `aria-live`** — RF-10, RF-21, RF-22, RF-24, RF-26 · ~15 min
  - Hecho cuando: todos los errores de nombre, importación y almacenamiento salen en español con un único patrón visual y anuncio accesible.

## Fase 8 — Accesibilidad y responsive

- [x] **T52 · Asegurar foco, Escape y retorno en diálogos** — RF-26 · ~20 min
  - Hecho cuando: abrir un diálogo enfoca el primer control, Escape cierra y el foco vuelve al botón que lo abrió.

- [x] **T53 · Revisar etiquetas, `aria-pressed` y reordenar por teclado** — RF-26 · ~20 min
  - Hecho cuando: todos los controles tienen nombre accesible, el estado de hoy se anuncia y se puede reordenar solo con teclado.

- [x] **T54 · Ajustar responsive, tamaños táctiles y contraste** — RF-26 · ~20 min
  - Hecho cuando: a 320/375/1280 px no hay desbordes, los objetivos táctiles miden al menos 44 px y el contraste manual cumple AA.

- [x] **T55 · Ejecutar checklist manual de accesibilidad** — RF-26 · ~20 min
  - Hecho cuando: la checklist de semántica, foco, etiquetas, contraste y estado no solo por color está completa y sin fallos abiertos.

## Fase 9 — E2E y cierre

- [x] **T56 · E2E de crear, renombrar, eliminar y validación** — RF-01, RF-02, RF-06, RF-10 · ~30 min
  - Hecho cuando: el spec de Playwright cubre los cuatro flujos, incluidos duplicados y confirmación, y pasa en Chromium.

- [x] **T57 · E2E de marcar, desmarcar y persistencia** — RF-11, RF-12, RF-20 · ~25 min
  - Hecho cuando: marcar, recargar y desmarcar mantiene el estado esperado y el test pasa.

- [x] **T58 · E2E de archivar, desarchivar, reordenar y métricas archivadas** — RF-03, RF-05, RF-07, RF-08 · ~30 min
  - Hecho cuando: los cuatro flujos se verifican, incluido el orden tras recargar y las métricas congeladas, y el test pasa.

- [x] **T59 · E2E de calendario y estados pendiente/fuera de seguimiento** — RF-18, RF-19 · ~25 min
  - Hecho cuando: se comprueban los cuatro estados y la ventana de 30 días, y el test pasa.

- [x] **T60 · E2E de medianoche y salto de varios días** — RF-13, RF-14 · ~30 min
  - Hecho cuando: con el reloj de Playwright, el cambio de día y un salto de tres días recalculan la vista y el test pasa.

- [x] **T61 · E2E de exportar e importar válido** — RF-23, RF-24 · ~30 min
  - Hecho cuando: se descarga el JSON, se importa y el estado coincide, y el test pasa.

- [x] **T62 · E2E de importación inválida, versión y tamaño** — RF-24 · ~25 min
  - Hecho cuando: los tres casos muestran error y no modifican datos, y el test pasa.

- [x] **T63 · E2E de almacenamiento bloqueado, corrupto y recuperación** — RF-21, RF-22 · ~30 min
  - Hecho cuando: se simulan ambos fallos y se verifica aviso, exportación cruda y reinicio confirmado, y el test pasa.

- [x] **T64 · E2E de conflicto entre pestañas** — RF-20, multitarea · ~25 min
  - Hecho cuando: dos páginas provocan conflicto, se muestra el aviso y no hay sobrescritura silenciosa.

- [x] **T65 · E2E de red externa bloqueada, teclado y 320 px** — RF-25, RF-26 · ~30 min
  - Hecho cuando: no hay peticiones externas, el flujo principal se completa solo con teclado y no hay desbordes a 320 px.

- [ ] **T66 · Cerrar cobertura del 100 % en `src/domain/`** — RF-04, RF-13 a RF-19, RF-23, RF-24 · ~25 min
  - Hecho cuando: `pnpm test -- --coverage` muestra 100 % de ramas en `src/domain/` y los umbrales fallan si baja.
  - **Pendiente (2026-12-10):** `vitest --coverage` requiere `@vitest/coverage-v8`, que queda fuera de las dependencias permitidas por `AGENTS.md` y `tests/spec/tooling.test.mjs`. Decisión del usuario: dejar esta tarea pendiente sin añadir el paquete.

- [x] **T67 · Verificación final y actualización de documentos** — Todos · ~20 min
  - Hecho cuando: `pnpm lint && pnpm format:check && pnpm test && pnpm test:e2e` pasa, la checklist de la spec está completa y `AGENTS.md`/`plan.md` reflejan el estado real.
  - Verificado el 2026-12-10 con binarios locales: ESLint, Prettier, 220 unitarios, build y 27 E2E en verde. `AGENTS.md`, `plan.md` y la checklist de accesibilidad están actualizados. T66 queda pendiente por decisión explícita del usuario.

**Ruta crítica:** T03 → T05 → T09 → T12 → T13 → T16 → T17 → T19 → T27 → T30 → T35 → T39 → T56 → T67.
