import { expect, test, type Page } from '@playwright/test';

async function chooseLocalOnlyMode(page: Page) {
	await page.getByRole('button', { name: 'Choose local mode' }).click();
}

async function chooseFirstEntryUnit(page: Page, unit: 'km' | 'miles') {
	await page.getByRole('button', { name: unit === 'km' ? 'Use kilometers' : 'Use miles' }).click();
}

async function changeUnitFromMyData(page: Page, unit: 'km' | 'miles') {
	await page.getByRole('link', { name: 'My Data' }).first().click();
	await page
		.getByRole('button', {
			name: unit === 'km' ? 'Set unit to kilometers' : 'Set unit to miles'
		})
		.click();
}

test.describe('Unit Selection', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await page.evaluate(() => localStorage.clear());
		await page.reload();
		await chooseLocalOnlyMode(page);
	});

	test('should hide sign in button in local mode', async ({ page }) => {
		await expect(page.getByRole('button', { name: 'Sign In' })).not.toBeVisible();
	});

	test('should display all distances in km by default', async ({ page }) => {
		// Add a log entry
		await page.getByRole('link', { name: 'Logs' }).first().click();
		await chooseFirstEntryUnit(page, 'km');
		await page.getByLabel('Date').fill(new Date().toISOString().split('T')[0]);
		await page.getByLabel('Distance (km)').fill('10');
		await page.getByRole('button', { name: 'Add Entry' }).click();

		// Verify history shows km
		await expect(page.getByText('10.00 km')).toBeVisible();

		// Switch to Dashboard
		await page.getByRole('link', { name: 'Dashboard' }).first().click();

		// Verify dashboard stats show km
		await expect(page.getByText('10.0 km', { exact: true })).toBeVisible();
	});

	test('should allow first entry with default km without explicit unit selection', async ({
		page
	}) => {
		await page.getByRole('link', { name: 'Logs' }).first().click();
		await page.getByLabel('Date').fill(new Date().toISOString().split('T')[0]);
		await page.getByLabel('Distance (km)').fill('7');
		await page.getByRole('button', { name: 'Add Entry' }).click();

		await expect(page.getByText('7.00 km')).toBeVisible();
	});

	test('should switch all distance displays to miles when unit is changed', async ({ page }) => {
		// Add a log entry in km
		await page.getByRole('link', { name: 'Logs' }).first().click();
		await chooseFirstEntryUnit(page, 'km');
		await page.getByLabel('Date').fill(new Date().toISOString().split('T')[0]);
		await page.getByLabel('Distance (km)').fill('10');
		await page.getByRole('button', { name: 'Add Entry' }).click();

		// Verify initial display in km
		await expect(page.getByText('10.00 km')).toBeVisible();

		// Switch to miles from My Data
		await changeUnitFromMyData(page, 'miles');
		await page.getByRole('link', { name: 'Logs' }).first().click();

		// Verify history updates to miles (10 km ≈ 6.21 miles)
		await expect(page.getByText(/6\.21 miles/)).toBeVisible();
		await expect(page.getByText('10.00 km')).not.toBeVisible();

		// Verify input label changed
		await expect(page.getByLabel('Distance (miles)')).toBeVisible();

		// Switch to Dashboard
		await page.getByRole('link', { name: 'Dashboard' }).first().click();

		// Verify dashboard stats show miles
		await expect(page.getByText('6.2 miles', { exact: true })).toBeVisible();
	});

	test('should convert miles to km when logging with miles selected', async ({ page }) => {
		// Add entry in miles
		await page.getByRole('link', { name: 'Logs' }).first().click();
		await chooseFirstEntryUnit(page, 'miles');
		await page.getByLabel('Distance (miles)').fill('10');
		await page.getByLabel('Date').fill(new Date().toISOString().split('T')[0]);
		await page.getByRole('button', { name: 'Add Entry' }).click();

		// Verify it shows as 10 miles in history
		await expect(page.getByText('10.00 miles')).toBeVisible();

		// Switch back to km from My Data
		await changeUnitFromMyData(page, 'km');
		await page.getByRole('link', { name: 'Logs' }).first().click();

		// Verify it now shows as ~16.09 km (10 miles * 1.60934)
		await expect(page.getByText(/16\.09 km/)).toBeVisible();
	});

	test('should persist unit selection across page reloads', async ({ page }) => {
		// Add an entry
		await page.getByRole('link', { name: 'Logs' }).first().click();
		await chooseFirstEntryUnit(page, 'miles');
		await page.getByLabel('Distance (miles)').fill('5');
		await page.getByLabel('Date').fill(new Date().toISOString().split('T')[0]);
		await page.getByRole('button', { name: 'Add Entry' }).click();

		// Reload page
		await page.reload();

		// Verify miles is still selected
		await page.getByRole('link', { name: 'Logs' }).first().click();
		await expect(page.getByLabel('Distance (miles)')).toBeVisible();
		await expect(page.getByText('5.00 miles')).toBeVisible();
	});

	test('should update the map when unit changes', async ({ page }) => {
		// Add an entry
		await page.getByRole('link', { name: 'Logs' }).first().click();
		await chooseFirstEntryUnit(page, 'km');
		await page.getByLabel('Date').fill(new Date().toISOString().split('T')[0]);
		await page.getByLabel('Distance (km)').fill('10');
		await page.getByRole('button', { name: 'Add Entry' }).click();

		// Go to Dashboard
		await page.getByRole('link', { name: 'Dashboard' }).first().click();

		await expect(page.getByText('You, 10.0 km')).toBeVisible();

		// Switch to miles
		await changeUnitFromMyData(page, 'miles');
		await page.getByRole('link', { name: 'Dashboard' }).first().click();

		await expect(page.getByText('You, 6.2 miles')).toBeVisible();
	});

	test('should handle multiple log entries with unit switching', async ({ page }) => {
		// Add first entry in km
		await page.getByRole('link', { name: 'Logs' }).first().click();
		await chooseFirstEntryUnit(page, 'km');
		await page.getByLabel('Date').fill('2026-01-20');
		await page.getByLabel('Distance (km)').fill('5');
		await page.getByLabel('Note').fill('Morning walk');
		await page.getByRole('button', { name: 'Add Entry' }).click();

		// Switch to miles
		await changeUnitFromMyData(page, 'miles');
		await page.getByRole('link', { name: 'Logs' }).first().click();

		// Add second entry in miles
		await page.getByLabel('Date').fill('2026-01-21');
		await page.getByLabel('Distance (miles)').fill('3');
		await page.getByLabel('Note').fill('Evening run');
		await page.getByRole('button', { name: 'Add Entry' }).click();

		// Verify both entries show in miles
		await expect(page.getByText('3.00 miles')).toBeVisible();
		await expect(page.getByText(/3\.11 miles/)).toBeVisible(); // 5 km ≈ 3.11 miles

		// Switch back to km
		await changeUnitFromMyData(page, 'km');
		await page.getByRole('link', { name: 'Logs' }).first().click();

		// Verify both entries show in km
		await expect(page.getByText('5.00 km')).toBeVisible();
		await expect(page.getByText(/4\.83 km/)).toBeVisible(); // 3 miles ≈ 4.83 km

		// Go to Dashboard and verify total
		await page.getByRole('link', { name: 'Dashboard' }).first().click();

		// Total should be ~9.83 km (5 + 4.83)
		await expect(page.getByText('9.8 km', { exact: true })).toBeVisible();
	});

	test('should show correct unit in dashboard stats after switching', async ({ page }) => {
		// Add entry
		await page.getByRole('link', { name: 'Logs' }).first().click();
		await chooseFirstEntryUnit(page, 'km');
		await page.getByLabel('Date').fill(new Date().toISOString().split('T')[0]);
		await page.getByLabel('Distance (km)').fill('100');
		await page.getByRole('button', { name: 'Add Entry' }).click();

		// Go to Dashboard
		await page.getByRole('link', { name: 'Dashboard' }).first().click();

		// Verify initial km display
		await expect(page.getByText('Total Distance').first()).toBeVisible();
		await expect(page.getByText('100.0 km', { exact: true })).toBeVisible();

		// Switch to miles
		await changeUnitFromMyData(page, 'miles');
		await page.getByRole('link', { name: 'Dashboard' }).first().click();

		// Verify all stats updated to miles
		await page.getByRole('link', { name: 'Dashboard' }).first().click();
		await expect(page.getByText('62.1 miles', { exact: true })).toBeVisible();
	});

	test('should maintain unit selection when navigating between tabs', async ({ page }) => {
		// Go to Log Journey tab
		await page.getByRole('link', { name: 'Logs' }).first().click();
		await chooseFirstEntryUnit(page, 'miles');
		await expect(page.getByLabel('Distance (miles)')).toBeVisible();

		// Go back to Dashboard
		await page.getByRole('link', { name: 'Dashboard' }).first().click();

		// Go to Log Journey again
		await page.getByRole('link', { name: 'Logs' }).first().click();

		// Should still be miles
		await expect(page.getByLabel('Distance (miles)')).toBeVisible();

		// Switch to km
		await changeUnitFromMyData(page, 'km');

		// Navigate between tabs
		await page.getByRole('link', { name: 'Dashboard' }).first().click();
		await page.getByRole('link', { name: 'Logs' }).first().click();

		// Should be km
		await expect(page.getByLabel('Distance (km)')).toBeVisible();
	});
});
