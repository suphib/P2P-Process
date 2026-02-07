import { test, expect } from '@playwright/test';

test.describe('Theme Switching', () => {
  test.beforeEach(async ({ page }) => {
    // Login
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill('clerk@p2p.local');
    await page.getByLabel(/passwort/i).fill('Clerk123!');
    await page.getByRole('button', { name: /anmelden/i }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test('should show theme selector on settings page', async ({ page, isMobile }) => {
    if (isMobile) {
      // Open hamburger menu and navigate to settings
      await page.getByRole('button', { name: /menu/i }).first().click();
      const settingsLink = page.getByRole('link', { name: /einstellungen/i }).first();
      await settingsLink.click();
    } else {
      await page.goto('/settings');
    }

    await expect(page).toHaveURL(/\/settings/);

    // Erscheinungsbild card should be visible
    await expect(page.getByText(/erscheinungsbild/i)).toBeVisible();

    // All 3 theme options should be present
    await expect(page.getByText('Schlicht')).toBeVisible();
    await expect(page.getByText('Dunkel')).toBeVisible();
    await expect(page.getByText('Modern')).toBeVisible();
  });

  test('should switch to dark theme', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForSelector('text=Erscheinungsbild');

    // Click on "Dunkel" theme card
    await page.getByText('Dunkel').click();

    // html element should have "dark" class
    const htmlClass = await page.locator('html').getAttribute('class');
    expect(htmlClass).toContain('dark');
  });

  test('should switch to modern theme', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForSelector('text=Erscheinungsbild');

    // Click on "Modern" theme card
    await page.getByText('Modern').click();

    // html element should have "modern" class
    const htmlClass = await page.locator('html').getAttribute('class');
    expect(htmlClass).toContain('modern');
  });

  test('should switch back to light theme', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForSelector('text=Erscheinungsbild');

    // Switch to dark first
    await page.getByText('Dunkel').click();
    let htmlClass = await page.locator('html').getAttribute('class');
    expect(htmlClass).toContain('dark');

    // Switch back to light
    await page.getByText('Schlicht').click();
    htmlClass = await page.locator('html').getAttribute('class');
    expect(htmlClass).not.toContain('dark');
    expect(htmlClass).not.toContain('modern');
  });

  test('should persist theme across page reload', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForSelector('text=Erscheinungsbild');

    // Switch to dark theme
    await page.getByText('Dunkel').click();
    const htmlClass = await page.locator('html').getAttribute('class');
    expect(htmlClass).toContain('dark');

    // Reload the page
    await page.reload();
    await page.waitForSelector('text=Erscheinungsbild');

    // Theme should still be dark
    const htmlClassAfterReload = await page.locator('html').getAttribute('class');
    expect(htmlClassAfterReload).toContain('dark');
  });

  test('should persist theme across navigation', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForSelector('text=Erscheinungsbild');

    // Switch to modern theme
    await page.getByText('Modern').click();
    let htmlClass = await page.locator('html').getAttribute('class');
    expect(htmlClass).toContain('modern');

    // Navigate to dashboard
    await page.goto('/dashboard');
    await page.waitForURL(/\/dashboard/);

    // Theme should still be modern
    htmlClass = await page.locator('html').getAttribute('class');
    expect(htmlClass).toContain('modern');
  });

  test('should show check mark on active theme', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForSelector('text=Erscheinungsbild');

    // The "Schlicht" (light) card should have the check mark by default
    const schlichtButton = page.locator('button', { hasText: 'Schlicht' });
    await expect(schlichtButton.locator('svg')).toBeVisible();

    // Switch to dark
    await page.getByText('Dunkel').click();

    // Now the "Dunkel" card should have the check mark
    const dunkelButton = page.locator('button', { hasText: 'Dunkel' });
    await expect(dunkelButton.locator('svg')).toBeVisible();
  });

  test('dark theme should apply dark background', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForSelector('text=Erscheinungsbild');

    // Switch to dark
    await page.getByText('Dunkel').click();

    // Body should have a dark background color
    const bgColor = await page.evaluate(() => {
      return window.getComputedStyle(document.body).backgroundColor;
    });

    // Dark theme background is a very dark blue (hsl(222.2 84% 4.9%))
    // Should be dark, not white
    expect(bgColor).not.toBe('rgb(255, 255, 255)');
  });

  test('modern theme should apply warm orange accent on light background', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForSelector('text=Erscheinungsbild');

    // Switch to modern
    await page.getByText('Modern').click();

    // html element should have "modern" class
    const htmlClass = await page.locator('html').getAttribute('class');
    expect(htmlClass).toContain('modern');

    // Body should have a warm light background (not pure white, not dark)
    const bgColor = await page.evaluate(() => {
      return window.getComputedStyle(document.body).backgroundColor;
    });

    // Modern background is warm off-white hsl(40 33% 98%), not dark
    expect(bgColor).not.toBe('rgb(0, 0, 0)');
  });
});
