import { expect, test } from '@playwright/test';

const createHabit = async (page, name) => {
  await page.getByRole('button', { name: 'Nuevo hábito' }).click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Nombre del hábito').fill(name);
  await dialog.getByRole('button', { name: 'Crear hábito' }).click();
  await expect(dialog).toBeHidden();
};

const cardFor = (page, name) =>
  page.locator('.habit-card').filter({
    has: page.getByRole('heading', { name, exact: true }),
  });

const activeTitles = (page) =>
  page.locator('.habit-list').first().locator('.habit-card__title').allTextContents();

test('crea un hábito, muestra métricas y calendario, y persiste al recargar', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Aún no hay hábitos activos')).toBeVisible();

  await createHabit(page, 'Leer');

  const card = cardFor(page, 'Leer');
  await expect(card).toBeVisible();
  await expect(card.getByText('Pendiente hoy')).toBeVisible();
  await expect(
    card.locator('.habit-card__metric').filter({ hasText: 'Racha actual' }).locator('dd'),
  ).toHaveText('0 días');
  await expect(
    card.locator('.habit-card__metric').filter({ hasText: 'Días completados' }).locator('dd'),
  ).toHaveText('0 días');
  await expect(card.locator('.calendar__day')).toHaveCount(30);
  await expect(card.locator('.calendar__day--pending')).toHaveCount(1);
  await expect(card.locator('.calendar__day--out-of-range')).toHaveCount(29);
  await expect(page.getByRole('button', { name: 'Marcar hoy: Leer' })).toBeFocused();

  await page.reload();
  await expect(cardFor(page, 'Leer')).toBeVisible();
});

