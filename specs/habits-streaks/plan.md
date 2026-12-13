# Plan técnico: hábitos y rachas diarias

- **Spec de referencia:** `specs/habits-streaks/spec.md` (v1.1, aprobada)
- **Constitución:** `docs/constitution.md`
- **Estado:** implementado (fases 1–9; T66 pendiente por restricción de dependencias)
- **Nota:** las enmiendas de la sección 8 se incorporaron en la spec v1.1 y ya están implementadas.

## 1. Enfoque y arquitectura

SPA estática, sin backend ni router. Cuatro capas con dependencias unidireccionales:

1. **Dominio puro:** fechas civiles, rachas, reglas de hábitos y validación de backups. No conoce DOM, almacenamiento ni red.
2. **Datos:** adaptador de `localStorage` y almacén único de estado con acciones, revisión y estado de error.
3. **UI:** funciones de render y componentes de presentación. No contiene reglas de negocio.
4. **Composición:** arranque, reloj de medianoche, eventos globales y conexión entre capas.

Flujo único: evento de UI → acción del almacén → validación/transformación en dominio → nuevo estado → persistencia → render completo. La UI nunca muta el estado directamente.

Se descarta una arquitectura con framework, router o librería de estado: el alcance es una sola vista y la constitución prohíbe frameworks. También se descarta renderizado incremental manual: el coste de mantener sincronizado el DOM supera el de un render completo con restauración de foco.

## 2. Módulos

| Módulo | Responsabilidad | RF principales |
|---|---|---|
| `index.html` | Shell semántico, landmarks, punto de montaje, `lang="es"` | RF-26 |
| `src/main.js` | Composición: carga inicial, reloj de medianoche, `visibilitychange`/`focus`, delegación global, arranque del render | RF-14, RF-20, RF-21 |
| `src/domain/dates.js` | Fecha civil `YYYY-MM-DD`, parseo/validación, suma/resta, ventana de 30 días, proveedor de “hoy” inyectable | RF-13, RF-14, RF-18, RF-19 |
| `src/domain/streak.js` | Secuencia de días elegibles, racha actual, mejor racha, total y estados del calendario | RF-04, RF-15, RF-16, RF-17, RF-18, RF-19 |
| `src/domain/habits.js` | Crear, renombrar, archivar, desarchivar, reordenar, eliminar, marcar/desmarcar e invariantes | RF-01 a RF-07, RF-11, RF-12 |
| `src/domain/backup.js` | Sobre de exportación, validación de importación, límites y versión de formato | RF-23, RF-24 |
| `src/data/storage.js` | Lectura/escritura/borrado en la clave `habits-sdd:v1`, corrupción, cuota, eventos `storage` | RF-20, RF-21, RF-22 |
| `src/data/store.js` | Estado único, acciones, revisión, flag de cambios sin guardar, estados `ready`/`corrupt`/`unavailable`/`conflict` | RF-20 a RF-22, RF-24 |
| `src/ui/render.js` | Render completo, restauración de foco por clave estable, delegación de acciones | RF-08, RF-26 |
| `src/ui/habit-card.js` | Tarjeta activa: estado de hoy, métricas, acciones y calendario | RF-08, RF-11, RF-12 |
| `src/ui/calendar.js` | Tira de 30 días con estados y etiquetas accesibles | RF-18, RF-19 |
| `src/ui/dialogs.js` | Diálogos nativos de confirmación, resumen de importación y recuperación | RF-06, RF-22, RF-24 |
| `src/ui/messages.js` | Mensajes compartidos de conflicto, corrupción y almacenamiento | RF-20, RF-21, RF-22, RF-26 |
| `src/ui/download.js` | Descarga local de exportaciones mediante Blob URL | RF-23, RF-25 |
| `src/styles/tokens.css` | Variables de color, espaciado, tipografía y foco | RF-26 |
| `src/styles/base.css` | Reset, base tipográfica, preferencias de movimiento | RF-26 |
| `src/styles/layout.css` | Estructura mobile-first, breakpoints y landmarks | RF-26 |
| `src/styles/components.css` | Tarjetas, calendario, botones, diálogos y avisos | RF-26 |
| `tests/unit/` | Vitest en entorno Node para dominio, backup y almacén con Storage falso | Todos los RF con lógica pura |
| `tests/e2e/` | Playwright para flujos, persistencia, reloj, errores y accesibilidad | Todos los RF con UI |

