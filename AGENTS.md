# AGENTS.md

## Proyecto

Aplicación web personal (single-user, sin login) para registrar hábitos diarios y calcular rachas de días consecutivos. Es una SPA estática en HTML5, CSS y JavaScript moderno (ESM), sin framework: el estado se persiste en `localStorage` y Vite se usa únicamente como servidor de desarrollo. La lógica de rachas vive en un módulo puro y testeable, separada del DOM y del almacenamiento.

## Comandos

- Ejecutar: `pnpm install` (primera vez) y `pnpm dev` → http://localhost:5173
- Build: `pnpm build` y `pnpm preview` (producción)
- Tests: `pnpm test` (unitarios, Vitest) · `pnpm test:e2e` (Playwright)
- Cobertura: pendiente (T66). `vitest --coverage` requiere `@vitest/coverage-v8`, que no está entre las dependencias de desarrollo permitidas.
- Lint/formato: `pnpm lint` · `pnpm format` (escribe) · `pnpm format:check`

## Estilo y convenciones

- JavaScript ES2022 con módulos ESM; sin TypeScript ni frameworks. Node 20+ y pnpm 9+.
- Nombres: `camelCase` para variables y funciones, `SCREAMING_SNAKE_CASE` para constantes, `kebab-case` para archivos (`streak-calculator.js`), `PascalCase` solo para clases (evitarlas).
- CSS: clases en `kebab-case` con BEM ligero (`habit-card__title--done`), variables de tema en `:root`, enfoque mobile-first.
- HTML semántico y accesible: `label` asociado a cada control, foco visible, `aria-*` cuando aporte y contraste suficiente.
- Código (identificadores y comentarios) en inglés; UI, mensajes al usuario y documentación en español.
- Fechas almacenadas como `YYYY-MM-DD` en hora local (sin UTC); el cálculo no debe depender del orden del navegador ni del locale.
- Tests unitarios en `tests/unit/*.test.js`; E2E en `tests/e2e/*.spec.js`.

## Reglas

- Lee `docs/constitution.md` y la spec activa (`specs/<feature>/spec.md`) antes de tocar código.
- Racha diaria estricta: la racha actual es la secuencia de días consecutivos marcados que termina hoy o ayer; un día pasado sin marcar la reinicia a 0. Los casos límite se definen en la spec, no aquí.
- No tocar `docs/constitution.md`, specs aprobadas ni el formato de datos guardados sin migración previa.
- No añadir frameworks, librerías de UI, CDN, backend, base de datos, login ni analytics. Solo se permiten las dependencias de desarrollo acordadas: Vite, Vitest, Playwright, ESLint y Prettier.
- No hacer commits ni cambiar la configuración de tooling sin petición explícita.
- Si un comportamiento no está en la spec, pregunta antes de inventarlo.

## Al terminar cualquier tarea

- Verificación obligatoria: `pnpm lint && pnpm format:check && pnpm test`. Si el cambio afecta a la UI o al cálculo de rachas, añade `pnpm test:e2e`.
- Una tarea no está terminada con tests en rojo, errores de lint o formato sin aplicar.
- Actualiza la spec o su checklist si el comportamiento cambió.
