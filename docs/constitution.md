# Constitución

1. **Stack acotado.** HTML5 + CSS + JavaScript ES2022 (ESM), sin frameworks ni backend; solo Vite, Vitest, Playwright, ESLint y Prettier como dependencias de desarrollo.
2. **Datos locales, sin red.** El estado persiste en `localStorage` (`habits-sdd:v1`) y el código no hace `fetch` ni carga CDN; verificable por grep y por E2E sin peticiones externas.
3. **Rachas puras.** El cálculo vive en un módulo sin DOM ni almacenamiento, y cada caso límite de la spec tiene su test unitario.
4. **Calidad verificable.** Ninguna tarea se cierra con lint, formato o tests en rojo (`pnpm lint && pnpm format:check && pnpm test`); toda funcionalidad de UI añade un E2E Playwright.
5. **Accesibilidad y semántica.** HTML5 semántico, `label` en cada control, foco visible y contraste AA; verificable con checklist y test de navegación por teclado.
6. **Límites explícitos.** Sin login, multiusuario, servicios externos ni analytics; la spec activa manda y no se alteran `docs/constitution.md` ni specs aprobadas sin acordarlo.
