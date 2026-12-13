import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const specUrl = new URL('../../specs/habits-streaks/spec.md', import.meta.url);
const spec = readFileSync(specUrl, 'utf8');

const allRequirementIds = () =>
  [...spec.matchAll(/\*\*RF-(\d{2})\b/g)].map((match) => `RF-${match[1]}`);

const verificationSection = () => {
  const start = spec.indexOf('## Matriz de verificación');
  assert.notEqual(start, -1, 'Falta la sección "Matriz de verificación"');
  const next = spec.indexOf('\n## ', start + 1);
  return next === -1 ? spec.slice(start) : spec.slice(start, next);
};

test('la spec está aprobada en la versión 1.1', () => {
  assert.match(spec, /\*\*Estado:\*\* Aprobada/);
  assert.match(spec, /\*\*Versión:\*\* 1\.1/);
});

test('conserva exactamente los 26 requisitos funcionales', () => {
  const ids = new Set(allRequirementIds());
  assert.equal(ids.size, 26, `Se esperaban 26 RF y hay ${ids.size}`);
  for (let index = 1; index <= 26; index += 1) {
    assert.ok(ids.has(`RF-${String(index).padStart(2, '0')}`), `Falta RF-${index}`);
  }
});

test('los 26 RF tienen criterio de verificación en la matriz', () => {
  const matrix = verificationSection();
  const ids = new Set([...matrix.matchAll(/RF-(\d{2})/g)].map((match) => `RF-${match[1]}`));
  assert.equal(ids.size, 26, `La matriz solo cubre ${ids.size} RF`);
  for (let index = 1; index <= 26; index += 1) {
    assert.ok(ids.has(`RF-${String(index).padStart(2, '0')}`), `Sin criterio para RF-${index}`);
  }
});

test('archivo por días completos desde el día siguiente', () => {
  assert.match(spec, /[Aa]rchivar en A[^\n]*A\+1/);
  assert.match(spec, /[Dd]esarchivar en U[^\n]*U-1/);
  assert.match(spec, /mismo día o al día siguiente[^\n]*no genera días archivados/i);
  assert.match(spec, /periodo mínimo real[^\n]*un día completo/i);
});

test('racha sobre días elegibles y congelada al archivar', () => {
  assert.match(spec, /secuencia de días elegibles/i);
  assert.match(spec, /días elegibles/i);
  assert.match(spec, /congelad/i);
  assert.doesNotMatch(spec, /archivar[^\n]*rompe la racha/i);
});

test('calendario distingue pendiente y fuera de seguimiento', () => {
  assert.match(spec, /[Pp]endiente/);
  assert.match(spec, /fuera de seguimiento/i);
  assert.match(spec, /hoy sin marcar[^\n]*elegible/i);
});

test('exportación e importación completas y validadas', () => {
  assert.match(spec, /createdAt/);
  assert.match(spec, /periodos de archivo/i);
  assert.match(spec, /revisión/i);
  assert.match(spec, /versión desconocida/i);
  assert.match(spec, /5 MB/);
  assert.match(spec, /1\.000 hábitos/);
  assert.match(spec, /100\.000 marcas/);
});

test('modo de recuperación y conflicto entre pestañas', () => {
  assert.match(spec, /modo de recuperación/i);
  assert.match(spec, /exportar[^\n]*crudo|crudo[^\n]*exportar/i);
  assert.match(spec, /conflicto/i);
  assert.match(spec, /no[^\n]*sobrescritura silenciosa/i);
});

test('nombres normalizados, únicos y orden definido', () => {
  assert.match(spec, /NFC/);
  assert.match(spec, /puntos de código/);
  assert.match(spec, /incluidos los archivados/i);
  assert.match(spec, /nuevos[^\n]*arriba/i);
  assert.match(spec, /desarchivad[^\n]*al final/i);
  assert.match(spec, /fecha de archivo más reciente/i);
});

test('reloj y accesibilidad con criterios explícitos', () => {
  assert.match(spec, /reloj/i);
  assert.match(spec, /salto de varios días/i);
  assert.match(spec, /aria-live/i);
  assert.match(spec, /foco/i);
  assert.match(spec, /AA/);
});
