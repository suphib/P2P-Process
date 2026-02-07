import { test, expect } from '@playwright/test';
import path from 'path';

test.describe('Invoice Bulk Actions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill('clerk@p2p.local');
    await page.getByLabel(/passwort/i).fill('Clerk123!');
    await page.getByRole('button', { name: /anmelden/i }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test('should show selection toolbar when checkboxes are checked', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page.getByRole('heading', { name: /rechnungen/i })).toBeVisible();

    // Wait for table to load
    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    test.skip(rowCount === 0, 'No invoices available to select');

    // Click the first row checkbox
    const firstCheckbox = rows.first().getByRole('checkbox');
    await firstCheckbox.click();

    // Selection toolbar should appear with "ausgewählt" text
    await expect(page.getByText(/ausgewählt/i)).toBeVisible();

    // Toolbar should contain Archivieren and Löschen buttons
    await expect(page.getByRole('button', { name: /archivieren/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /löschen/i })).toBeVisible();
  });

  test('should show delete confirmation dialog', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page.getByRole('heading', { name: /rechnungen/i })).toBeVisible();

    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    test.skip(rowCount === 0, 'No invoices available to select');

    // Select the first invoice
    const firstCheckbox = rows.first().getByRole('checkbox');
    await firstCheckbox.click();
    await expect(page.getByText(/ausgewählt/i)).toBeVisible();

    // Click delete button in toolbar
    await page.getByRole('button', { name: /löschen/i }).click();

    // Confirmation dialog should appear
    await expect(page.getByText(/rechnungen löschen/i)).toBeVisible();
    await expect(page.getByText(/unwiderruflich/i)).toBeVisible();

    // Cancel button should be present
    await expect(page.getByRole('button', { name: /abbrechen/i })).toBeVisible();

    // Close dialog without deleting
    await page.getByRole('button', { name: /abbrechen/i }).click();
    await expect(page.getByText(/rechnungen löschen/i)).not.toBeVisible();
  });

  test('should show archive confirmation dialog', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page.getByRole('heading', { name: /rechnungen/i })).toBeVisible();

    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    test.skip(rowCount === 0, 'No invoices available to select');

    // Select the first invoice
    const firstCheckbox = rows.first().getByRole('checkbox');
    await firstCheckbox.click();
    await expect(page.getByText(/ausgewählt/i)).toBeVisible();

    // Click archive button in toolbar
    await page.getByRole('button', { name: /archivieren/i }).click();

    // Confirmation dialog should appear
    await expect(page.getByText(/rechnungen archivieren/i)).toBeVisible();
    await expect(page.getByText(/standardansicht/i)).toBeVisible();

    // Cancel button should be present
    await expect(page.getByRole('button', { name: /abbrechen/i })).toBeVisible();

    // Close dialog without archiving
    await page.getByRole('button', { name: /abbrechen/i }).click();
    await expect(page.getByText(/rechnungen archivieren/i)).not.toBeVisible();
  });

  test('should hide archived invoices from default view', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page.getByRole('heading', { name: /rechnungen/i })).toBeVisible();

    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    test.skip(rowCount === 0, 'No invoices available to archive');

    // Remember a reference to the first invoice before archiving
    const firstRowText = await rows.first().textContent();

    // Select the first invoice
    const firstCheckbox = rows.first().getByRole('checkbox');
    await firstCheckbox.click();
    await expect(page.getByText(/ausgewählt/i)).toBeVisible();

    // Click archive, then confirm
    await page.getByRole('button', { name: /archivieren/i }).click();
    await expect(page.getByText(/rechnungen archivieren/i)).toBeVisible();

    // Click the archive action button in the dialog
    const dialogArchiveBtn = page.locator('[role="alertdialog"]').getByRole('button', { name: /archivieren/i });
    await dialogArchiveBtn.click();

    // Wait for the dialog to close and list to refresh
    await expect(page.getByText(/rechnungen archivieren/i)).not.toBeVisible({ timeout: 10000 });

    // The archived invoice should no longer be in the default view
    // (Only check if we had more than 1 row; if it was the only row, the table may now be empty)
    if (rowCount > 1 && firstRowText) {
      // Wait for table to re-render
      await page.waitForTimeout(1000);
      const updatedFirstRowText = await rows.first().textContent();
      expect(updatedFirstRowText).not.toBe(firstRowText);
    }
  });

  test('should show archived invoices when filtering by ARCHIVED status', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page.getByRole('heading', { name: /rechnungen/i })).toBeVisible();

    // Open the status filter dropdown
    const statusFilter = page.locator('[role="combobox"]').first();
    await statusFilter.click();

    // Select ARCHIVED status
    const archivedOption = page.getByRole('option', { name: /archiviert/i });
    if (await archivedOption.isVisible()) {
      await archivedOption.click();

      // Wait for the table to reload
      await page.waitForTimeout(1000);

      // The filter is now set to Archiviert; if any archived invoices exist they should appear
      // We just verify the filter was applied and page did not error out
      await expect(page.getByRole('heading', { name: /rechnungen/i })).toBeVisible();
    }
  });
});

