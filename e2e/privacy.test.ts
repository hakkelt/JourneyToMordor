import { expect, test } from '@playwright/test';

test('shows the contact address only on request', async ({ page }) => {
	await page.goto('/privacy');
	const button = page.getByRole('button', { name: 'Show email address' });
	await expect(button).toBeVisible();
	expect(await page.content()).not.toContain('@gmail.com');

	await button.click();
	await expect(page.locator('a[href^="mailto:"]')).toHaveText(/^\S+@gmail\.com$/);
});
