# Hábitos y rachas

Aplicación web personal para registrar hábitos diarios y calcular rachas de días consecutivos. Es de un solo usuario, sin login ni backend: todo el estado se guarda en el `localStorage` del navegador.

## Características

- Crear, renombrar, archivar, desarchivar, reordenar y eliminar hábitos.
- Marcar y desmarcar el día actual, sin duplicados.
- Racha actual, mejor racha y total de días completados.
- Calendario de los últimos 30 días con estados completado, no completado, pendiente y fuera de seguimiento.
- Exportación e importación de backups JSON con validación completa.
- Recuperación ante datos corruptos, conflictos entre pestañas y fallos de almacenamiento.
- Navegación por teclado, etiquetas accesibles y diseño responsive.
- Sin peticiones de red, analytics ni servicios externos.

## Stack

- HTML5, CSS y JavaScript ES2022 con módulos ESM, sin frameworks.
- [Vite](https://vite.dev/) para desarrollo y build.
- [Vitest](https://vitest.dev/) para tests unitarios.
- [Playwright](https://playwright.dev/) para tests end-to-end.
- ESLint y Prettier para lint y formato.
- Persistencia local en `localStorage`, clave `habits-sdd:v1`.

## Requisitos

- Node.js 20 o superior.
- pnpm 9 o superior.

## Puesta en marcha

```bash
pnpm install
pnpm dev
```

Abre <http://localhost:5173>.

> Los datos se guardan por origen. Usa siempre la misma URL y el mismo navegador o perfil. Por ejemplo, `http://localhost:5173` y `http://127.0.0.1:5173` son orígenes distintos y no comparten datos.

## Scripts

| Comando             | Descripción                                       |
| ------------------- | ------------------------------------------------- |
| `pnpm dev`          | Servidor de desarrollo en `http://localhost:5173` |
| `pnpm build`        | Genera la build de producción en `dist/`          |
| `pnpm preview`      | Sirve la build de producción                      |
| `pnpm test`         | Ejecuta los tests unitarios                       |
| `pnpm test:e2e`     | Ejecuta los tests end-to-end con Playwright       |
| `pnpm lint`         | Analiza el código con ESLint                      |
| `pnpm format`       | Formatea los archivos con Prettier                |
| `pnpm format:check` | Comprueba el formato sin modificar archivos       |

## Estructura

```text
src/
  domain/     Lógica pura de fechas, rachas, hábitos y backups
  data/       Persistencia en localStorage y store de la aplicación
  ui/         Render, tarjetas, calendario y diálogos
  styles/     Tokens, layout y componentes CSS
tests/
  unit/       Tests unitarios con Vitest
  e2e/        Tests end-to-end con Playwright
  spec/       Comprobaciones de la spec y del tooling
specs/
  habits-streaks/  Spec, plan, tareas y checklist de accesibilidad
docs/
  constitution.md  Reglas del proyecto
```

## Documentación

- [Especificación funcional](specs/habits-streaks/spec.md)
- [Plan técnico](specs/habits-streaks/plan.md)
- [Tareas](specs/habits-streaks/tasks.md)
- [Checklist de accesibilidad](specs/habits-streaks/accessibility-checklist.md)
- [Constitución del proyecto](docs/constitution.md)

## Datos y privacidad

La aplicación no tiene backend, cuentas, login ni analytics. Los hábitos y el historial permanecen en el navegador del dispositivo. Usa la acción **Exportar** para crear un backup JSON y poder recuperar o trasladar los datos.

## Verificación

Antes de dar un cambio por terminado:

```bash
pnpm lint && pnpm format:check && pnpm test
```

Si el cambio afecta a la interfaz o al cálculo de rachas:

```bash
pnpm test:e2e
```