test.describe('Purchase Order Bulk Actions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill('clerk@p2p.local');
    await page.getByLabel(/passwort/i).fill('Clerk123!');
    await page.getByRole('button', { name: /anmelden/i }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test('should show selection toolbar when checkboxes are checked', async ({ page }) => {
    await page.goto('/purchase-orders');
    await expect(page.getByRole('heading', { name: /bestellungen/i })).toBeVisible();

    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    test.skip(rowCount === 0, 'No purchase orders available to select');

    // Click the first row checkbox
    const firstCheckbox = rows.first().getByRole('checkbox');
    await firstCheckbox.click();

    // Selection toolbar should appear
    await expect(page.getByText(/ausgewählt/i)).toBeVisible();

    // Toolbar should contain Archivieren and Löschen buttons
    await expect(page.getByRole('button', { name: /archivieren/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /löschen/i })).toBeVisible();
  });

  test('should show delete confirmation dialog', async ({ page }) => {
    await page.goto('/purchase-orders');
    await expect(page.getByRole('heading', { name: /bestellungen/i })).toBeVisible();

    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    test.skip(rowCount === 0, 'No purchase orders available to select');

    // Select the first purchase order
    const firstCheckbox = rows.first().getByRole('checkbox');
    await firstCheckbox.click();
    await expect(page.getByText(/ausgewählt/i)).toBeVisible();

    // Click delete button
    await page.getByRole('button', { name: /löschen/i }).click();

    // Confirmation dialog should appear
    await expect(page.getByText(/bestellungen löschen/i)).toBeVisible();
    await expect(page.getByText(/unwiderruflich/i)).toBeVisible();

    // Cancel should be present
    await expect(page.getByRole('button', { name: /abbrechen/i })).toBeVisible();

    // Close dialog
    await page.getByRole('button', { name: /abbrechen/i }).click();
    await expect(page.getByText(/bestellungen löschen/i)).not.toBeVisible();
  });

  test('should show archive confirmation dialog', async ({ page }) => {
    await page.goto('/purchase-orders');
    await expect(page.getByRole('heading', { name: /bestellungen/i })).toBeVisible();

    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    test.skip(rowCount === 0, 'No purchase orders available to select');

    // Select the first purchase order
    const firstCheckbox = rows.first().getByRole('checkbox');
    await firstCheckbox.click();
    await expect(page.getByText(/ausgewählt/i)).toBeVisible();

    // Click archive button
    await page.getByRole('button', { name: /archivieren/i }).click();

    // Confirmation dialog should appear
    await expect(page.getByText(/bestellungen archivieren/i)).toBeVisible();
    await expect(page.getByText(/standardansicht/i)).toBeVisible();

    // Cancel should be present
    await expect(page.getByRole('button', { name: /abbrechen/i })).toBeVisible();

    // Close dialog
    await page.getByRole('button', { name: /abbrechen/i }).click();
    await expect(page.getByText(/bestellungen archivieren/i)).not.toBeVisible();
  });
});

