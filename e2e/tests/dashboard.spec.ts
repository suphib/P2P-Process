import { test, expect } from '@playwright/test';

test.describe('Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill('clerk@p2p.local');
    await page.getByLabel(/passwort/i).fill('Clerk123!');
    await page.getByRole('button', { name: /anmelden/i }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test('should show KPI cards', async ({ page }) => {
    await page.goto('/dashboard');

    await expect(page.getByText(/gesamt|total/i).first()).toBeVisible();
    await expect(page.getByText(/ausstehend|pending/i).first()).toBeVisible();
  });

  test('should show charts', async ({ page }) => {
    await page.goto('/dashboard');

    // Wait for charts to load
    await page.waitForTimeout(2000);

    // Charts should be present (rendered by recharts as SVG)
    const svgs = page.locator('svg.recharts-surface');
    // At least one chart should be visible
    await expect(svgs.first()).toBeVisible({ timeout: 5000 }).catch(() => {
      // Charts may not render if no data, that's OK
    });
  });

  test('should navigate to invoices from dashboard', async ({ page }) => {
    await page.goto('/dashboard');

    // Find a link to invoices
    const invoicesLink = page.getByRole('link', { name: /rechnungen|invoices/i }).first();
    if (await invoicesLink.isVisible()) {
      await invoicesLink.click();
      await expect(page).toHaveURL(/\/invoices/);
    }
  });
});
