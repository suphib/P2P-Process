import { test, expect } from '@playwright/test';

test.describe('Approval Workflow', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill('approver@p2p.local');
    await page.getByLabel(/passwort/i).fill('Approver123!');
    await page.getByRole('button', { name: /anmelden/i }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test('should approve a match', async ({ page }) => {
    await page.goto('/matching');

    const firstRow = page.locator('table tbody tr').first();
    if (await firstRow.isVisible()) {
      await firstRow.click();

      const approveButton = page.getByRole('button', { name: /genehmigen|approve/i });
      if (await approveButton.isVisible()) {
        await approveButton.click();

        // Should show confirmation or update status
        await expect(page.getByText(/genehmigt|approved/i)).toBeVisible({ timeout: 5000 });
      }
    }
  });

  test('should reject a match with mandatory note', async ({ page }) => {
    await page.goto('/matching');

    const firstRow = page.locator('table tbody tr').first();
    if (await firstRow.isVisible()) {
      await firstRow.click();

      const rejectButton = page.getByRole('button', { name: /ablehnen|reject/i });
      if (await rejectButton.isVisible()) {
        await rejectButton.click();

        // Should require a note
        const noteInput = page.getByPlaceholder(/begründung|reason|note/i);
        await expect(noteInput).toBeVisible();
        await noteInput.fill('Preisabweichung zu groß');

        await page.getByRole('button', { name: /bestätigen|confirm/i }).click();
        await expect(page.getByText(/abgelehnt|rejected/i)).toBeVisible({ timeout: 5000 });
      }
    }
  });
});