## 3. Modelo de datos

### 3.1 Estado persistido

| Entidad | Campos | Reglas |
|---|---|---|
| `AppState` | `schemaVersion`, `revision`, `updatedAt`, `habits`, `completions` | Documento único; `schemaVersion` inicial 1; `revision` entero creciente; `updatedAt` ISO solo para diagnóstico |
| `Habit` | `id`, `name`, `createdAt`, `archivePeriods` | `id` único; `name` normalizado; `createdAt` fecha civil; periodos ordenados y sin solapes |
| `ArchivePeriod` | `from`, `to` | Fechas civiles inclusivas; `to` nulo solo en el periodo abierto; como máximo uno abierto |
| `completions` | Mapa `habitId → lista de fechas` | Fechas únicas, ordenadas, válidas, no futuras, no anteriores a `createdAt`, no dentro de un periodo archivado |
| Sobre de exportación | Identificador de app, versión de formato, fecha de exportación y `AppState` | No introduce un modelo paralelo; el estado exportado es el mismo que se persiste |

No se almacenan métricas derivadas (racha actual, mejor racha, total, estados del calendario): se recalculan desde las fechas. Se descarta desnormalizarlas para evitar drift entre historial y métricas.

El orden de visualización es el orden del array `habits` para los activos. Los archivados se ordenan en su vista por fecha de archivo más reciente. No hay campo `order` separado.

### 3.2 Días elegibles y archivado

- **Día elegible:** fecha entre `createdAt` y el corte, que no pertenece a ningún periodo de archivo.
- **Corte:** hoy si el hábito está activo; el día anterior al inicio del periodo abierto si está archivado.
- **Archivar en A:** el periodo empieza en A+1; el día de la acción sigue siendo elegible.
- **Desarchivar en U:** el periodo termina en U-1; el día de la acción vuelve a ser elegible.
- **Archivar y desarchivar el mismo día o al día siguiente:** no genera días archivados.
- **Periodo mínimo real:** un día completo (archivar en A y desarchivar en A+2).
- **Calendario:** 30 fechas civiles que incluyen hoy. Estados: completado, no completado, pendiente (solo hoy sin marcar y aún elegible) y fuera de seguimiento (antes de creación o dentro de archivo).
- **Hábito archivado:** no admite marcas; sus métricas se calculan hasta el corte y se muestran como congeladas.

### 3.3 Invariantes

1. Nombres con 1 a 60 puntos de código, recortados, con espacios internos colapsados y únicos sin distinguir mayúsculas entre todos los hábitos, activos y archivados.
2. Identificadores únicos y no vacíos.
3. Fechas civiles reales, sin horas ni zonas.
4. Sin marcas duplicadas, futuras, anteriores a la creación o dentro de archivo.
5. Periodos de archivo ordenados, inclusivos, no solapados y con un máximo de uno abierto.
6. Toda marca pertenece a un hábito existente y toda clave de `completions` corresponde a un hábito existente.
7. `revision` aumenta en cada escritura confirmada.

## 4. Decisiones

### D1. Arquitectura en capas con dominio puro

**Decisión:** dominio sin DOM ni almacenamiento; UI y datos dependen del dominio, nunca al revés.
**Por qué:** cumple el principio 3 de la constitución, hace testeable la lógica sin navegador y permite cambiar la persistencia sin tocar las reglas.
**Alternativa descartada:** lógica dentro de manejadores de eventos y render. Se descarta porque mezcla responsabilidades, duplica reglas y obliga a tests de DOM.

