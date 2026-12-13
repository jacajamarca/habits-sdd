import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createBackupEnvelope, serializeBackup } from '../../src/domain/backup.js';

const STORAGE_KEY = 'habits-sdd:v1';
const FIXED_NOW = new Date('2026-12-09T12:00:00');

const createHabit = async (page, name) => {
  await page.getByRole('button', { name: 'Nuevo hábito' }).click();
  const dialog = page.locator('dialog[open]');
  await dialog.getByLabel('Nombre del hábito').fill(name);
  await dialog.getByRole('button', { name: 'Crear hábito' }).click();
  await expect(dialog).toBeHidden();
};

const activeTitles = (page) =>
  page.locator('.habit-list').first().locator('.habit-card__title').allTextContents();

const makeBackup = () => {
  const state = {
    schemaVersion: 1,
    revision: 5,
    updatedAt: '2026-12-09T10:00:00.000Z',
    habits: [
      {
        id: 'habit-leer',
        name: 'Leer',
        createdAt: '2026-11-01',
        archivePeriods: [],
      },
      {
        id: 'habit-correr',
        name: 'Correr',
        createdAt: '2026-11-01',
        archivePeriods: [],
      },
    ],
    completions: {
      'habit-leer': ['2026-12-01', '2026-12-02'],
      'habit-correr': ['2026-12-02'],
    },
  };

  return serializeBackup(createBackupEnvelope(state, { exportedAt: '2026-12-09T10:00:00.000Z' }));
};

