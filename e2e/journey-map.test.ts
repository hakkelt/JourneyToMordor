import { expect, test, type Page } from '@playwright/test';

const isoDaysAgo = (days: number): string =>
	new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

async function openDashboard(page: Page, distance: number, daysAgo: number) {
	await page.addInitScript(
		([date, km]) => {
			const logs = [{ id: 1, date, distance: km }];
			localStorage.setItem('mordor_storage_mode_v1', 'local');
			localStorage.setItem(
				'mordor_tracker_v1',
				JSON.stringify({ logs, unit: 'km', deletedLogIds: [] })
			);
		},
		[isoDaysAgo(daysAgo), distance] as const
	);
	await page.goto('/');
}

test.describe('Journey map', () => {
	test('compares you with Frodo on the same day', async ({ page }) => {
		await openDashboard(page, 100, 6);
		// Frodo reached Bree (135 miles) on day 6.
		await expect(page.getByTestId('map-comparison')).toHaveText(
			'Day 6: you are 117.3 km behind Frodo, who last passed Bree (Prancing Pony).'
		);
		await expect(page.getByTestId('map-you')).toBeVisible();
		await expect(page.getByTestId('map-frodo')).toBeVisible();

		const drawing = await page.locator('.journey-map image').getAttribute('href');
		const response = await page.request.get(new URL(drawing ?? '', page.url()).href);
		expect(response.headers()['content-type']).toContain('image/svg+xml');
	});

	test('celebrates reaching Mount Doom', async ({ page }) => {
		await openDashboard(page, 3000, 6);
		await expect(page.getByTestId('map-comparison')).toContainText('The Ring is destroyed!');
	});

	test('steps through places and zooms', async ({ page }) => {
		await openDashboard(page, 100, 6);
		const place = page.getByTestId('map-place');
		await expect(place).toContainText("Tom Bombadil's House");
		await page.getByRole('button', { name: 'Next place' }).click();
		await expect(place).toContainText('Barrow-downs');

		await page.getByRole('button', { name: 'Zoom to me' }).click();
		await expect(page.getByRole('button', { name: 'Show whole journey' })).toBeVisible();
	});

	test('contacts no other server in local mode and violates no security policy', async ({
		page
	}) => {
		const external: string[] = [];
		const violations: string[] = [];
		page.on('request', (request) => {
			const url = new URL(request.url());
			if (url.protocol.startsWith('http') && url.hostname !== 'localhost') external.push(url.href);
		});
		page.on('console', (message) => {
			if (message.text().includes('Content Security Policy')) violations.push(message.text());
		});

		await openDashboard(page, 100, 6);
		await expect(page.getByTestId('map-comparison')).toBeVisible();
		await page.waitForLoadState('networkidle');

		await expect(
			page.locator('meta[http-equiv="content-security-policy" i]').first()
		).toBeAttached();
		expect(external).toEqual([]);
		expect(violations).toEqual([]);
	});
});