### D2. Fechas civiles como cadenas `YYYY-MM-DD`

**Decisión:** representar días con cadenas civiles y aritmética sobre año/mes/día; “hoy” se obtiene de la hora local mediante un proveedor inyectable.
**Por qué:** evita desfases de zona horaria y DST, coincide con la constitución y simplifica comparaciones y exportación.
**Alternativa descartada:** timestamps ISO o milisegundos. Se descartan porque introducen horas, zonas y ambigüedad en el cambio de día; también se descarta una librería de fechas por la restricción de dependencias.

### D3. Archivo efectivo desde el día siguiente

**Decisión:** archivar afecta desde mañana; desarchivar afecta desde hoy; los días de archivo son completos y nunca parciales.
**Por qué:** el modelo es de fecha, no de instantes; evita decidir qué pasa si se marca y se archiva el mismo día o si se desarchiva a mediodía.
**Alternativa descartada:** archivo inmediato con exclusión del día en curso. Se descarta porque pierde la marca ya hecha o convierte un día parcial en fallo.

### D4. Racha sobre la secuencia de días elegibles

**Decisión:** la racha se calcula sobre la secuencia de días elegibles, eliminando los periodos archivados. Actual: cuenta hacia atrás desde hoy (o ayer si hoy está sin marcar); si está archivado, cuenta desde el corte y queda congelada. Mejor racha: máxima corrida de días marcados en esa secuencia. Total: número de marcas.
**Por qué:** cumple RF-04 y RF-19 (“ni suman ni rompen”) y da una única definición para activos y archivados.
**Alternativa descartada:** racha por calendario donde el archivo rompe la racha, o métricas congeladas por snapshot. Se descartan porque contradicen RF-04 y obligan a guardar estado derivado. Si producto prefiere que archivar rompa la racha, solo cambia la política de `streak.js`, no el modelo.

### D5. Documento único versionado en `localStorage`

**Decisión:** persistir todo el estado en la clave `habits-sdd:v1` como un único documento con versión de esquema y revisión.
**Por qué:** la escala es personal, el volumen es bajo y una escritura atómica simplifica consistencia, exportación e importación.
**Alternativa descartada:** una clave por hábito o IndexedDB. Se descartan por complejidad transaccional y porque no aportan ventaja para este volumen.

### D6. Fallo de escritura y corrupción sin sobrescritura silenciosa

**Decisión:** si falla la escritura, se mantiene el estado en memoria, se marca “sin guardar”, se muestra aviso persistente, se reintenta en la siguiente acción o al recuperar visibilidad y se avisa al cerrar. Si los datos son ilegibles, se entra en modo recuperación: no se escribe, se permite exportar el contenido crudo, importar un backup válido o reiniciar con confirmación.
**Por qué:** protege el historial y evita que un fallo transitorio destruya datos; además da una salida de recuperación real.
**Alternativa descartada:** reinicio automático o escritura “best effort” silenciosa. Se descartan porque pueden borrar el único historial del usuario.

### D7. Multitarea con revisión y conflicto visible

**Decisión:** cada escritura comprueba la revisión leída; si otra pestaña escribió, se aborta, se avisa y se ofrece recargar o exportar. El evento `storage` actualiza la vista si no hay cambios locales; si los hay, muestra conflicto.
**Por qué:** `localStorage` no tiene transacciones y dos pestañas pueden perder datos sin aviso.
**Alternativa descartada:** “last write wins”. Se descarta porque pierde marcas de forma invisible; también se descarta un bloqueo entre pestañas por complejidad y fragilidad.

### D8. Importación sustitutiva y validada

**Decisión:** importar valida sobre, versión, esquema e invariantes; muestra un resumen; solo tras confirmar sustituye todo. No hay fusión ni migración en el MVP. Límites: 5 MB de archivo, 1.000 hábitos y 100.000 marcas.
**Por qué:** RF-24 exige sustituir y no modificar nada si el archivo no es válido; los límites evitan bloquear la pestaña.
**Alternativa descartada:** fusión por nombre o por fechas. Se descarta porque crea duplicados y conflictos que la spec no define; también se descarta aceptar versiones desconocidas sin migración.

