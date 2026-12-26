import type { FrodoPace, Milestone } from '../data';

export type Point = readonly [x: number, y: number];

/** The map is drawn on a square canvas of this many units, roughly one unit per mile. */
export const MAP_SIZE = 900;

/**
 * Where each milestone (by id) sits on the map. `via` lists bends in the road on the way there
 * from the previous milestone. Positions were placed by hand on `assets/middle-earth.svg`, so they
 * belong to that drawing. Places it does not show are approximate.
 */
// prettier-ignore
export const MILESTONE_POSITIONS: Record<number, { at: Point; via?: Point[] }> = {
	1: { at: [33, 181] }, // Bag End
	2: { at: [39, 180] }, // The Green Dragon
	3: { at: [45, 181] }, // Edge of Farmer Maggot's Field
	4: { at: [51, 184] }, // Three-Farthing Stone
	5: { at: [64, 191] }, // Woody End
	6: { at: [79, 190] }, // Bucklebury Ferry
	7: { at: [119, 207], via: [[97, 192]] }, // Tom Bombadil's House
	8: { at: [137, 204] }, // Barrow-downs
	9: { at: [154, 189] }, // Bree
	10: { at: [188, 171] }, // Midgewater Marshes
	11: { at: [230, 176], via: [[208, 168]] }, // Weathertop
	12: { at: [338, 165], via: [[262, 184], [300, 170]] }, // The Last Bridge
	13: { at: [380, 164] }, // The Stone Trolls
	14: { at: [418, 177], via: [[400, 174]] }, // Ford of Bruinen
	15: { at: [432, 167] }, // Rivendell
	16: { at: [394, 288], via: [[424, 196], [408, 240]] }, // Hollin Ridge
	17: { at: [428, 306] }, // Redhorn Pass
	18: { at: [408, 328] }, // Moria (West Gate)
	19: { at: [426, 331] }, // Moria (Durin's Bridge)
	20: { at: [441, 328] }, // Dimrill Dale
	21: { at: [505, 374], via: [[457, 350], [472, 368]] }, // Lothlórien
	22: { at: [522, 381] }, // The Great River
	23: { at: [617, 483], via: [[527, 402], [565, 429], [589, 440], [580, 465], [592, 477], [611, 471]] }, // The Brown Lands
	24: { at: [617, 592], via: [[601, 500], [617, 520], [619, 540], [611, 570]] }, // The Argonath
	25: { at: [631, 625], via: [[622, 608]] }, // Falls of Rauros
	26: { at: [656, 592] }, // Emyn Muil
	27: { at: [712, 612], via: [[686, 598]] }, // The Dead Marshes
	28: { at: [757, 622], via: [[738, 612]] }, // The Black Gate
	29: { at: [727, 714], via: [[738, 632], [736, 680]] }, // Henneth Annûn
	30: { at: [737, 740] }, // The Cross-roads
	31: { at: [749, 738] }, // Minas Morgul
	32: { at: [757, 736] }, // Cirith Ungol Stairs
	33: { at: [764, 733] }, // Shelob's Lair
	34: { at: [771, 729] }, // Tower of Cirith Ungol
	35: { at: [787, 664], via: [[784, 700]] }, // The Isenmouthe
	36: { at: [827, 697], via: [[808, 666], [824, 676]] } // Mount Doom
};

interface Leg {
	startKm: number;
	endKm: number;
	points: Point[];
	/** Distance along the leg, in map units, at each entry of `points`. */
	lengths: number[];
}

export type Route = Leg[];

const SAMPLES_PER_CURVE = 8;

const mix = (a: Point, b: Point, t: number): Point => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t
];

/** Point on a centripetal Catmull-Rom curve from p1 to p2, which bends smoothly without loops. */
function curvePoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
	const knot = (a: Point, b: Point): number =>
		Math.max(1e-6, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
	const t1 = knot(p0, p1);
	const t2 = t1 + knot(p1, p2);
	const t3 = t2 + knot(p2, p3);
	const u = t1 + (t2 - t1) * t;

	const a1 = mix(p0, p1, u / t1);
	const a2 = mix(p1, p2, (u - t1) / (t2 - t1));
	const a3 = mix(p2, p3, (u - t2) / (t3 - t2));
	const b1 = mix(a1, a2, u / t2);
	const b2 = mix(a2, a3, (u - t1) / (t3 - t1));
	return mix(b1, b2, (u - t1) / (t2 - t1));
}

