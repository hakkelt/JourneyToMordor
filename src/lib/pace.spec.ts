import { describe, expect, it } from 'vitest';
import { FRODO_JOURNEY } from './data';
import { frodoDistanceOn } from './map/route';
import { frodoDayOn, newerPace, normalizePace } from './pace';

const frodoKm = (day: number): number => frodoDistanceOn(day, FRODO_JOURNEY);

describe('frodoDayOn', () => {
	it('counts from the first walk by default', () => {
		expect(frodoDayOn('2026-01-21', '2026-01-15')).toBe(6);
		expect(frodoDayOn('2026-01-10', '2026-01-15')).toBe(0);
	});

	it.each([0, 100, 700, 1900, 2800])('puts Frodo at %i km on the day he was moved there', (km) => {
		const restart = { date: '2026-06-01', distance: km };
		expect(frodoKm(frodoDayOn('2026-06-01', '2026-01-01', restart))).toBeCloseTo(km);
	});

	it('lets Frodo walk on at his own pace after he was moved', () => {
		const restart = { date: '2026-06-01', distance: 100 };
		const moved = frodoDayOn('2026-06-01', '2026-01-01', restart);
		const later = frodoDayOn('2026-06-04', '2026-01-01', restart);
		expect(later - moved).toBeCloseTo(3);
		expect(frodoKm(later)).toBeGreaterThan(100);
	});
});

describe('normalizePace', () => {
	it('keeps valid settings and drops unknown fields', () => {
		const pace = { compare: true, updatedAt: 5, restart: { date: '2026-06-01', distance: 10 } };
		expect(normalizePace({ ...pace, extra: 1 })).toEqual(pace);
	});

	it.each([undefined, null, 'x', {}, { compare: 'yes', updatedAt: 1 }, { compare: true }])(
		'rejects %j',
		(input) => expect(normalizePace(input)).toBeUndefined()
	);

	it.each([null, {}, { date: 'x', distance: 1 }, { date: '2026-06-01', distance: -1 }])(
		'ignores the unusable restart %j',
		(restart) =>
			expect(normalizePace({ compare: false, updatedAt: 1, restart })).toEqual({
				compare: false,
				updatedAt: 1
			})
	);
});

describe('newerPace', () => {
	const older = { compare: true, updatedAt: 1 };
	const newer = { compare: false, updatedAt: 2 };
	it('picks the latest change, whichever side it is on', () => {
		expect(newerPace(older, newer)).toBe(newer);
		expect(newerPace(newer, older)).toBe(newer);
		expect(newerPace(undefined, older)).toBe(older);
		expect(newerPace()).toBeUndefined();
	});
});