### D9. Orden por botones, no por arrastre

**Decisión:** reordenar con botones “subir”/“bajar” accesibles; los hábitos nuevos entran arriba; los desarchivados, al final; los archivados se listan por archivo más reciente.
**Por qué:** RF-26 exige teclado y el arrastre no tiene una alternativa táctil/teclado simple sin dependencias.
**Alternativa descartada:** drag & drop como único mecanismo. Se descarta por accesibilidad y porque añade complejidad de eventos.

### D10. Render completo con restauración de foco

**Decisión:** cada cambio re-renderiza la vista y restaura el foco por una clave estable (`data-focus-key`); delegación de eventos en el contenedor raíz.
**Por qué:** mantiene una sola fuente de verdad y reduce estados intermedios; el tamaño de la app hace innecesario un diff.
**Alternativa descartada:** actualizaciones DOM quirúrgicas por acción. Se descartan porque duplican la lógica de render y facilitan inconsistencias.

### D11. Seguridad de datos y texto

**Decisión:** todo texto de usuario se inserta como texto, nunca como HTML; se rechazan caracteres de control en nombres; se valida todo lo importado; no se cargan URLs externas.
**Por qué:** un nombre o un JSON importado son datos no confiables; además RF-25 prohíbe red.
**Alternativa descartada:** permitir HTML en nombres o confiar en el archivo importado. Se descarta por riesgo de inyección y por invariantes rotas.

### D12. Tests por capa, sin dependencias extra

**Decisión:** Vitest en Node para dominio, backup y almacén con un Storage falso; Playwright para UI, persistencia, reloj, errores, red y teclado. Cobertura de ramas del 100% en `src/domain/`. Sin jsdom, Testing Library ni axe.
**Por qué:** respeta la lista cerrada de dependencias de la constitución y coloca cada caso en la capa donde es observable.
**Alternativa descartada:** tests de DOM con jsdom/Testing Library y auditoría automática con axe. Se descartan porque añaden dependencias no permitidas; la accesibilidad se cubre con E2E de teclado y checklist manual.

### D13. Navegadores y tamaño

**Decisión:** navegadores evergreen (Chrome, Edge, Firefox y Safari recientes), base Safari 16+, viewport mínimo 320 px, mobile-first.
**Por qué:** el uso esperado es móvil y `AGENTS.md` declara mobile-first; `<dialog>` y las APIs usadas tienen soporte en esa base.
**Alternativa descartada:** soporte de navegadores antiguos o solo escritorio. Se descarta por coste de polyfills y por el público objetivo.

## 5. Flujos clave

1. **Arranque:** leer almacenamiento → validar → hidratar estado → render. Sin datos: estado vacío sin escribir. Datos inválidos: modo recuperación.
2. **Marcar/desmarcar:** validar que hoy es elegible → añadir/quitar la fecha → guardar → render. Si falla el guardado, el cambio queda en memoria con aviso.
3. **Archivar/desarchivar:** cerrar o abrir periodo con las reglas de D3 → guardar → mover entre vistas. Archivar no pide confirmación por ser reversible; eliminar sí.
4. **Medianoche:** temporizador al siguiente cambio de día más comprobación al volver a la pestaña; se recalcula “hoy”, se re-renderiza y se revalidan acciones pendientes.
5. **Importar:** seleccionar archivo → comprobar tamaño → parsear → validar → resumen → confirmar → sustituir → guardar → render. Cualquier fallo deja el estado intacto.
6. **Fallo de almacenamiento:** estado en memoria + aviso + reintento + aviso al cerrar; exportación disponible desde memoria.
7. **Corrupción:** modo recuperación con exportar crudo, importar backup o reiniciar; no se permiten mutaciones normales.
8. **Conflicto entre pestañas:** detectar revisión distinta → no escribir → aviso con recargar/exportar.

