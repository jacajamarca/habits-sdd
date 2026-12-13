import { test } from 'vitest';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');

test('ESLint usa flat config con ESM y reglas básicas', () => {
  assert.ok(existsSync(new URL('eslint.config.js', root)), 'Falta eslint.config.js');
  const config = read('eslint.config.js');
  assert.match(config, /sourceType:\s*'module'/);
  assert.match(config, /no-undef/);
  assert.match(config, /ignores/);
});

test('Prettier tiene configuración e ignora artefactos y documentos protegidos', () => {
  assert.ok(existsSync(new URL('.prettierrc.json', root)), 'Falta .prettierrc.json');
  const prettierConfig = JSON.parse(read('.prettierrc.json'));
  assert.equal(prettierConfig.singleQuote, true);
  assert.equal(prettierConfig.trailingComma, 'all');

  assert.ok(existsSync(new URL('.prettierignore', root)), 'Falta .prettierignore');
  const ignored = read('.prettierignore');
  for (const entry of [
    'node_modules/',
    'dist/',
    'coverage/',
    'pnpm-lock.yaml',
    'docs/',
    'specs/',
    'AGENTS.md',
  ]) {
    assert.ok(ignored.includes(entry), `Falta "${entry}" en .prettierignore`);
  }
});

test('Vitest usa entorno Node e incluye tests unitarios y de spec', () => {
  assert.ok(existsSync(new URL('vitest.config.js', root)), 'Falta vitest.config.js');
  const config = read('vitest.config.js');
  assert.match(config, /environment:\s*'node'/);
  assert.match(config, /tests\/unit/);
  assert.match(config, /tests\/spec/);
});
