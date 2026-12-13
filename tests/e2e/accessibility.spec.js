import { expect, test } from '@playwright/test';

const createHabit = async (page, name) => {
  await page.getByRole('button', { name: 'Nuevo hábito' }).click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Nombre del hábito').fill(name);
  await dialog.getByRole('button', { name: 'Crear hábito' }).click();
  await expect(dialog).toBeHidden();
};

const activeTitles = (page) =>
  page.locator('.habit-list').first().locator('.habit-card__title').allTextContents();

const tabTo = async (page, name) => {
  for (let step = 0; step < 60; step += 1) {
    await page.keyboard.press('Tab');
    const matches = await page.evaluate((target) => {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement)) return false;
      const label = active.getAttribute('aria-label') ?? active.textContent.trim();
      return label === target;
    }, name);
    if (matches) return;
  }
  throw new Error(`No se alcanzó «${name}» solo con Tab`);
};

test('los diálogos enfocan su primer control, atrapan el foco y lo devuelven al abridor', async ({
  page,
}) => {
  await page.goto('/');

  const createButton = page.getByRole('button', { name: 'Nuevo hábito' });
  await createButton.click();
  let dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Nombre del hábito')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(createButton).toBeFocused();

  await createHabit(page, 'Leer');

  const renameButton = page.getByRole('button', { name: 'Renombrar Leer' });
  await renameButton.click();
  dialog = page.locator('dialog[open]');
  await expect(dialog.getByLabel('Nombre del hábito')).toBeFocused();

  for (let step = 0; step < 6; step += 1) {
    await page.keyboard.press('Tab');
    const focusInsideDialog = await page.evaluate(() => {
      const openDialog = document.querySelector('dialog[open]');
      const active = document.activeElement;
      return openDialog !== null && active !== null && openDialog.contains(active);
    });
    expect(focusInsideDialog).toBe(true);
  }

  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Guardar nombre' })).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(renameButton).toBeFocused();

  const deleteButton = page.getByRole('button', { name: 'Eliminar Leer' });
  await deleteButton.click();
  dialog = page.locator('dialog[open]');
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(deleteButton).toBeFocused();
});

test('permite marcar, desmarcar y reordenar solo con teclado', async ({ page }) => {
  await page.goto('/');
  await createHabit(page, 'Uno');
  await createHabit(page, 'Dos');
  await createHabit(page, 'Tres');

  expect(await activeTitles(page)).toEqual(['Tres', 'Dos', 'Uno']);

  await page.getByRole('button', { name: 'Marcar hoy: Dos' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Desmarcar hoy: Dos' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Marcar hoy: Dos' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  await page.getByRole('button', { name: 'Subir Uno' }).focus();
  await page.keyboard.press('Enter');
  expect(await activeTitles(page)).toEqual(['Tres', 'Uno', 'Dos']);
  await expect(page.getByRole('button', { name: 'Subir Uno' })).toBeFocused();

  await page.getByRole('button', { name: 'Bajar Uno' }).focus();
  await page.keyboard.press('Enter');
  expect(await activeTitles(page)).toEqual(['Tres', 'Dos', 'Uno']);
  await expect(page.getByRole('button', { name: 'Bajar Uno' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Subir Uno' })).toBeFocused();
});

test('a 320, 375 y 1280 px no hay desbordes y los controles miden al menos 44 px', async ({
  page,
}) => {
  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();
    await createHabit(page, 'Un hábito con un nombre muy largo para probar el ajuste');
    await page.getByRole('button', { name: /Archivar / }).click();

    const overflow = await page.evaluate(() => {
      const documentElement = document.documentElement;
      return (
        Math.max(documentElement.scrollWidth, document.body.scrollWidth) -
        documentElement.clientWidth
      );
    });
    expect(overflow, `desbordamiento a ${width}px`).toBeLessThanOrEqual(1);

    const targets = await page.evaluate(() =>
      [...document.querySelectorAll('button, input, a')]
        .filter((element) => element.offsetParent !== null)
        .filter((element) => !element.classList.contains('skip-link'))
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            label: element.getAttribute('aria-label') ?? element.textContent.trim(),
            width: rect.width,
            height: rect.height,
          };
        }),
    );

    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
      expect(target.height, `alto de «${target.label}» a ${width}px`).toBeGreaterThanOrEqual(44);
      expect(target.width, `ancho de «${target.label}» a ${width}px`).toBeGreaterThanOrEqual(44);
    }
  }
});