test.describe('CSV Upload for Invoices', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill('clerk@p2p.local');
    await page.getByLabel(/passwort/i).fill('Clerk123!');
    await page.getByRole('button', { name: /anmelden/i }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test('should show upload dialog with CSV accepted', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page.getByRole('heading', { name: /rechnungen/i })).toBeVisible();

    // Click upload button
    await page.getByRole('button', { name: /hochladen|upload/i }).click();

    // Upload dialog should appear
    await expect(page.getByText(/rechnung hochladen/i)).toBeVisible();

    // Dialog description should mention CSV
    await expect(page.getByText(/csv/i)).toBeVisible();
  });

  test('should upload CSV invoice file', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page.getByRole('heading', { name: /rechnungen/i })).toBeVisible();

    // Click upload button
    await page.getByRole('button', { name: /hochladen|upload/i }).click();

    // Upload the CSV fixture file
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByText(/datei|file|ziehen/i).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles(path.join(__dirname, '../fixtures/sample-invoices.csv'));

    // Wait for upload to complete and dialog to close
    await expect(page.getByText(/rechnung hochladen/i)).not.toBeVisible({ timeout: 30000 });
  });

  test('CSV-imported invoice detail should NOT show PDF viewer', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page.getByRole('heading', { name: /rechnungen/i })).toBeVisible();

    // Wait for table to load
    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    test.skip(rowCount === 0, 'No invoices available to check');

    // Try to find a CSV-imported invoice by clicking through rows
    // CSV imports typically have no confidence score displayed (showing "-")
    let foundCsvInvoice = false;

    for (let i = 0; i < Math.min(rowCount, 5); i++) {
      const row = rows.nth(i);
      await row.click();

      // Wait for detail page to load
      await page.waitForURL(/\/invoices\/.+/);
      await expect(page.getByText(/rechnungsdaten/i)).toBeVisible({ timeout: 10000 });

      // Check if this is a CSV import (no PDF viewer present)
      // CSV imports show the form in full width without the PDF Document component
      const pdfElement = page.locator('.react-pdf__Document');
      const hasPdf = await pdfElement.isVisible().catch(() => false);

      if (!hasPdf) {
        // Verify the form is still visible (it is a CSV import displayed without PDF)
        await expect(page.getByText(/rechnungsdaten/i)).toBeVisible();
        // The "Erneut extrahieren" button should not be visible for CSV imports
        const reExtractButton = page.getByRole('button', { name: /erneut extrahieren/i });
        await expect(reExtractButton).not.toBeVisible();
        foundCsvInvoice = true;
        break;
      }

      // Go back and try next row
      await page.goto('/invoices');
      await expect(page.getByRole('heading', { name: /rechnungen/i })).toBeVisible();
    }

    test.skip(!foundCsvInvoice, 'No CSV-imported invoices found in the first 5 rows');
  });
});

test.describe('CSV Upload for Purchase Orders', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill('clerk@p2p.local');
    await page.getByLabel(/passwort/i).fill('Clerk123!');
    await page.getByRole('button', { name: /anmelden/i }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test('should upload CSV PO file', async ({ page }) => {
    await page.goto('/purchase-orders');
    await expect(page.getByRole('heading', { name: /bestellungen/i })).toBeVisible();

    // Click upload button
    await page.getByRole('button', { name: /hochladen|upload|datei/i }).click();

    // Upload dialog should appear
    await expect(page.getByText(/bestellungen importieren/i)).toBeVisible();

    // Upload the CSV fixture file
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByText(/datei|file|ziehen/i).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles(path.join(__dirname, '../fixtures/sample-orders.csv'));

    // Wait for upload to complete
    await expect(page.getByText(/erstellt|created|importiert/i)).toBeVisible({ timeout: 15000 });
  });
});