## 6. Estrategia de tests

### 6.1 Niveles

| Nivel | Herramienta | Qué cubre |
|---|---|---|
| Unitario | Vitest, entorno Node | Fechas, rachas, reglas de hábitos, validación de backups, almacén con Storage falso |
| Integración ligera | Vitest | Store + almacén falso: acciones, revisión, dirty, corrupción, conflicto |
| E2E | Playwright | UI, persistencia real, medianoche, import/export, fallos de almacenamiento, teclado, red |
| Manual | Checklist | Contraste AA, semántica, foco visible, estados no solo por color, responsive |

### 6.2 Unitarios imprescindibles

- Fechas: formato, validez, suma/resta, cambio de mes/año, bisiesto, ventana de 30 días, “hoy” inyectado.
- Rachas: sin marcas; hoy marcado; hoy sin marcar y ayer marcado; dos días sin marcar; racha de uno; racha larga; hueco; creación hoy; archivo abierto y cerrado; archivo que une rachas; mejor racha; total.
- Hábitos: nombre vacío, solo espacios, 60/61 puntos, duplicado exacto y por mayúsculas, duplicado con archivado, renombrar a sí mismo cambiando mayúsculas, control de fechas, marcar archivado, marcar futuro/pasado, reordenar, eliminar, colocar nuevo/desarchivado.
- Backup: exportar, round-trip, versión desconocida, campos faltantes, tipos incorrectos, fechas imposibles, duplicados, marcas futuras, marcas en archivo, nombres inválidos, orden inconsistente, límites de tamaño y conteo.
- Almacén: vacío, lectura válida, JSON corrupto, esquema inválido, fallo de escritura, cuota, revisión cambiada, evento externo, dirty y reintento.

### 6.3 E2E imprescindibles

- Crear, renombrar, archivar, desarchivar, reordenar y eliminar con confirmación.
- Marcar y desmarcar hoy; recargar y comprobar persistencia.
- Cambio de fecha con `page.clock`; salto de varios días; pestaña oculta y recuperada.
- Calendario con completado, no completado, pendiente y fuera de seguimiento; vista de archivados con métricas congeladas.
- Estado vacío con y sin archivados.
- Exportar: descarga, nombre, JSON válido y contenido completo (creación y periodos).
- Importar: válido, inválido, versión desconocida, archivo grande, cancelación y recuperación desde corrupción.
- Almacenamiento bloqueado y datos corruptos mediante scripts de inicialización.
- Dos pestañas: conflicto de revisión y ausencia de sobrescritura silenciosa.
- Teclado: recorrido completo, diálogos con foco atrapado y devuelto, Escape, reordenar con botones.
- Red: bloquear orígenes externos y verificar que solo se sirve el origen local.
- Responsive: 320 px y 375 px sin desbordes ni acciones inaccesibles.

### 6.4 Determinismo y entornos

- El dominio recibe la fecha actual como dependencia; los tests usan fechas fijas.
- Los E2E usan el reloj de Playwright, no esperas reales.
- El almacenamiento se simula con un Storage falso en unitarios y con scripts de página en E2E.
- E2E contra la build de producción servida por `preview`, no contra el servidor de desarrollo.
- Chromium ejecuta la suite completa; Firefox y WebKit ejecutan un humo de flujos críticos.
- Cobertura: 100 % de ramas en `src/domain/`; sin umbral global para UI.
  - **Pendiente (T66):** requiere `@vitest/coverage-v8`, fuera de las dependencias
    permitidas; la suite unitaria actual cubre los casos de la spec, pero no hay
    umbral automático de cobertura.
- Orden de verificación: lint → formato → unitarios → build → E2E.

### 6.5 Fuera de la estrategia

