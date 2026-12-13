# Spec: Registro de hábitos y rachas diarias

- **Estado:** Aprobada
- **Versión:** 1.1
- **Fecha:** 2026-12-03
- **Sustituye a:** v1.0 (borrador para aprobación)
- **Alcance de la revisión:** incorpora las 12 enmiendas de la sección 8 del plan: archivo por días completos, racha sobre días elegibles, estado pendiente, exportación completa, validación de importación, recuperación, multitarea, reloj y multi-día, nombres, orden, accesibilidad y criterios de finalización.

## Objetivo (por qué)

Permitir que una persona registre en segundos sus hábitos diarios y vea su progreso mediante rachas, sin cuentas ni fricción. La app debe funcionar con datos locales, ser comprensible en español y dar control total sobre la información mediante exportación e importación.

## Supuestos

- Un único usuario y un único navegador por instalación; no hay sincronización entre dispositivos.
- La fecha se determina con la hora local del dispositivo; no se corrige la manipulación del reloj del sistema, pero su efecto se define en esta spec.
- Las fechas se representan como cadenas civiles `YYYY-MM-DD` en hora local, sin horas ni zonas horarias.
- El historial se conserva mientras no se elimine el hábito o se borren los datos del navegador.

## Requisitos funcionales (EARS)

### Gestión de hábitos

- **RF-01 (Ubicuo).** El sistema deberá permitir crear un hábito con un nombre de 1 a 60 puntos de código Unicode, normalizado en NFC, recortado y con espacios internos colapsados, único sin distinguir mayúsculas entre todos los hábitos, incluidos los archivados.
- **RF-02 (Evento).** Cuando el usuario renombre un hábito, el sistema deberá aplicar las mismas reglas de nombre y conservar su historial. La unicidad se comprueba contra los demás hábitos, no contra el propio, por lo que renombrar solo cambiando mayúsculas o espacios es válido.
- **RF-03 (Evento).** Cuando el usuario archive un hábito, el sistema deberá ocultarlo de la lista activa y conservar su historial y métricas. El archivo es efectivo desde el día siguiente a la acción, según las reglas de archivo.
- **RF-04 (Estado).** Mientras un hábito esté archivado, el sistema deberá impedir marcarlo y excluir los días archivados de la secuencia de días elegibles, de modo que ni sumen ni rompan la racha; sus métricas quedan congeladas en la fecha de corte.
- **RF-05 (Evento).** Cuando el usuario desarchive un hábito, el sistema deberá mostrarlo de nuevo entre los activos, al final de la lista, y reanudar el seguimiento desde la fecha actual. El desarchivo es efectivo el mismo día de la acción.
- **RF-06 (Evento).** Cuando el usuario solicite eliminar un hábito, el sistema deberá pedir confirmación explícita y, tras aceptarla, borrar el hábito y su historial de forma irreversible.
- **RF-07 (Evento).** Cuando el usuario reordene los hábitos activos, el sistema deberá conservar ese orden entre sesiones. Los hábitos nuevos entran arriba, los desarchivados se colocan al final de los activos y los archivados se listan por fecha de archivo más reciente.
- **RF-08 (Ubicuo).** El sistema deberá mostrar cada hábito activo con su estado de hoy, racha actual, mejor racha y total de días completados, y mantener los archivados en una vista separada con sus métricas congeladas.
- **RF-09 (Ubicuo).** Cuando no existan hábitos activos, el sistema deberá mostrar un mensaje de estado vacío y una acción para crear el primero.
- **RF-10 (No deseado).** Si el nombre está vacío o contiene solo espacios, supera 60 puntos de código, contiene caracteres de control o duplica otro hábito (incluidos los archivados), el sistema deberá impedir la acción y mostrar un mensaje específico para cada caso.

### Marcado y rachas