test('marca y desmarca hoy, actualiza el calendario y persiste', async ({ page }) => {
  await page.goto('/');
  await createHabit(page, 'Leer');

  const toggle = page.getByRole('button', { name: 'Marcar hoy: Leer' });
  await toggle.click();

  const card = cardFor(page, 'Leer');
  await expect(card.getByText('Completado hoy')).toBeVisible();
  await expect(
    card.locator('.habit-card__metric').filter({ hasText: 'Racha actual' }).locator('dd'),
  ).toHaveText('1 día');
  await expect(card.locator('.calendar__day--completed')).toHaveCount(1);
  await expect(card.locator('.calendar__day--pending')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Desmarcar hoy: Leer' })).toBeFocused();

  await page.reload();
  await expect(cardFor(page, 'Leer').getByText('Completado hoy')).toBeVisible();
  await expect(
    cardFor(page, 'Leer')
      .locator('.habit-card__metric')
      .filter({ hasText: 'Racha actual' })
      .locator('dd'),
  ).toHaveText('1 día');

  await page.getByRole('button', { name: 'Desmarcar hoy: Leer' }).click();
  await expect(cardFor(page, 'Leer').getByText('Pendiente hoy')).toBeVisible();
  await expect(cardFor(page, 'Leer').locator('.calendar__day--completed')).toHaveCount(0);
});

test('valida el nombre dentro del diálogo y permite renombrar', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nuevo hábito' }).click();
  const dialog = page.locator('dialog[open]');

  await dialog.getByRole('button', { name: 'Crear hábito' }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('alert')).toHaveText('El nombre no puede estar vacío.');

  await dialog.getByLabel('Nombre del hábito').fill('Leer');
  await dialog.getByRole('button', { name: 'Crear hábito' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Renombrar Leer' }).click();
  const renameDialog = page.locator('dialog[open]');
  await expect(renameDialog.getByLabel('Nombre del hábito')).toHaveValue('Leer');
  await renameDialog.getByLabel('Nombre del hábito').fill('LEER');
  await renameDialog.getByRole('button', { name: 'Guardar nombre' }).click();
  await expect(renameDialog).toBeHidden();
  await expect(cardFor(page, 'LEER')).toBeVisible();

  await page.getByRole('button', { name: 'Nuevo hábito' }).click();
  const duplicate = page.locator('dialog[open]');
  await duplicate.getByLabel('Nombre del hábito').fill('leer');
  await duplicate.getByRole('button', { name: 'Crear hábito' }).click();
  await expect(duplicate).toBeVisible();
  await expect(duplicate.getByRole('alert')).toHaveText('Ya existe un hábito con ese nombre.');
  await duplicate.getByRole('button', { name: 'Cancelar' }).click();
  await expect(duplicate).toBeHidden();
});

test('archiva, muestra la vista separada y desarchiva al final', async ({ page }) => {
  await page.goto('/');
  await createHabit(page, 'Leer');
  await createHabit(page, 'Correr');

  expect(await activeTitles(page)).toEqual(['Correr', 'Leer']);

  await page.getByRole('button', { name: 'Archivar Correr' }).click();

  const archivedToggle = page.getByRole('button', { name: 'Ver archivados (1)' });
  await expect(archivedToggle).toBeVisible();
  await expect(archivedToggle).toBeFocused();
  await expect(page.locator('#archived-section')).toBeHidden();
  expect(await activeTitles(page)).toEqual(['Leer']);

  await archivedToggle.click();
  await expect(page.locator('#archived-section')).toBeVisible();
  await expect(cardFor(page, 'Correr')).toBeVisible();
  await expect(cardFor(page, 'Correr').getByText(/Archivado desde/)).toBeVisible();
  await expect(cardFor(page, 'Correr').getByText(/Métricas congeladas/)).toBeVisible();

  await page.getByRole('button', { name: 'Desarchivar Correr' }).click();

  expect(await activeTitles(page)).toEqual(['Leer', 'Correr']);
  await expect(page.getByRole('button', { name: 'Marcar hoy: Correr' })).toBeFocused();
});

test('reordena con botones y conserva el orden al recargar', async ({ page }) => {
  await page.goto('/');
  await createHabit(page, 'Uno');
  await createHabit(page, 'Dos');
  await createHabit(page, 'Tres');

  expect(await activeTitles(page)).toEqual(['Tres', 'Dos', 'Uno']);
  await expect(page.getByRole('button', { name: 'Subir Tres' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Bajar Uno' })).toBeDisabled();

  await page.getByRole('button', { name: 'Subir Uno' }).click();
  expect(await activeTitles(page)).toEqual(['Tres', 'Uno', 'Dos']);

  await page.getByRole('button', { name: 'Bajar Tres' }).click();
  expect(await activeTitles(page)).toEqual(['Uno', 'Tres', 'Dos']);

  await page.reload();
  expect(await activeTitles(page)).toEqual(['Uno', 'Tres', 'Dos']);
});

test('elimina con confirmación y no borra al cancelar', async ({ page }) => {
  await page.goto('/');
  await createHabit(page, 'Leer');

  await page.getByRole('button', { name: 'Eliminar Leer' }).click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog.getByText(/¿Seguro que quieres eliminar «Leer»\?/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(cardFor(page, 'Leer')).toBeVisible();

  await page.getByRole('button', { name: 'Eliminar Leer' }).click();
  await page.locator('dialog[open]').getByRole('button', { name: 'Eliminar hábito' }).click();
  await expect(cardFor(page, 'Leer')).toHaveCount(0);
  await expect(page.getByText('Aún no hay hábitos activos')).toBeVisible();
});

test('la medianoche actualiza la vista sin recargar', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-09T23:59:50') });
  await page.goto('/');
  await createHabit(page, 'Leer');
  await page.getByRole('button', { name: 'Marcar hoy: Leer' }).click();

  const card = cardFor(page, 'Leer');
  await expect(card.getByText('Completado hoy')).toBeVisible();

  await page.clock.fastForward(15_000);

  await expect(card.getByText('Pendiente hoy')).toBeVisible();
  await expect(
    card.locator('.habit-card__metric').filter({ hasText: 'Racha actual' }).locator('dd'),
  ).toHaveText('1 día');
  await expect(card.locator('.calendar__day--pending')).toHaveCount(1);
  await expect(card.locator('.calendar__day--completed')).toHaveCount(1);
});

test('un salto de tres días recalcula la vista sin recargar', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-09T12:00:00') });
  await page.goto('/');
  await createHabit(page, 'Leer');
  await page.getByRole('button', { name: 'Marcar hoy: Leer' }).click();

  const card = cardFor(page, 'Leer');
  await expect(card.getByText('Completado hoy')).toBeVisible();

  await page.clock.runFor(3 * 24 * 60 * 60 * 1000);

  await expect(card.getByText('Pendiente hoy')).toBeVisible();
  await expect(card.locator('.calendar__day--completed')).toHaveCount(1);
  await expect(card.locator('.calendar__day--missed')).toHaveCount(2);
  await expect(card.locator('.calendar__day--pending')).toHaveCount(1);
  await expect(
    card.locator('.habit-card__metric').filter({ hasText: 'Racha actual' }).locator('dd'),
  ).toHaveText('0 días');
  await expect(
    card.locator('.habit-card__metric').filter({ hasText: 'Mejor racha' }).locator('dd'),
  ).toHaveText('1 día');
  await expect(
    card.locator('.habit-card__metric').filter({ hasText: 'Días completados' }).locator('dd'),
  ).toHaveText('1 día');
});

test('las métricas de un hábito archivado quedan congeladas al pasar los días', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-09T12:00:00') });
  await page.goto('/');
  await createHabit(page, 'Leer');
  await page.getByRole('button', { name: 'Marcar hoy: Leer' }).click();
  await page.getByRole('button', { name: 'Archivar Leer' }).click();
  await page.getByRole('button', { name: 'Ver archivados (1)' }).click();

  const card = cardFor(page, 'Leer');
  const metric = (label) =>
    card.locator('.habit-card__metric').filter({ hasText: label }).locator('dd');

  await expect(card.getByText(/Métricas congeladas a 9 dic 2026/)).toBeVisible();
  await expect(metric('Racha actual')).toHaveText('1 día');
  await expect(metric('Mejor racha')).toHaveText('1 día');
  await expect(metric('Días completados')).toHaveText('1 día');

  await page.clock.runFor(3 * 24 * 60 * 60 * 1000);

  await expect(card.getByText(/Métricas congeladas a 9 dic 2026/)).toBeVisible();
  await expect(metric('Racha actual')).toHaveText('1 día');
  await expect(metric('Mejor racha')).toHaveText('1 día');
  await expect(metric('Días completados')).toHaveText('1 día');
});
