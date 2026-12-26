import { expect, test, type Page } from '@playwright/test';

async function chooseLocalOnlyMode(page: Page) {
	await page.getByRole('button', { name: 'Choose local mode' }).click();
}

test.describe('Journey to Mordor', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await page.evaluate(() => localStorage.clear());
		await page.reload();
		await chooseLocalOnlyMode(page);
	});

	test('should disable welcome Log Journey link until storage mode is selected', async ({
		page
	}) => {
		await page.evaluate(() => {
			localStorage.clear();
			localStorage.removeItem('mordor_storage_mode_v1');
		});
		await page.reload();

		const welcomeLogLink = page.getByRole('link', { name: 'Logs' }).first();
		await expect(welcomeLogLink).toHaveClass(/opacity-50/);
		await expect(page).toHaveURL(/\/$/);

		await chooseLocalOnlyMode(page);
		await expect(page.getByRole('link', { name: 'Logs' }).first()).toBeVisible();
	});

	test('visitor can log a journey and see progress', async ({ page }) => {
		// 1. Check initial state (Dashboard empty)
		await expect(page.getByRole('heading', { name: 'Welcome, Ringbearer' })).toBeVisible();

		// 2. Switch to Log page
		await page.getByRole('link', { name: 'Logs' }).first().click();
		await expect(page.getByRole('heading', { name: 'Log Journey' })).toBeVisible();

		// 3. Add an entry
		await page.getByRole('button', { name: 'Use kilometers' }).click();
		await page.getByLabel('Date').fill(new Date().toISOString().split('T')[0]);
		await page.getByLabel('Distance (km)').fill('10');
		await page.getByLabel('Note').fill('First step');
		await page.getByRole('button', { name: 'Add Entry' }).click();

		// 4. Verify entry in history
		await expect(page.getByText('First step')).toBeVisible();
		await expect(page.getByText('10.00 km')).toBeVisible();

		// 5. Switch back to Dashboard and verify stats
		await page.getByRole('link', { name: 'Dashboard' }).click();

		// Should see dashboard stats instead of welcome message
		await expect(page.getByText('Total Distance').first()).toBeVisible();
		await expect(page.getByText('10.0 km', { exact: true })).toBeVisible();
		await expect(
			page.getByRole('heading', { name: "Edge of Farmer Maggot's Field" })
		).toBeVisible(); // Current location (8km passed)

		// 6. Delete entry
		await page.getByRole('link', { name: 'Logs' }).click();
		await page.getByRole('button', { name: 'Delete entry' }).click();
		await expect(page.getByText('First step')).not.toBeVisible();

		// 7. Verify Dashboard is empty again
		await page.getByRole('link', { name: 'Dashboard' }).click();
		await expect(page.getByRole('heading', { name: 'Welcome, Ringbearer' })).toBeVisible();
	});
});
