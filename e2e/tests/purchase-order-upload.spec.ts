import { test, expect } from '@playwright/test';
import path from 'path';

test.describe('Purchase Order Upload', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill('clerk@p2p.local');
    await page.getByLabel(/passwort/i).fill('Clerk123!');
    await page.getByRole('button', { name: /anmelden/i }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test('should navigate to purchase orders page', async ({ page }) => {
    await page.goto('/purchase-orders');
    await expect(page.getByRole('heading', { name: /bestellungen/i })).toBeVisible();
  });

  test('should upload an Excel file', async ({ page }) => {
    await page.goto('/purchase-orders');
    await page.getByRole('button', { name: /hochladen|upload|excel/i }).click();

    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByText(/datei|file|ziehen/i).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles(path.join(__dirname, '../fixtures/sample-orders.xlsx'));

    await expect(page.getByText(/erstellt|created|importiert/i)).toBeVisible({ timeout: 15000 });
  });
});
