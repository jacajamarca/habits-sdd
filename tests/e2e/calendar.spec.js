import { expect, test } from '@playwright/test';

const STORAGE_KEY = 'habits-sdd:v1';
const FIXED_NOW = new Date('2026-12-09T12:00:00');

const seededState = {
  schemaVersion: 1,
  revision: 1,
  updatedAt: '2026-12-09T10:00:00.000Z',
  habits: [
    {
      id: 'habit-antiguo',
      name: 'Antiguo',
      createdAt: '2026-11-01',
      archivePeriods: [],
    },
    {
      id: 'habit-nuevo',
      name: 'Nuevo',
      createdAt: '2026-12-05',
      archivePeriods: [],
    },
  ],
  completions: {
    'habit-antiguo': ['2026-12-01', '2026-12-02'],
    'habit-nuevo': ['2026-12-09'],
  },
};

const cardFor = (page, name) =>
  page.locator('.habit-card').filter({
    has: page.getByRole('heading', { name, exact: true }),
  });

test('el calendario muestra los cuatro estados y una ventana de 30 días', async ({ page }) => {
  await page.clock.install({ time: FIXED_NOW });
  await page.addInitScript(
    ([key, state]) => window.localStorage.setItem(key, JSON.stringify(state)),
    [STORAGE_KEY, seededState],
  );
  await page.goto('/');

  const oldCalendar = cardFor(page, 'Antiguo').locator('.calendar');
  await expect(oldCalendar.locator('.calendar__day')).toHaveCount(30);
  await expect(oldCalendar.locator('.calendar__day--completed')).toHaveCount(2);
  await expect(oldCalendar.locator('.calendar__day--missed')).toHaveCount(27);
  await expect(oldCalendar.locator('.calendar__day--pending')).toHaveCount(1);
  await expect(oldCalendar.locator('.calendar__day--out-of-range')).toHaveCount(0);
  await expect(oldCalendar.locator('[aria-current="date"]')).toHaveCount(1);
  await expect(oldCalendar.locator('.calendar__day').first()).toHaveAttribute(
    'aria-label',
    /10 de noviembre de 2026/,
  );
  await expect(oldCalendar.locator('.calendar__day').last()).toHaveAttribute(
    'aria-label',
    /9 de diciembre de 2026/,
  );

  const newCalendar = cardFor(page, 'Nuevo').locator('.calendar');
  await expect(newCalendar.locator('.calendar__day')).toHaveCount(30);
  await expect(newCalendar.locator('.calendar__day--completed')).toHaveCount(1);
  await expect(newCalendar.locator('.calendar__day--missed')).toHaveCount(4);
  await expect(newCalendar.locator('.calendar__day--pending')).toHaveCount(0);
  await expect(newCalendar.locator('.calendar__day--out-of-range')).toHaveCount(25);
  await expect(newCalendar.locator('[aria-current="date"]')).toHaveCount(1);
});