- **RF-11 (Evento).** Cuando el usuario marque un hábito en la fecha actual, el sistema deberá registrarlo como completado una sola vez, sin duplicados.
- **RF-12 (Evento).** Cuando el usuario desmarque un hábito y la fecha siga siendo la actual, el sistema deberá eliminar el registro de hoy.
- **RF-13 (Ubicuo).** El sistema no deberá permitir marcar ni desmarcar fechas distintas de la fecha local actual. Si el reloj retrocede, las marcas con fecha posterior a la nueva fecha de hoy no se eliminan, dejan de ser editables y no se contabilizan hasta que la fecha vuelva a alcanzarlas; nunca se aceptan marcas futuras.
- **RF-14 (Evento).** Cuando cambie la fecha local con la app abierta, incluido un salto de varios días, el sistema deberá actualizar la vista sin recargar, tratar el día o días anteriores como históricos, recalcular las rachas y revalidar las acciones disponibles.
- **RF-15 (Ubicuo).** El sistema deberá calcular la racha actual sobre la secuencia de días elegibles como la secuencia de días consecutivos completados que termina hoy o ayer; si ni hoy ni ayer están completos, la racha actual será 0, y cualquier día pasado sin completar dentro de la secuencia la reinicia. Si el hábito está archivado, la racha se calcula hasta el corte y queda congelada.
- **RF-16 (Ubicuo).** El sistema deberá calcular la mejor racha como la secuencia más larga de días consecutivos completados de toda la secuencia de días elegibles, incluida la racha actual.
- **RF-17 (Ubicuo).** El sistema deberá calcular el total de días completados como el número de días marcados desde la creación del hábito, sin contar duplicados.
- **RF-18 (Ubicuo).** El sistema deberá mostrar un calendario de los últimos 30 días civiles por hábito, incluido hoy, distinguiendo completado, no completado, pendiente y fuera de seguimiento. Un día es pendiente solo si es hoy, no está marcado y aún es elegible; el pendiente no cuenta como fallo.
- **RF-19 (Ubicuo).** El sistema deberá considerar fuera de seguimiento los días anteriores a la creación del hábito y los días incluidos en periodos de archivo, sin contarlos como fallo. Los días archivados tampoco interrumpen la consecución de la racha.

### Datos y errores

- **RF-20 (Ubicuo).** El sistema deberá guardar automáticamente cada cambio y conservarlo tras recargar o cerrar el navegador en el mismo dispositivo. Cada escritura comprobará la revisión leída; si otra pestaña escribió, se abortará la escritura, se avisará del conflicto y se ofrecerá recargar o exportar. No hay sobrescritura silenciosa; el evento `storage` actualiza la vista si no hay cambios locales y, si los hay, muestra conflicto.
- **RF-21 (No deseado).** Si el almacenamiento local no está disponible o falla una escritura, el sistema deberá mostrar un aviso persistente, seguir operando en memoria durante la sesión, no eliminar los datos existentes, reintentar en la siguiente acción o al recuperar visibilidad y avisar al cerrar si hay cambios sin guardar.
- **RF-22 (No deseado).** Si los datos guardados no se pueden leer o no son válidos, el sistema deberá avisar, iniciar con una lista vacía y no guardar cambios hasta que el usuario confirme reiniciar los datos. Mientras tanto se activa el modo de recuperación, que permite exportar el contenido crudo, importar un backup válido o reiniciar con confirmación, sin sobrescribir nunca los datos ilegibles de forma automática.
- **RF-23 (Evento).** Cuando el usuario exporte, el sistema deberá generar un archivo JSON con hábitos, historial, orden, estado de archivo, `createdAt`, periodos de archivo, revisión, `updatedAt`, versión del formato y un sobre con identificador de app y fecha de exportación.
- **RF-24 (Evento).** Cuando el usuario importe un archivo, el sistema deberá validar el sobre, la app, la versión, el esquema y todas las invariantes; mostrar un resumen y, solo si es válido y el usuario confirma, sustituir todos los datos actuales. Si no es válido, no deberá modificar nada y mostrará el motivo. Se rechazan las versiones desconocidas y se aplican límites de 5 MB de archivo, 1.000 hábitos y 100.000 marcas.
- **RF-25 (Ubicuo).** El sistema no deberá realizar peticiones de red ni cargar recursos externos.
- **RF-26 (Ubicuo).** El sistema deberá permitir todas las acciones con teclado, asociar una etiqueta a cada control y no depender únicamente del color para comunicar el estado. Usará HTML semántico, contraste AA, foco visible, `aria-live` solo para avisos y diálogos con foco atrapado, cierre con Escape y retorno del foco al control que los abrió.

