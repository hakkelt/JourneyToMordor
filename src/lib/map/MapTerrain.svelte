<script module lang="ts">
	import type { PlacedRegion } from './regions';
	import type { Point } from './route';

	/** Repeatable pseudo-random number in [-1, 1), so the map looks the same on every visit. */
	function jitter(seed: number): number {
		const value = Math.sin(seed * 127.1) * 43758.5453;
		return (value - Math.floor(value)) * 2 - 1;
	}

	interface Glyph {
		x: number;
		y: number;
		size: number;
	}

	/** Spreads glyphs along a line, `spread` units to either side of it. */
	function scatter(line: Point[], step: number, size: number, spread: number): Glyph[] {
		const glyphs: Glyph[] = [];
		for (let i = 1; i < line.length; i++) {
			const [[x1, y1], [x2, y2]] = [line[i - 1], line[i]];
			const count = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step));
			for (let n = 0; n < count; n++) {
				const seed = glyphs.length + x1 + y1;
				glyphs.push({
					x: x1 + ((x2 - x1) * n) / count + jitter(seed) * spread,
					y: y1 + ((y2 - y1) * n) / count + jitter(seed + 0.5) * spread * 0.6,
					size: size * (1 + jitter(seed + 0.25) * 0.25)
				});
			}
		}
		// Draw from north to south so that nearer glyphs overlap the ones behind.
		return glyphs.sort((a, b) => a.y - b.y);
	}

	// prettier-ignore
	const MOUNTAINS = [
		// Misty Mountains, White Mountains
		...scatter([[450, 14], [452, 90], [446, 200], [440, 300], [426, 400], [416, 520], [408, 556]], 11, 15, 8),
		...scatter([[300, 730], [380, 742], [470, 768], [570, 796], [680, 846]], 12, 15, 8),
		// The mountain walls of Mordor, on its north and west
		...scatter([[782, 684], [772, 740], [776, 800], [780, 884]], 11, 12, 4),
		...scatter([[778, 664], [820, 652], [892, 648]], 11, 12, 5)
	].sort((a, b) => a.y - b.y);

	// prettier-ignore
	const HILLS = [
		...scatter([[226, 92], [240, 78], [246, 60]], 10, 7, 4),
		...scatter([[128, 122], [146, 116]], 8, 6, 4),
		...scatter([[650, 578], [676, 584], [690, 598]], 9, 9, 8)
	];

	// prettier-ignore
	const TREES = [
		// Old Forest, Trollshaws, Lothlórien, Fangorn, Mirkwood, Ithilien
		...scatter([[110, 112], [116, 122], [122, 124]], 4, 6, 3),
		...scatter([[338, 70], [390, 66]], 7, 7, 7),
		...scatter([[506, 306], [544, 312]], 4, 8, 10),
		...scatter([[446, 476], [462, 540]], 4, 9, 14),
		...scatter([[630, 60], [650, 170], [640, 270], [634, 350]], 2.5, 10, 38),
		...scatter([[728, 700], [728, 800]], 9, 6, 7)
	].sort((a, b) => a.y - b.y);

	const MARSH = [
		...scatter([[176, 84] as Point, [202, 84] as Point], 7, 6, 5),
		...scatter([[700, 632] as Point, [732, 650] as Point], 6, 7, 9)
	];

	const RIVERS = [
		'M96 0 C108 50 102 80 106 106 S84 220 60 262 S20 330 0 344', // Brandywine
		'M334 0 C322 50 316 80 312 100 S306 200 276 262 S190 380 130 430 S40 520 0 540', // Hoarwell
		'M436 74 C404 92 398 110 372 160 S316 230 288 244', // Bruinen
		'M462 276 C490 292 520 316 545 334', // Silverlode
		'M520 0 C500 70 514 180 528 240 S540 320 558 352 S572 396 596 422 S586 480 594 500 S628 540 632 560 S642 590 640 606 S664 700 690 748 S708 830 690 900' // Anduin
	];
</script>

<script lang="ts">
	interface Props {
		/** Size of one screen pixel in map units. */
		unit: number;
		regions: PlacedRegion[];
	}
	let { unit, regions }: Props = $props();
</script>

<g class="terrain" aria-hidden="true">
	<path class="mordor" d="M782 660 L900 646 V900 H782 Q768 780 782 660Z" />
	{#each RIVERS as river (river)}
		<path class="river" d={river} stroke-width={Math.min(3, 5 * unit)} />
	{/each}
	<ellipse class="lake" cx="637" cy="584" rx="6" ry="16" />

	{#each MARSH as { x, y, size } (`${x},${y}`)}
		<path
			class="marsh"
			d="M{x - size / 2} {y}h{size}M{x} {y}v{-size / 2}M{x} {y}l{size / 3} {-size / 3}"
		/>
	{/each}
	{#each HILLS as { x, y, size } (`${x},${y}`)}
		<path class="hill" d="M{x - size} {y}q{size} {-size * 1.3} {size * 2} 0" />
	{/each}
	{#each TREES as { x, y, size } (`${x},${y}`)}
		<path class="trunk" d="M{x} {y}v{-size * 0.6}" />
		<circle class="tree" cx={x} cy={y - size * 0.8} r={size * 0.45} />
	{/each}
	{#each MOUNTAINS as { x, y, size } (`${x},${y}`)}
		<path class="mountain" d="M{x - size * 0.6} {y}L{x} {y - size}L{x + size * 0.6} {y}" />
		<path class="shade" d="M{x} {y - size}L{x + size * 0.6} {y}H{x + size * 0.1}Z" />
	{/each}

	<!-- Mount Doom -->
	<path class="volcano" d="M822 774 L834 748 L843 748 L856 774Z" />
	<path class="lava" d="M834 748 h9 l-3 6 l2 8 l-5 -7Z" />

	{#each regions as { name, at, fontSize } (name)}
		<text class="region" x={at[0]} y={at[1]} font-size={fontSize}>{name}</text>
	{/each}

	<!-- Compass -->
	<g class="compass" transform="translate(110 760)">
		<circle r="34" />
		<path d="M0 -46 L7 0 L0 46 L-7 0Z M-46 0 L0 -7 L46 0 L0 7Z" />
		<text y="-54" font-size="22">N</text>
	</g>
</g>

<style>
	path,
	circle {
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.mordor {
		fill: var(--map-mordor);
	}
	.river,
	.lake {
		fill: none;
		stroke: var(--map-water);
	}
	.lake {
		fill: var(--map-water);
	}
	.mountain,
	.volcano {
		fill: var(--map-land);
		stroke: var(--map-ink);
		stroke-width: 1;
	}
	.shade {
		fill: var(--map-ink);
		opacity: 0.45;
	}
	.hill,
	.marsh,
	.trunk {
		fill: none;
		stroke: var(--map-ink);
		stroke-width: 0.9;
		opacity: 0.7;
	}
	.tree {
		fill: var(--map-tree);
		stroke: var(--map-ink);
		stroke-width: 0.5;
	}
	.volcano {
		fill: var(--map-ink);
	}
	.lava {
		fill: #dc2626;
	}
	.region,
	.compass text {
		fill: var(--map-region);
		font-family: var(--font-serif);
		text-anchor: middle;
	}
	.region {
		font-weight: 700;
		letter-spacing: 0.08em;
		paint-order: stroke;
		stroke: var(--map-land);
		stroke-width: 0.2em;
	}
	.compass circle {
		fill: none;
		stroke: var(--map-ink);
		opacity: 0.6;
	}
	.compass path {
		fill: var(--map-ink);
		opacity: 0.6;
	}
</style>
