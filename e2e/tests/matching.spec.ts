import { test, expect } from '@playwright/test';

test.describe('Matching', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill('approver@p2p.local');
    await page.getByLabel(/passwort/i).fill('Approver123!');
    await page.getByRole('button', { name: /anmelden/i }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test('should navigate to matching page', async ({ page }) => {
    await page.goto('/matching');
    await expect(page.getByRole('heading', { name: /matching/i })).toBeVisible();
  });

  test('should show match details', async ({ page }) => {
    await page.goto('/matching');

    const firstRow = page.locator('table tbody tr').first();
    if (await firstRow.isVisible()) {
      await firstRow.click();

      // Should show comparison view
      await expect(page.getByText(/rechnung|invoice/i)).toBeVisible();
      await expect(page.getByText(/bestellung|purchase order/i)).toBeVisible();
      await expect(page.getByText(/score/i)).toBeVisible();
    }
  });
});