- No hay tests de snapshot visual: añaden mantenimiento sin cubrir reglas.
- No hay tests unitarios de DOM: la constitución limita dependencias y la UI se cubre con E2E.
- No hay auditoría automática de accesibilidad: se sustituye por checklist manual y E2E de teclado.

## 7. Cobertura de requisitos

| RF | Dónde se implementa | Cómo se verifica |
|---|---|---|
| RF-01 | `habits`, `feedback` | Unitario de validación + E2E de creación |
| RF-02 | `habits`, `habit-card` | Unitario + E2E de renombrado |
| RF-03 | `habits`, `archived-view` | Unitario de periodos + E2E de archivo |
| RF-04 | `streak`, `habits` | Unitario de exclusión + E2E de no marcable |
| RF-05 | `habits`, `archived-view` | Unitario de reanudación + E2E |
| RF-06 | `habits`, `dialogs` | Unitario de borrado + E2E con confirmación |
| RF-07 | `habits`, `store` | Unitario de orden + E2E de botones y persistencia |
| RF-08 | `habit-card`, `archived-view` | E2E de métricas visibles + unitario de valores |
| RF-09 | `feedback` | E2E de estado vacío |
| RF-10 | `habits`, `feedback` | Unitario de errores + E2E de mensajes |
| RF-11 | `habits`, `store` | Unitario de marca única + E2E |
| RF-12 | `habits`, `store` | Unitario de desmarcado + E2E |
| RF-13 | `dates`, `habits` | Unitario de fecha + E2E con reloj |
| RF-14 | `main`, `dates`, `store` | E2E de medianoche y multi-día |
| RF-15 | `streak` | Unitario exhaustivo |
| RF-16 | `streak` | Unitario exhaustivo |
| RF-17 | `streak` | Unitario |
| RF-18 | `streak`, `calendar` | Unitario de estados + E2E de calendario |
| RF-19 | `streak`, `calendar` | Unitario + E2E de fuera de seguimiento |
| RF-20 | `storage`, `store` | Unitario con Storage falso + E2E de recarga |
| RF-21 | `storage`, `feedback` | Unitario de fallo + E2E con almacenamiento bloqueado |
| RF-22 | `storage`, `dialogs`, `store` | Unitario de corrupción + E2E de recuperación |
| RF-23 | `backup` | Unitario de contenido + E2E de descarga |
| RF-24 | `backup`, `dialogs` | Unitario de validación + E2E válido/inválido |
| RF-25 | `index.html`, `main` | E2E con orígenes externos bloqueados |
| RF-26 | `render`, `dialogs`, `styles` | E2E de teclado + checklist manual |

## 8. Enmiendas de spec necesarias antes de implementar

| Punto | RF afectados | Cambio asumido por el plan |
|---|---|---|
| Archivo por días completos | RF-04, RF-05, RF-19 | Archivar desde el día siguiente; desarchivar desde hoy; mismo día no genera archivo |
| Racha sobre días elegibles | RF-04, RF-15, RF-16, RF-19 | Los periodos archivados se eliminan de la secuencia; la racha se congela mientras está archivado |
| Estado pendiente | RF-18 | Hoy sin marcar y aún elegible no es “no completado” |
| Exportación completa | RF-23 | Incluir `createdAt`, periodos de archivo, revisión y sobre con versión |
| Validación de importación | RF-24 | Esquema, invariantes, límites de tamaño y rechazo de versiones desconocidas |
| Recuperación | RF-22 | Modo recuperación con exportar crudo, importar backup o reiniciar con confirmación |
| Multitarea | Nuevo RF | Conflicto por revisión, sin sobrescritura silenciosa |
| Reloj y multi-día | RF-13, RF-14 | Comportamiento al mover el reloj y al saltar varios días |
| Nombres | RF-01, RF-10 | Normalización NFC, espacios colapsados, 60 puntos de código, unicidad con archivados y contra sí mismo |
| Orden | RF-07 | Nuevos arriba; desarchivados al final; archivados por fecha de archivo |
| Accesibilidad | RF-26 | HTML semántico, AA, `aria-live` solo para avisos, foco en diálogos |
| Criterios de finalización | Todos | E2E de calendario, archivados, export y errores; interpretación por capas del test unitario |

