import { test, expect } from '@playwright/test';
import path from 'path';

test.describe('Invoice Upload & OCR', () => {
  test.beforeEach(async ({ page }) => {
    // Login first
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill('clerk@p2p.local');
    await page.getByLabel(/passwort/i).fill('Clerk123!');
    await page.getByRole('button', { name: /anmelden/i }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test('should navigate to invoices page', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page.getByRole('heading', { name: /rechnungen/i })).toBeVisible();
  });

  test('should upload a PDF invoice', async ({ page }) => {
    await page.goto('/invoices');

    // Click upload button
    await page.getByRole('button', { name: /hochladen|upload/i }).click();

    // Upload file
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByText(/datei|file|ziehen/i).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles(path.join(__dirname, '../fixtures/sample-invoice.pdf'));

    // Wait for upload to complete
    await expect(page.getByText(/hochgeladen|uploaded/i)).toBeVisible({ timeout: 30000 });
  });

  test('should show invoice verification dashboard', async ({ page }) => {
    await page.goto('/invoices');

    // Click on first invoice if any exist
    const firstRow = page.locator('table tbody tr').first();
    if (await firstRow.isVisible()) {
      await firstRow.click();

      // Should show split screen on desktop
      await expect(page.getByText(/rechnungsnummer|invoice number/i)).toBeVisible();
    }
  });
});