test('los pares de texto principales cumplen contraste AA', async ({ page }) => {
  await page.goto('/');
  await createHabit(page, 'Leer');
  await page.getByRole('button', { name: 'Marcar hoy: Leer' }).click();

  const results = await page.evaluate(() => {
    function parseColor(value) {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (match === null) return null;
      const parts = match[1]
        .split(/[, /]+/)
        .filter(Boolean)
        .map(Number);
      const [red, green, blue] = parts;
      const alpha = parts[3] ?? 1;
      if (alpha === 0) return null;
      return [red, green, blue];
    }

    function luminance([red, green, blue]) {
      const channels = [red, green, blue]
        .map((channel) => channel / 255)
        .map((channel) =>
          channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
        );
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    }

    function ratio(foreground, background) {
      const [light, dark] = [luminance(foreground), luminance(background)].sort(
        (left, right) => right - left,
      );
      return (light + 0.05) / (dark + 0.05);
    }

    function backgroundOf(element) {
      let current = element;
      while (current !== null) {
        const color = parseColor(getComputedStyle(current).backgroundColor);
        if (color !== null) return color;
        current = current.parentElement;
      }
      return [255, 255, 255];
    }

    const samples = [
      ['Título de hábito', '.habit-card__title'],
      ['Texto de apoyo de la tarjeta', '.habit-card__today'],
      ['Métrica secundaria', '.habit-card__metric dt'],
      ['Botón principal', '.button--success'],
      ['Botón secundario', '.button--secondary'],
      ['Estado completado del calendario', '.calendar__day--completed'],
      ['Estado fuera de seguimiento', '.calendar__day--out-of-range'],
      ['Texto atenuado del pie', '.app-footer'],
    ];

    return samples.map(([label, selector]) => {
      const element = document.querySelector(selector);
      if (element === null) return { label, ratio: 0 };
      const style = getComputedStyle(element);
      const foreground = parseColor(style.color);
      const background = backgroundOf(element);
      if (foreground === null || background === null) return { label, ratio: 0 };
      return { label, ratio: ratio(foreground, background) };
    });
  });

  for (const { label, ratio } of results) {
    expect(ratio, `contraste de «${label}»`).toBeGreaterThanOrEqual(4.5);
  }
});

test('completa el flujo principal solo con teclado y sin desbordes a 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/');

  await tabTo(page, 'Nuevo hábito');
  await page.keyboard.press('Enter');
  let dialog = page.locator('dialog[open]');
  await expect(dialog.getByLabel('Nombre del hábito')).toBeFocused();
  await page.keyboard.type('Leer');
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();

  await expect(page.getByRole('button', { name: 'Marcar hoy: Leer' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Desmarcar hoy: Leer' })).toBeFocused();

  await tabTo(page, 'Renombrar Leer');
  await page.keyboard.press('Enter');
  dialog = page.locator('dialog[open]');
  await expect(dialog.getByLabel('Nombre del hábito')).toBeFocused();
  await page.keyboard.type('Leer diario');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Renombrar Leer diario' })).toBeFocused();

  await tabTo(page, 'Archivar Leer diario');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Ver archivados (1)' })).toBeFocused();
  await page.keyboard.press('Enter');

  await tabTo(page, 'Desarchivar Leer diario');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Marcar hoy: Leer diario' })).toBeFocused();

  await tabTo(page, 'Eliminar Leer diario');
  await page.keyboard.press('Enter');
  dialog = page.locator('dialog[open]');
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await tabTo(page, 'Eliminar hábito');
  await page.keyboard.press('Enter');

  await expect(page.getByText('Aún no hay hábitos activos')).toBeVisible();
  const overflow = await page.evaluate(() => {
    const documentElement = document.documentElement;
    return (
      Math.max(documentElement.scrollWidth, document.body.scrollWidth) - documentElement.clientWidth
    );
  });
  expect(overflow).toBeLessThanOrEqual(1);
});
