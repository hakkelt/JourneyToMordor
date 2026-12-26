import { overlaps, type Box, type Point } from './route';

export interface PlacedRegion {
	name: string;
	at: Point;
	fontSize: number;
}

const REGIONS: { name: string; at: Point }[] = [
	{ name: 'The Shire', at: [80, 58] },
	{ name: 'Eriador', at: [226, 210] },
	{ name: 'Mirkwood', at: [642, 210] },
	{ name: 'Rohan', at: [480, 650] },
	{ name: 'Gondor', at: [590, 868] },
	{ name: 'Mordor', at: [850, 884] }
];

/** Region names that fit in the view without touching anything in `taken`. */
export function placeRegions(view: Box, unit: number, taken: Box[]): PlacedRegion[] {
	const fontSize = Math.min(26, 15 * unit);
	return REGIONS.map((region) => ({ ...region, fontSize })).filter(({ name, at: [x, y] }) => {
		const width = name.length * fontSize * 0.85;
		const box: Box = { x: x - width / 2, y: y - fontSize, width, height: fontSize * 1.2 };
		return (
			box.x >= view.x &&
			box.y >= view.y &&
			box.x + width <= view.x + view.width &&
			box.y + box.height <= view.y + view.height &&
			!taken.some((other) => overlaps(box, other))
		);
	});
}