export function buildRoute(milestones: Pick<Milestone, 'id' | 'distance'>[]): Route {
	const controls: Point[] = [];
	const milestoneIndex: number[] = [];
	for (const { id } of milestones) {
		const position = MILESTONE_POSITIONS[id];
		if (!position) throw new Error(`Milestone ${id} has no position on the map`);
		controls.push(...(position.via ?? []), position.at);
		milestoneIndex.push(controls.length - 1);
	}

	return milestones.slice(1).map((milestone, i) => {
		const points: Point[] = [controls[milestoneIndex[i]]];
		for (let c = milestoneIndex[i]; c < milestoneIndex[i + 1]; c++) {
			const from = controls[c];
			const to = controls[c + 1];
			const before = controls[c - 1] ?? mix(from, to, -1);
			const after = controls[c + 2] ?? mix(from, to, 2);
			for (let s = 1; s < SAMPLES_PER_CURVE; s++) {
				points.push(curvePoint(before, from, to, after, s / SAMPLES_PER_CURVE));
			}
			points.push(to);
		}

		const lengths = [0];
		for (let p = 1; p < points.length; p++) {
			const [a, b] = [points[p - 1], points[p]];
			lengths.push(lengths[p - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
		}
		return { startKm: milestones[i].distance, endKm: milestone.distance, points, lengths };
	});
}

/** The route walked after `km`, ending exactly at the current position. */
export function walkedPoints(route: Route, km: number): Point[] {
	const walked: Point[] = [route[0].points[0]];
	for (const leg of route) {
		if (km >= leg.endKm) {
			walked.push(...leg.points.slice(1));
			continue;
		}
		const fraction = Math.max(0, (km - leg.startKm) / (leg.endKm - leg.startKm));
		const target = fraction * leg.lengths[leg.lengths.length - 1];
		const next = leg.lengths.findIndex((length) => length > target);
		walked.push(...leg.points.slice(1, next));
		const segment = leg.lengths[next] - leg.lengths[next - 1];
		walked.push(
			mix(leg.points[next - 1], leg.points[next], (target - leg.lengths[next - 1]) / segment)
		);
		break;
	}
	return walked;
}

export function positionAt(route: Route, km: number): Point {
	const walked = walkedPoints(route, km);
	return walked[walked.length - 1];
}

/** Whole days between two YYYY-MM-DD dates; negative if `date` is before `startDate`. */
export function daysBetween(startDate: string, date: string): number {
	const midnight = (day: string): number => Date.parse(`${day}T00:00:00Z`);
	return Math.floor((midnight(date) - midnight(startDate)) / (24 * 60 * 60 * 1000));
}

/** How far Frodo had walked, in km, `day` days after leaving Bag End. */
export function frodoDistanceOn(day: number, pace: FrodoPace[]): number {
	const next = pace.findIndex((p) => p.day > day);
	if (next === -1) return pace[pace.length - 1].totalDistance;
	if (next === 0) return pace[0].totalDistance;
	const [from, to] = [pace[next - 1], pace[next]];
	const fraction = (day - from.day) / (to.day - from.day);
	return from.totalDistance + (to.totalDistance - from.totalDistance) * fraction;
}

/** The moment Frodo first reached `km`, in days (with a fraction) after leaving Bag End. */
export function frodoDayAt(km: number, pace: FrodoPace[]): number {
	const next = pace.findIndex((p) => p.totalDistance >= km);
	if (next === -1) return pace[pace.length - 1].day;
	if (next === 0) return pace[0].day;
	const [from, to] = [pace[next - 1], pace[next]];
	const fraction = (km - from.totalDistance) / (to.totalDistance - from.totalDistance);
	return from.day + (to.day - from.day) * fraction;
}

/** The day Frodo first reached `km`. */
export function frodoArrivalDay(km: number, pace: FrodoPace[]): number {
	return Math.round(frodoDayAt(km, pace));
}

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface LabelRequest {
	id: number;
	text: string;
	at: Point;
}

export interface PlacedLabel extends LabelRequest {
	x: number;
	y: number;
	anchor: 'start' | 'middle' | 'end';
	box: Box;
}

export const overlaps = (a: Box, b: Box): boolean =>
	a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * Places labels beside their points without overlaps, most important first. Labels that fit
 * nowhere are dropped. `unit` is the size of one screen pixel in map units. Labels never cover
 * `obstacles`, and cover something in `avoid` only when there is no free spot.
 */
export function placeLabels(
	requests: LabelRequest[],
	view: Box,
	unit: number,
	obstacles: Box[] = [],
	avoid: Box[] = []
): PlacedLabel[] {
	const height = 14 * unit;
	const gap = 9 * unit;
	const taken = [...obstacles];
	const placed: PlacedLabel[] = [];

	for (const request of requests) {
		const width = request.text.length * 6.6 * unit;
		const [x, y] = request.at;
		const options = [
			{ anchor: 'start', x: x + gap, y, left: x + gap },
			{ anchor: 'end', x: x - gap, y, left: x - gap - width },
			{ anchor: 'middle', x, y: y - gap - height / 2, left: x - width / 2 },
			{ anchor: 'middle', x, y: y + gap + height / 2, left: x - width / 2 }
		] as const;

		const free = options
			.map(({ anchor, x, y, left }) => {
				const box: Box = { x: left, y: y - height / 2, width, height };
				return { ...request, x, y, anchor, box };
			})
			.filter(
				({ box }) =>
					box.x >= view.x &&
					box.y >= view.y &&
					box.x + width <= view.x + view.width &&
					box.y + height <= view.y + view.height &&
					!taken.some((other) => overlaps(box, other))
			);
		const label = free.find(({ box }) => !avoid.some((other) => overlaps(box, other))) ?? free[0];
		if (!label) continue;
		taken.push(label.box);
		placed.push(label);
	}
	return placed;
}
