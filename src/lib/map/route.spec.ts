import { describe, expect, it } from 'vitest';
import { FRODO_JOURNEY, LOCATIONS } from '../data';
import {
	MAP_SIZE,
	MILESTONE_POSITIONS,
	buildRoute,
	daysBetween,
	frodoArrivalDay,
	frodoDistanceOn,
	placeLabels,
	positionAt,
	walkedPoints
} from './route';

const route = buildRoute(LOCATIONS);
const end = LOCATIONS[LOCATIONS.length - 1];

describe('route', () => {
	it('passes through every milestone at its distance', () => {
		for (const { id, distance } of LOCATIONS) {
			const [x, y] = positionAt(route, distance);
			expect(x).toBeCloseTo(MILESTONE_POSITIONS[id].at[0]);
			expect(y).toBeCloseTo(MILESTONE_POSITIONS[id].at[1]);
		}
	});

	it('stays on the map and moves without jumps', () => {
		let previous = positionAt(route, 0);
		for (let km = 0; km <= end.distance; km += 1) {
			const [x, y] = positionAt(route, km);
			expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
			expect(Math.max(x, y)).toBeLessThanOrEqual(MAP_SIZE);
			expect(Math.hypot(x - previous[0], y - previous[1])).toBeLessThan(5);
			previous = [x, y];
		}
	});

	it('stays at the ends outside the range of the journey', () => {
		expect(positionAt(route, -5)).toEqual(MILESTONE_POSITIONS[1].at);
		expect(positionAt(route, end.distance + 500)).toEqual(MILESTONE_POSITIONS[end.id].at);
	});

	it('grows the walked path with distance', () => {
		expect(walkedPoints(route, 500).length).toBeGreaterThan(walkedPoints(route, 50).length);
	});

	it('rejects milestones without a position', () => {
		expect(() => buildRoute([{ id: 999, distance: 0 }])).toThrow('999');
	});
});

describe('daysBetween', () => {
	it.each([
		['2026-01-15', '2026-01-15', 0],
		['2026-01-15', '2026-01-24', 9],
		['2026-01-15', '2026-02-15', 31],
		['2026-01-15', '2026-01-10', -5],
		['2024-02-28', '2024-03-01', 2],
		['2025-12-30', '2026-01-15', 16]
	])('from %s to %s is %i days', (start, date, days) => {
		expect(daysBetween(start, date)).toBe(days);
	});
});

describe("Frodo's pace", () => {
	it('matches the recorded days', () => {
		for (const { day, totalDistance } of FRODO_JOURNEY) {
			expect(frodoDistanceOn(day, FRODO_JOURNEY)).toBeCloseTo(totalDistance);
		}
	});

	it('rests in Rivendell and stops at Mount Doom', () => {
		expect(frodoDistanceOn(60, FRODO_JOURNEY)).toBe(frodoDistanceOn(28, FRODO_JOURNEY));
		expect(frodoDistanceOn(1000, FRODO_JOURNEY)).toBeCloseTo(end.distance);
	});

	it('gives the day a place was first reached, not when he left it', () => {
		const rivendell = LOCATIONS.find((m) => m.name === 'Rivendell');
		expect(frodoArrivalDay(rivendell?.distance ?? 0, FRODO_JOURNEY)).toBe(28);
		expect(frodoArrivalDay(0, FRODO_JOURNEY)).toBe(0);
		expect(frodoArrivalDay(end.distance, FRODO_JOURNEY)).toBe(185);
	});
});

describe('placeLabels', () => {
	const view = { x: 0, y: 0, width: 400, height: 400 };

	it('moves a label to the other side when it would leave the map', () => {
		const [label] = placeLabels([{ id: 1, text: 'Mount Doom', at: [390, 200] }], view, 1);
		expect(label.anchor).toBe('end');
	});

	it('covers an avoided spot only when there is no other place', () => {
		const request = { id: 1, text: 'Moria', at: [200, 200] as const };
		const right = { x: 205, y: 195, width: 20, height: 10 };
		expect(placeLabels([request], view, 1, [], [right])[0].anchor).toBe('end');
		expect(placeLabels([request], view, 1, [], [view])[0].anchor).toBe('start');
	});

	it('drops the less important label when nothing fits', () => {
		const at = [200, 200] as const;
		const requests = Array.from({ length: 9 }, (_, id) => ({ id, text: 'Same place', at }));
		const placed = placeLabels(requests, view, 1);
		expect(placed.map((label) => label.id)).toEqual([0, 1, 2, 3]);
	});
});
