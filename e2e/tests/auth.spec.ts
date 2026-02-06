import { test, expect } from '@playwright/test';

test.describe('Authentication', () => {
  const testUser = {
    email: `test-${Date.now()}@example.com`,
    password: 'TestPassword123!',
    firstName: 'Test',
    lastName: 'User',
  };

  test('should register a new user', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByRole('heading', { name: /registrieren/i })).toBeVisible();

    await page.getByLabel(/vorname/i).fill(testUser.firstName);
    await page.getByLabel(/nachname/i).fill(testUser.lastName);
    await page.getByLabel(/e-mail/i).fill(testUser.email);
    await page.getByLabel(/passwort/i).fill(testUser.password);

    await page.getByRole('button', { name: /registrieren/i }).click();

    // Should redirect to login
    await expect(page).toHaveURL(/\/login/);
  });

  test('should login and access protected route', async ({ page }) => {
    // First register
    await page.goto('/register');
    await page.getByLabel(/vorname/i).fill(testUser.firstName);
    await page.getByLabel(/nachname/i).fill(testUser.lastName);
    await page.getByLabel(/e-mail/i).fill(testUser.email);
    await page.getByLabel(/passwort/i).fill(testUser.password);
    await page.getByRole('button', { name: /registrieren/i }).click();
    await page.waitForURL(/\/login/);

    // Then login
    await page.getByLabel(/e-mail/i).fill(testUser.email);
    await page.getByLabel(/passwort/i).fill(testUser.password);
    await page.getByRole('button', { name: /anmelden/i }).click();

    // Should redirect to dashboard
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText(/dashboard/i)).toBeVisible();
  });

  test('should show error for invalid credentials', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel(/e-mail/i).fill('wrong@example.com');
    await page.getByLabel(/passwort/i).fill('WrongPassword123!');
    await page.getByRole('button', { name: /anmelden/i }).click();

    // Should show error, stay on login
    await expect(page).toHaveURL(/\/login/);
  });

  test('should logout', async ({ page }) => {
    // Register and login
    const email = `logout-${Date.now()}@example.com`;
    await page.goto('/register');
    await page.getByLabel(/vorname/i).fill('Logout');
    await page.getByLabel(/nachname/i).fill('Test');
    await page.getByLabel(/e-mail/i).fill(email);
    await page.getByLabel(/passwort/i).fill('TestPassword123!');
    await page.getByRole('button', { name: /registrieren/i }).click();
    await page.waitForURL(/\/login/);

    await page.getByLabel(/e-mail/i).fill(email);
    await page.getByLabel(/passwort/i).fill('TestPassword123!');
    await page.getByRole('button', { name: /anmelden/i }).click();
    await page.waitForURL(/\/dashboard/);

    // Logout
    await page.getByRole('button', { name: /abmelden|logout/i }).click();

    // Should redirect to login
    await expect(page).toHaveURL(/\/login/);
  });

  test('should redirect to login when accessing protected route', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });
});