test('exporta un JSON válido con nombre fechado', async ({ page }) => {
  await page.clock.install({ time: FIXED_NOW });
  await page.goto('/');
  await createHabit(page, 'Leer');
  await page.getByRole('button', { name: 'Marcar hoy: Leer' }).click();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('habitos-2026-12-09.json');

  const filePath = await download.path();
  if (filePath === null) throw new Error('La descarga no generó un archivo');
  const envelope = JSON.parse(await readFile(filePath, 'utf8'));

  expect(envelope.app).toBe('habits-sdd');
  expect(envelope.version).toBe(1);
  expect(envelope.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  expect(envelope.state.habits).toHaveLength(1);
  expect(envelope.state.habits[0].name).toBe('Leer');
  expect(envelope.state.completions[envelope.state.habits[0].id]).toEqual(['2026-12-09']);
});

test('importa un backup válido solo tras confirmar el resumen', async ({ page }) => {
  await page.clock.install({ time: FIXED_NOW });
  await page.goto('/');
  await createHabit(page, 'Actual');

  const text = makeBackup();

  await page.setInputFiles('#import-file', {
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });

  let dialog = page.locator('dialog[open]');
  await expect(dialog.getByText('Hábitos: 2 hábitos')).toBeVisible();
  await expect(dialog.getByText('Marcas: 3 marcas')).toBeVisible();
  await expect(dialog.getByText('Se sustituirá 1 hábito actual.')).toBeVisible();

  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  expect(await activeTitles(page)).toEqual(['Actual']);

  await page.setInputFiles('#import-file', {
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  dialog = page.locator('dialog[open]');
  await dialog.getByRole('button', { name: 'Sustituir datos' }).click();
  await expect(dialog).toBeHidden();

  await expect(page.locator('.habit-list').first().locator('.habit-card__title')).toHaveText([
    'Leer',
    'Correr',
  ]);
  await expect(page.locator('#feedback')).toHaveText('Backup importado.');

  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(stored.habits.map((habit) => habit.name)).toEqual(['Leer', 'Correr']);
  expect(stored.completions['habit-leer']).toEqual(['2026-12-01', '2026-12-02']);
});

test('rechaza JSON inválido y archivos demasiado grandes sin cambiar los datos', async ({
  page,
}) => {
  await page.goto('/');
  await createHabit(page, 'Actual');

  await page.setInputFiles('#import-file', {
    name: 'invalido.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });

  await expect(page.locator('#feedback')).toHaveText('El archivo no contiene JSON válido.');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await activeTitles(page)).toEqual(['Actual']);

  await page.setInputFiles('#import-file', {
    name: 'grande.json',
    mimeType: 'application/json',
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 'a'),
  });

  await expect(page.locator('#feedback')).toHaveText('El archivo supera el máximo de 5 MB.');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await activeTitles(page)).toEqual(['Actual']);

  const unknownVersion = JSON.parse(makeBackup());
  unknownVersion.version = 99;
  await page.setInputFiles('#import-file', {
    name: 'version.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(unknownVersion)),
  });

  await expect(page.locator('#feedback')).toHaveText('La versión de backup 99 no es compatible.');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await activeTitles(page)).toEqual(['Actual']);
});

test('recupera datos corruptos exportando el crudo, importando o reiniciando', async ({ page }) => {
  await page.clock.install({ time: FIXED_NOW });
  await page.goto('/');
  await page.evaluate((key) => localStorage.setItem(key, '{'), STORAGE_KEY);
  await page.reload();

  await expect(page.getByRole('heading', { name: 'No se pudieron leer los datos' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nuevo hábito' })).toHaveCount(0);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar datos crudos' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('habitos-datos-crudos-2026-12-09.txt');
  const rawPath = await download.path();
  if (rawPath === null) throw new Error('La exportación cruda no generó un archivo');
  expect(await readFile(rawPath, 'utf8')).toBe('{');

  await page.getByRole('button', { name: 'Reiniciar datos' }).click();
  let dialog = page.locator('dialog[open]');
  await expect(dialog.getByRole('heading', { name: 'Reiniciar datos' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'No se pudieron leer los datos' })).toBeVisible();

  await page.getByRole('button', { name: 'Reiniciar datos' }).click();
  dialog = page.locator('dialog[open]');
  await dialog.getByRole('button', { name: 'Reiniciar datos' }).click();
  await expect(page.getByText('Aún no hay hábitos activos')).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();

  await page.evaluate((key) => localStorage.setItem(key, '{'), STORAGE_KEY);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'No se pudieron leer los datos' })).toBeVisible();

  await page.setInputFiles('#import-file', {
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(makeBackup()),
  });
  dialog = page.locator('dialog[open]');
  await dialog.getByRole('button', { name: 'Sustituir datos' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.habit-list').first().locator('.habit-card__title')).toHaveText([
    'Leer',
    'Correr',
  ]);
});

test('avisa de fallo de almacenamiento, permite reintentar y guarda al recuperarse', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function blockedSetItem() {
      throw new window.DOMException('quota', 'QuotaExceededError');
    };
  });

  await page.goto('/');
  await createHabit(page, 'Leer');

  const notice = page.locator('.status-notice');
  await expect(notice).toBeVisible();
  await expect(notice.locator('.status-notice__message')).toContainText(
    'almacenamiento está lleno',
  );
  await expect(page.getByRole('button', { name: 'Reintentar guardado' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exportar mis cambios' })).toBeVisible();
  await expect(page.locator('#feedback')).toContainText('No se pudo guardar el cambio');

  await page.getByRole('button', { name: 'Reintentar guardado' }).click();
  await expect(notice).toBeVisible();
  await expect(page.locator('#feedback')).toContainText('almacenamiento está lleno');

  await page.evaluate(() => {
    Storage.prototype.setItem = window.__originalSetItem;
  });
  await page.getByRole('button', { name: 'Reintentar guardado' }).click();

  await expect(notice).toBeHidden();
  await expect(page.locator('#feedback')).toHaveText('Cambios guardados.');
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
  expect(stored.habits[0].name).toBe('Leer');
});

test('detecta un conflicto entre pestañas y permite recargar la versión reciente', async ({
  context,
  page: pageA,
}) => {
  await pageA.goto('/');
  await createHabit(pageA, 'Leer');

  const pageB = await context.newPage();
  await pageB.goto('/');
  await expect(pageB.getByRole('heading', { name: 'Leer', exact: true })).toBeVisible();

  await pageB.evaluate(() => {
    window.__originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function blockedSetItem() {
      throw new window.DOMException('quota', 'QuotaExceededError');
    };
  });
  await pageB.getByRole('button', { name: 'Marcar hoy: Leer' }).click();
  await expect(pageB.locator('.status-notice')).toBeVisible();

  await pageA.getByRole('button', { name: 'Renombrar Leer' }).click();
  const renameDialog = pageA.locator('dialog[open]');
  await renameDialog.getByLabel('Nombre del hábito').fill('Leer A');
  await renameDialog.getByRole('button', { name: 'Guardar nombre' }).click();
  await expect(renameDialog).toBeHidden();

  const conflictNotice = pageB.locator('.status-notice');
  await expect(conflictNotice.locator('.status-notice__message')).toContainText(
    'Otra pestaña ha cambiado los datos',
  );
  await expect(pageB.getByRole('button', { name: 'Marcar hoy: Leer' })).toBeDisabled();
  await expect(pageB.getByRole('button', { name: 'Nuevo hábito' })).toBeDisabled();

  await pageB.getByRole('button', { name: 'Recargar datos' }).click();
  const reloadDialog = pageB.locator('dialog[open]');
  await expect(reloadDialog).toBeVisible();
  await reloadDialog.getByRole('button', { name: 'Recargar datos' }).click();

  await expect(pageB.getByRole('heading', { name: 'Leer A', exact: true })).toBeVisible();
  await expect(conflictNotice).toBeHidden();
  await expect(pageB.getByRole('button', { name: 'Nuevo hábito' })).toBeEnabled();
});