## Reglas de archivo y días elegibles

- **Día elegible:** fecha comprendida entre `createdAt` y el corte que no pertenece a ningún periodo de archivo.
- **Corte:** hoy si el hábito está activo; el día anterior al inicio del periodo abierto si está archivado.
- **Archivar en A:** el periodo de archivo empieza en A+1; el día de la acción sigue siendo elegible.
- **Desarchivar en U:** el periodo de archivo termina en U-1; el día de la acción vuelve a ser elegible.
- **Mismo día o al día siguiente:** archivar y desarchivar el mismo día o al día siguiente no genera días archivados.
- **Periodo mínimo real:** un día completo, es decir, archivar en A y desarchivar en A+2.
- **Hábito archivado:** no admite marcas; sus métricas se calculan hasta el corte y se muestran congeladas.
- **Calendario:** 30 fechas civiles que incluyen hoy. Estados: completado, no completado, pendiente (solo hoy sin marcar y aún elegible) y fuera de seguimiento (antes de la creación o dentro de un periodo de archivo).
- **Orden:** el orden de visualización de los activos es el orden del array de hábitos; los nuevos entran arriba, los desarchivados al final y los archivados se ordenan por fecha de archivo más reciente.

## Reloj y cambio de fecha

- El dominio recibe la fecha actual como dependencia inyectable; no usa la hora del sistema directamente.
- La app comprueba el cambio de fecha al pasar la medianoche y al recuperar visibilidad o foco.
- Un salto de varios días se trata como un cambio de fecha normal: los días intermedios quedan históricos, las rachas se recalculan y no se rellenan marcas automáticamente.
- Si el reloj retrocede, no se borran marcas ni se editan fechas pasadas; las marcas posteriores a la nueva fecha de hoy quedan fuera de edición y de contabilidad hasta que la fecha las alcance.

## Invariantes de los datos

1. Nombres de 1 a 60 puntos de código, normalizados en NFC, recortados, con espacios internos colapsados y únicos sin distinguir mayúsculas entre todos los hábitos, incluidos los archivados.
2. Identificadores únicos y no vacíos.
3. Fechas civiles reales en formato `YYYY-MM-DD`, sin horas ni zonas.
4. Sin marcas duplicadas, futuras, anteriores a la creación o dentro de un periodo de archivo.
5. Periodos de archivo ordenados, inclusivos, no solapados y con un máximo de uno abierto.
6. Toda marca pertenece a un hábito existente y toda clave de `completions` corresponde a un hábito existente.
7. `revision` aumenta en cada escritura confirmada.

## Matriz de verificación

