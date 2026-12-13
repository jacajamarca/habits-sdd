import { test } from 'vitest';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');

const REQUIRED_SCRIPTS = {
  dev: 'vite',
  build: 'vite build',
  preview: 'vite preview',
  test: 'vitest run',
  'test:e2e': 'playwright test',
  lint: 'eslint .',
  format: 'prettier --write .',
  'format:check': 'prettier --check .',
};

test('package.json existe, es privado y usa ESM', () => {
  assert.ok(existsSync(new URL('package.json', root)), 'Falta package.json');
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, 'module');
});

test('package.json declara todos los scripts de T03', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.scripts, 'Falta la sección scripts');
  for (const [name, command] of Object.entries(REQUIRED_SCRIPTS)) {
    assert.equal(pkg.scripts[name], command, `Script "${name}" incorrecto o ausente`);
  }
});

test('solo declara las dependencias de desarrollo permitidas', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies, undefined, 'No debe haber dependencias de producción');
  assert.deepEqual(Object.keys(pkg.devDependencies ?? {}).sort(), [
    '@playwright/test',
    'eslint',
    'prettier',
    'vite',
    'vitest',
  ]);
});

test('.gitignore excluye artefactos de build, tests y dependencias', () => {
  assert.ok(existsSync(new URL('.gitignore', root)), 'Falta .gitignore');
  const lines = new Set(
    read('.gitignore')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  );
  for (const entry of [
    'node_modules/',
    'dist/',
    'coverage/',
    'test-results/',
    'playwright-report/',
  ]) {
    assert.ok(lines.has(entry), `Falta "${entry}" en .gitignore`);
  }
});
