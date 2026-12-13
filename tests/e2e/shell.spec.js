import { expect, test } from '@playwright/test';

test('el shell usa HTML semántico en español', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toHaveAttribute(
    'href',
    '#main',
  );
  await expect(page.locator('header')).toHaveCount(1);
  await expect(page.locator('main#main')).toHaveCount(1);
  await expect(page.locator('footer')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hábitos y rachas');
});

test('no carga recursos ni realiza peticiones externas', async ({ page }) => {
  const externalRequests = [];

  page.on('request', (request) => {
    const { hostname } = new URL(request.url());
    if (hostname !== '127.0.0.1' && hostname !== 'localhost') {
      externalRequests.push(request.url());
    }
  });

  await page.goto('/');

  const externalMarkup = await page.evaluate(() =>
    [...document.querySelectorAll('[src], link[href]')]
      .map((element) => element.src || element.href)
      .filter((url) => /^https?:/.test(url) && new URL(url).origin !== location.origin),
  );

  expect(externalRequests).toEqual([]);
  expect(externalMarkup).toEqual([]);
});

test('el enlace de salto recibe el foco y lo mueve al contenido', async ({ page }) => {
  await page.goto('/');

  const skipLink = page.getByRole('link', { name: 'Saltar al contenido' });
  await page.keyboard.press('Tab');
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeVisible();

  await page.keyboard.press('Enter');
  await expect(page.locator('main#main')).toBeFocused();
});

test('el foco es visible y no hay desbordamiento horizontal a 320 y 1280 px', async ({ page }) => {
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');

    await page.keyboard.press('Tab');
    const outline = await page.locator('.skip-link').evaluate((element) => {
      const style = getComputedStyle(element);
      return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) };
    });
    expect(outline.style, `foco visible a ${width}px`).not.toBe('none');
    expect(outline.width, `grosor de foco a ${width}px`).toBeGreaterThanOrEqual(2);

    const overflow = await page.evaluate(() => {
      const documentElement = document.documentElement;
      return (
        Math.max(documentElement.scrollWidth, document.body.scrollWidth) -
        documentElement.clientWidth
      );
    });
    expect(overflow, `desbordamiento a ${width}px`).toBeLessThanOrEqual(1);
  }
});

test('las clases base de tarjeta, botón, aviso y diálogo renderizan', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  await page.evaluate(() => {
    const gallery = document.createElement('section');
    gallery.id = 'component-gallery';
    gallery.innerHTML = `
      <article class="card">
        <h2 class="card__title">Título de tarjeta</h2>
        <p class="card__text">Texto de apoyo.</p>
        <button class="button" type="button">Acción principal</button>
      </article>
      <p class="notice" role="status">Aviso importante</p>
      <dialog class="dialog"><p>Contenido del diálogo</p></dialog>
    `;
    document.querySelector('main')?.append(gallery);
  });

  await expect(page.locator('#component-gallery .card')).toBeVisible();
  await expect(page.locator('#component-gallery .button')).toBeVisible();
  await expect(page.locator('#component-gallery .notice')).toBeVisible();

  const styles = await page.evaluate(() => {
    const card = getComputedStyle(document.querySelector('#component-gallery .card'));
    const button = getComputedStyle(document.querySelector('#component-gallery .button'));
    const notice = getComputedStyle(document.querySelector('#component-gallery .notice'));
    return {
      cardDisplay: card.display,
      buttonMinHeight: Number.parseFloat(button.minHeight),
      noticeDisplay: notice.display,
    };
  });
  expect(styles.cardDisplay).toBe('block');
  expect(styles.buttonMinHeight).toBeGreaterThanOrEqual(44);
  expect(styles.noticeDisplay).toBe('block');

  await page.evaluate(() => document.querySelector('#component-gallery .dialog').showModal());
  await expect(page.locator('#component-gallery .dialog')).toBeVisible();
  expect(pageErrors).toEqual([]);
});