| RF | Criterio de verificación | Nivel |
|---|---|---|
| RF-01 | Crear con nombre válido; rechazar vacío, solo espacios, 60/61 puntos, control y duplicado exacto o por mayúsculas, incluido archivado. | Unitario + E2E |
| RF-02 | Renombrar conserva historial; aplicar reglas de nombre y permitir cambio solo de mayúsculas. | Unitario + E2E |
| RF-03 | Archivar oculta de activos, conserva historial y métricas y abre periodo desde A+1. | Unitario + E2E |
| RF-04 | Hábito archivado no se puede marcar y sus días ni suman ni rompen la racha. | Unitario + E2E |
| RF-05 | Desarchivar devuelve al final de activos y reanuda desde la fecha actual cerrando en U-1. | Unitario + E2E |
| RF-06 | Eliminar pide confirmación, borra hábito e historial y no afecta a otros. | Unitario + E2E |
| RF-07 | Reordenar persiste; nuevos arriba, desarchivados al final y archivados por archivo más reciente. | Unitario + E2E |
| RF-08 | Tarjeta muestra hoy, racha actual, mejor racha y total; archivados en vista separada con métricas congeladas. | Unitario + E2E |
| RF-09 | Sin hábitos activos se muestra estado vacío con acción para crear el primero. | E2E |
| RF-10 | Cada nombre inválido muestra su mensaje específico y no crea ni renombra. | Unitario + E2E |
| RF-11 | Marcar hoy registra una sola vez y no duplica. | Unitario + E2E |
| RF-12 | Desmarcar hoy elimina la marca. | Unitario + E2E |
| RF-13 | No se pueden marcar ni desmarcar otras fechas; el retroceso de reloj no borra ni permite editar futuro. | Unitario + E2E |
| RF-14 | Cambio de día y salto de varios días actualizan la vista sin recargar y recalculan rachas. | Unitario + E2E |
| RF-15 | Racha actual cubre hoy marcado, hoy sin marcar con ayer marcado, dos días sin marcar, hueco, creación hoy y archivado congelado. | Unitario |
| RF-16 | Mejor racha cubre vacía, única, larga, empate y archivo que une rachas. | Unitario |
| RF-17 | Total cuenta marcas sin duplicados. | Unitario |
| RF-18 | Calendario de 30 días incluye hoy y distingue completado, no completado, pendiente y fuera de seguimiento. | Unitario + E2E |
| RF-19 | Fuera de seguimiento por creación y por archivo no cuenta como fallo ni rompe la racha. | Unitario + E2E |
| RF-20 | Persistencia tras recargar; conflicto por revisión detectado sin sobrescritura silenciosa. | Unitario + E2E |
| RF-21 | Fallo de escritura mantiene estado en memoria, aviso persistente, reintento y aviso al cerrar. | Unitario + E2E |
| RF-22 | Datos corruptos activan recuperación con exportar crudo, importar backup o reiniciar con confirmación. | Unitario + E2E |
| RF-23 | Exportar genera JSON con hábitos, historial, orden, archivos, `createdAt`, revisión y sobre versionado. | Unitario + E2E |
| RF-24 | Importar válido sustituye tras confirmar; inválido, versión desconocida o fuera de límites no modifica nada y explica el motivo. | Unitario + E2E |
| RF-25 | Los E2E bloquean orígenes externos y verifican que solo se sirve el origen local. | E2E |
| RF-26 | Navegación completa por teclado, etiquetas, foco visible, contraste AA, `aria-live` en avisos y estado no solo por color. | E2E + manual |

## Fuera de alcance

- Cuentas, login, multiusuario y sincronización en la nube.
- Backend, base de datos remota y cualquier servicio externo.
- Notificaciones, recordatorios y correos.
- PWA instalable, funcionamiento offline garantizado y app móvil nativa.
- Temas o personalización visual, multiidioma y formato de fecha configurable.
- Analytics, telemetría y publicidad.
- Hábitos con frecuencia semanal, objetivos numéricos, cantidades parciales o categorías.
- Marcar días pasados o futuros y editar el historial fuera de la fecha actual.
- Rachas compartidas, social, exportación a otros formatos y prevención de manipulación del reloj.

## Criterios de finalización

- [ ] Todos los RF están implementados y contrastados con la matriz de verificación.
- [ ] Tests unitarios cubren fechas, rachas, nombres, archivo, backup y almacén: hoy marcado, hoy sin marcar con ayer marcado, dos días sin marcar, racha de un día, racha larga, hueco intermedio, creación hoy, cambio de mes, año bisiesto, cambio de horario, archivo abierto/cerrado y archivo que une rachas.
- [ ] Tests E2E cubren: crear, renombrar, archivar, desarchivar, reordenar y eliminar con confirmación; marcar y desmarcar hoy; persistencia tras recargar; cambio de fecha y salto de varios días con la app abierta; calendario con los cuatro estados; vista de archivados con métricas congeladas; exportar e importar válido e inválido; versión desconocida y límites; almacenamiento bloqueado o corrupto; conflicto entre pestañas; estado vacío; navegación por teclado.
- [ ] `pnpm lint && pnpm format:check && pnpm test && pnpm test:e2e` termina en verde.
- [ ] La app no emite peticiones de red durante los flujos cubiertos por los E2E.
- [ ] La UI está en español, el código y los identificadores en inglés, y las fechas se almacenan como `YYYY-MM-DD` en hora local.
- [ ] Revisión manual de accesibilidad: etiquetas, foco visible, contraste AA y estado no comunicado solo por color.
- [ ] `docs/constitution.md` permanece sin cambios.
