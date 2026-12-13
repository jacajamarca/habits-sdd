import { expect, test } from '@playwright/test';

test('la app carga en Chromium sin errores ni peticiones externas', async ({ page }) => {
  const pageErrors = [];
  const externalRequests = [];

  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    const { hostname } = new URL(request.url());
    if (hostname !== '127.0.0.1' && hostname !== 'localhost') {
      externalRequests.push(request.url());
    }
  });

  const response = await page.goto('/');

  expect(response?.ok()).toBe(true);
  await expect(page).toHaveTitle(/Hábitos/);
  await expect(page.locator('body')).toBeAttached();
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
