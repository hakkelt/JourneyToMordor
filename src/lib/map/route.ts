import type { FrodoPace, Milestone } from '../data';

export type Point = readonly [x: number, y: number];

/** The map is drawn on a square canvas of this many units, roughly one unit per mile. */
export const MAP_SIZE = 900;

/**
 * Where each milestone (by id) sits on the map. `via` lists bends in the road on the way there
 * from the previous milestone. Positions are approximate and were placed by hand for this app.
 */
export const MILESTONE_POSITIONS: Record<number, { at: Point; via?: Point[] }> = {
	1: { at: [70, 92] }, // Bag End
	2: { at: [73, 94] }, // The Green Dragon
	3: { at: [75, 97] }, // Edge of Farmer Maggot's Field
	4: { at: [78, 99] }, // Three-Farthing Stone
	5: { at: [90, 106] }, // Woody End
	6: { at: [104, 104] }, // Bucklebury Ferry
	7: { at: [120, 113], via: [[113, 104]] }, // Tom Bombadil's House
	8: { at: [133, 112] }, // Barrow-downs
	9: { at: [160, 98], via: [[146, 102]] }, // Bree
	10: { at: [188, 90] }, // Midgewater Marshes
	11: { at: [236, 96], via: [[212, 86]] }, // Weathertop
	// prettier-ignore
	12: { at: [312, 100], via: [[260, 118], [288, 112]] }, // The Last Bridge
	13: { at: [352, 84], via: [[335, 88]] }, // The Stone Trolls
	// prettier-ignore
	14: { at: [402, 94], via: [[380, 82]] }, // Ford of Bruinen
	15: { at: [424, 78] }, // Rivendell
	// prettier-ignore
	16: { at: [402, 212], via: [[424, 120], [408, 165]] }, // Hollin Ridge
	17: { at: [432, 246] }, // Redhorn Pass
	18: { at: [412, 274] }, // Moria (West Gate)
	19: { at: [446, 279] }, // Moria (Durin's Bridge)
	20: { at: [462, 274] }, // Dimrill Dale
	21: { at: [530, 318], via: [[490, 294]] }, // Lothlórien
	22: { at: [558, 352] }, // The Great River
	// prettier-ignore
	23: { at: [604, 462], via: [[570, 390], [596, 422]] }, // The Brown Lands
	// prettier-ignore
	24: { at: [632, 560], via: [[594, 500], [616, 534]] }, // The Argonath
	25: { at: [640, 606] }, // Falls of Rauros
	26: { at: [676, 600] }, // Emyn Muil
	27: { at: [712, 640], via: [[696, 614]] }, // The Dead Marshes
	28: { at: [762, 666] }, // The Black Gate
	// prettier-ignore
	29: { at: [736, 752], via: [[746, 692], [738, 722]] }, // Henneth Annûn
	30: { at: [742, 826] }, // The Cross-roads
	31: { at: [762, 828] }, // Minas Morgul
	32: { at: [771, 822] }, // Cirith Ungol Stairs
	33: { at: [778, 816] }, // Shelob's Lair
	34: { at: [787, 811] }, // Tower of Cirith Ungol
	35: { at: [800, 706], via: [[794, 760]] }, // The Isenmouthe
	// prettier-ignore
	36: { at: [838, 766], via: [[824, 720], [834, 744]] } // Mount Doom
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

/** The day Frodo first reached `km`. */
export function frodoArrivalDay(km: number, pace: FrodoPace[]): number {
	const next = pace.findIndex((p) => p.totalDistance >= km);
	if (next === -1) return pace[pace.length - 1].day;
	if (next === 0) return pace[0].day;
	const [from, to] = [pace[next - 1], pace[next]];
	const fraction = (km - from.totalDistance) / (to.totalDistance - from.totalDistance);
	return Math.round(from.day + (to.day - from.day) * fraction);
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