## 9. Orden de implementación

| Hito | Contenido | RF | Salida |
|---|---|---|---|
| M0 | Tooling mínimo, shell, estilos base, arranque vacío | RF-25, RF-26 | `dev`, `build`, lint y formato funcionan |
| M1 | Fechas y rachas con unitarios | RF-13 a RF-19 | Dominio de fechas y rachas cubierto |
| M2 | Modelo, store y almacén con Storage falso | RF-20 a RF-22 | Estado persistente y recuperable en tests |
| M3 | Lista activa, marcar/desmarcar, medianoche, calendario | RF-08, RF-09, RF-11 a RF-18 | Flujo diario completo |
| M4 | Gestión de hábitos, archivados y orden | RF-01 a RF-07, RF-10 | Gestión completa |
| M5 | Exportación, importación y diálogos | RF-23, RF-24 | Backup round-trip |
| M6 | Fallos de almacenamiento, corrupción y multitarea | RF-21, RF-22, nuevo RF | Recuperación y conflicto cubiertos |
| M7 | Accesibilidad, responsive y E2E completo | RF-26 y todos | Suite completa y checklist |
| M8 | Endurecimiento, revisión de spec y DoD | Todos | Criterios de finalización en verde |

Cada hito termina con lint, formato y unitarios; los hitos con UI añaden E2E. No se avanza con tests en rojo.

## 10. Riesgos y mitigaciones

- **Spec aún en borrador:** no implementar hasta aprobar las enmiendas de la sección 8.
- **Semántica de archivo:** es la decisión con más impacto; si producto prefiere que archivar rompa la racha, cambia la política, no el modelo.
- **Multitarea:** añade complejidad y no está en la spec; si se difiere, debe quedar explícito en el fuera de alcance.
- **Regla de test unitario de la constitución:** se interpreta por capas; conviene aclararla o la constitución será incumplible.
- **Render completo:** puede perder foco; se mitiga con claves estables y E2E de teclado.
- **Reloj y DST:** se mitiga con fechas civiles y reloj inyectado; los E2E usan el reloj de Playwright.
- **Cuota de localStorage:** se mitiga con aviso, exportación y límites de importación.
- **Validación de importación:** es la superficie más amplia; se cubre con una matriz de casos inválidos.
- **Dependencias cerradas:** sin axe ni Testing Library; la accesibilidad requiere disciplina manual.
- **Alcance:** temas, notificaciones, PWA, hábitos semanales y sincronización quedan fuera; cualquier petición nueva pasa por spec.

## 11. Estado de implementación (2026-12-10)

- **Fases 1–8:** completas. Dominio puro, almacén, UI, backup, recuperación,
  accesibilidad y responsive implementados y verificados.
- **Fase 9:** T56–T65 y T67 completas. Los E2E cubren crear/renombrar/eliminar,
  marcado y persistencia, archivo y reordenado, calendario con los cuatro
  estados, medianoche y salto de tres días, exportación/importación, errores de
  almacenamiento y corrupción, conflicto entre pestañas, red bloqueada, flujo
  completo por teclado y 320 px.
- **T66 pendiente:** `vitest --coverage` requiere `@vitest/coverage-v8`, que no
  está entre las dependencias permitidas por la constitución, `AGENTS.md` y
  `tests/spec/tooling.test.mjs`. Decisión del usuario: no añadir el paquete y
  dejar la cobertura automática pendiente.
- **Verificación actual:** 220 tests unitarios y 27 E2E en Chromium, además de
  lint, formato y build en verde.
- **Accesibilidad:** checklist manual en
  `specs/habits-streaks/accessibility-checklist.md`, con contraste AA medido y
  pruebas E2E de foco, teclado y responsive.
