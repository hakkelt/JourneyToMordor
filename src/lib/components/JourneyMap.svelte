<script lang="ts">
	import type { LogEntry } from '#lib/storage.ts';
	import { getStartDate } from '#lib/storage.ts';
	import { FRODO_JOURNEY, LOCATIONS } from '#lib/data.ts';
	import { formatDistance, type DistanceUnit } from '#lib/units.ts';
	import { frodoDayOn, type PaceSettings } from '#lib/pace.ts';
	import mapImage from '#lib/assets/middle-earth.svg';
	import {
		MAP_SIZE,
		MILESTONE_POSITIONS,
		buildRoute,
		daysBetween,
		frodoArrivalDay,
		frodoDistanceOn,
		placeLabels,
		positionAt,
		walkedPoints,
		type Box,
		type Point
	} from '#lib/map/route.ts';

	interface Props {
		logs: LogEntry[];
		unit?: DistanceUnit;
		pace?: PaceSettings;
		onPaceChange: (pace: Omit<PaceSettings, 'updatedAt'>) => void;
	}
	let { logs, unit = 'km', pace, onPaceChange }: Props = $props();

	const route = buildRoute(LOCATIONS);
	const journeyEnd = LOCATIONS[LOCATIONS.length - 1];
	const toPolyline = (points: Point[]): string => points.map((p) => p.join(',')).join(' ');
	const fullRoute = toPolyline(walkedPoints(route, journeyEnd.distance));

	const NEARBY_SIZE = 320;
	const HIT_RADIUS_PX = 22;

	let mapWidth = $state(0);
	let zoomed = $state(false);
	let selectedByUser = $state<number | null>(null);
	let hovered = $state<number | null>(null);

	// Where you both are
	let totalKm = $derived(logs.reduce((sum, log) => sum + log.distance, 0));
	const today = (): string => new Date().toISOString().split('T')[0];
	let day = $derived(Math.max(0, daysBetween(getStartDate(logs), today())));
	let comparing = $derived(pace?.compare ?? true);
	let frodoDay = $derived(frodoDayOn(today(), getStartDate(logs), pace?.restart));
	let frodoKm = $derived(frodoDistanceOn(frodoDay, FRODO_JOURNEY));
	let sideBySide = $derived(Math.abs(totalKm - frodoKm) < 0.05);
	let you = $derived(positionAt(route, totalKm));
	let frodo = $derived(positionAt(route, frodoKm));
	let walked = $derived(toPolyline(walkedPoints(route, totalKm)));

	const lastReached = (km: number): (typeof LOCATIONS)[number] =>
		LOCATIONS.findLast((m) => m.distance <= km) ?? LOCATIONS[0];

	let comparison = $derived.by(() => {
		const gap = totalKm - frodoKm;
		const frodoPlace = lastReached(frodoKm).name;
		if (totalKm >= journeyEnd.distance)
			return 'You have reached Mount Doom. The Ring is destroyed!';
		if (!comparing) return `Day ${day}: you last passed ${lastReached(totalKm).name}.`;
		if (sideBySide) return `Day ${day}: you and Frodo are side by side at ${frodoPlace}.`;
		const distance = `${formatDistance(Math.abs(gap), unit)} ${unit}`;
		return `Day ${day}: you are ${distance} ${gap > 0 ? 'ahead of' : 'behind'} Frodo, who last passed ${frodoPlace}.`;
	});

	// View
	let view = $derived.by((): Box => {
		if (!zoomed) return { x: 0, y: 0, width: MAP_SIZE, height: MAP_SIZE };
		const clamp = (center: number): number =>
			Math.min(MAP_SIZE - NEARBY_SIZE, Math.max(0, center - NEARBY_SIZE / 2));
		return { x: clamp(you[0]), y: clamp(you[1]), width: NEARBY_SIZE, height: NEARBY_SIZE };
	});
	/** Size of one screen pixel in map units, so markers and text keep their size when zoomed. */
	let px = $derived(view.width / (mapWidth || 800));

	// When the two of you are close together, move the markers apart so both stay visible.
	let markers = $derived.by(() => {
		if (!comparing) return { you, frodo: null };
		const distance = Math.hypot(you[0] - frodo[0], you[1] - frodo[1]);
		const shift = Math.max(0, 22 * px - distance) / 2;
		return {
			you: [you[0], you[1] - shift] as Point,
			frodo: [frodo[0], frodo[1] + shift] as Point
		};
	});

	// Selected milestone
	let nextIndex = $derived.by(() => {
		const index = LOCATIONS.findIndex((m) => m.distance > totalKm);
		return index === -1 ? LOCATIONS.length - 1 : index;
	});
	let selectedIndex = $derived(selectedByUser ?? nextIndex);
	let selected = $derived(LOCATIONS[selectedIndex]);

	// The drawing already names the main places, so label only the ones being looked at.
	let labels = $derived.by(() => {
		const indexes = [...new Set([hovered, selectedIndex])].filter((index) => index !== null);
		const requests = indexes.map((index) => {
			const { id, name } = LOCATIONS[index];
			return { id, text: name, at: MILESTONE_POSITIONS[id].at };
		});

		const around = ([x, y]: Point, radius: number): Box => ({
			x: x - radius * px,
			y: y - radius * px,
			width: 2 * radius * px,
			height: 2 * radius * px
		});
		return placeLabels(
			requests,
			view,
			px,
			[markers.you, markers.frodo].filter((at) => at !== null).map((at) => around(at, 10)),
			LOCATIONS.map((m) => around(MILESTONE_POSITIONS[m.id].at, 3))
		);
	});

	function milestoneNear(event: MouseEvent): number | null {
		const svg = event.currentTarget as SVGSVGElement;
		const bounds = svg.getBoundingClientRect();
		const x = view.x + ((event.clientX - bounds.left) / bounds.width) * view.width;
		const y = view.y + ((event.clientY - bounds.top) / bounds.height) * view.height;

		let nearest: number | null = null;
		let nearestDistance = HIT_RADIUS_PX * px;
		LOCATIONS.forEach((milestone, index) => {
			const [mx, my] = MILESTONE_POSITIONS[milestone.id].at;
			const distance = Math.hypot(mx - x, my - y);
			if (distance < nearestDistance) {
				nearest = index;
				nearestDistance = distance;
			}
		});
		return nearest;
	}

	const buttonClass =
		'rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-500 dark:bg-slate-600 dark:text-slate-200 dark:hover:bg-slate-500';
</script>

<section
	aria-labelledby="journey-map-title"
	class="journey-map rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-600 dark:bg-slate-700"
>
	<div class="mb-3 flex flex-wrap items-center justify-between gap-3">
		<h3 id="journey-map-title" class="font-serif text-3xl text-slate-800 dark:text-slate-100">
			{comparing ? 'You and Frodo' : 'Your Journey'}
		</h3>
		<button type="button" class={buttonClass} onclick={() => (zoomed = !zoomed)}>
			{zoomed ? 'Show whole journey' : 'Zoom to me'}
		</button>
	</div>

	<p class="mb-3 text-slate-700 dark:text-slate-200" data-testid="map-comparison">{comparison}</p>

	<div class="overflow-hidden rounded-md" bind:clientWidth={mapWidth}>
		<!-- Picking a place with the pointer is a shortcut for the Previous/Next buttons below. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
		<svg
			viewBox="{view.x} {view.y} {view.width} {view.height}"
			role="img"
			aria-label="Map of the road from Bag End to Mount Doom. {comparison}"
			class={['isolate block aspect-square w-full', hovered !== null && 'cursor-pointer']}
			onclick={(event) => (selectedByUser = milestoneNear(event) ?? selectedByUser)}
			onpointermove={(event) => (hovered = milestoneNear(event))}
			onpointerleave={() => (hovered = null)}
		>
			<rect class="land" width={MAP_SIZE} height={MAP_SIZE} />
			<image class="drawing" href={mapImage} width={MAP_SIZE} height={MAP_SIZE} />

			<polyline class="halo" points={fullRoute} stroke-width={6 * px} />
			<polyline
				class="road"
				points={fullRoute}
				stroke-width={2 * px}
				stroke-dasharray="{5 * px} {4 * px}"
			/>
			<polyline class="walked" points={walked} stroke-width={4 * px} data-testid="map-walked" />

			{#each LOCATIONS as milestone, index (milestone.id)}
				<circle
					class={['stop', milestone.distance <= totalKm && 'reached']}
					cx={MILESTONE_POSITIONS[milestone.id].at[0]}
					cy={MILESTONE_POSITIONS[milestone.id].at[1]}
					r={(index === selectedIndex ? 5.5 : 3) * px}
					stroke-width={(index === selectedIndex ? 2.5 : 1.25) * px}
				/>
			{/each}

			{#each labels as label (label.id)}
				<text
					class="label"
					x={label.x}
					y={label.y}
					text-anchor={label.anchor}
					font-size={14 * px}
					font-weight="700"
					stroke-width={5 * px}>{label.text}</text
				>
			{/each}

			{#if markers.frodo}
				<g data-testid="map-frodo" transform="translate({markers.frodo.join(' ')}) scale({px})">
					<path class="marker frodo" d="M0 -9.5 L9.5 0 L0 9.5 L-9.5 0Z" />
				</g>
			{/if}
			<g data-testid="map-you" transform="translate({markers.you.join(' ')}) scale({px})">
				<circle class="marker you" r="8.5" />
			</g>
		</svg>
	</div>

	<p class="mt-1 text-right text-xs text-slate-500 dark:text-slate-300">
		Map:
		<a
			class="underline"
			href="https://github.com/k1tesurfen/mapome"
			target="_blank"
			rel="noopener noreferrer">mapome by k1tesurfen</a
		>,
		<a
			class="underline"
			href="https://creativecommons.org/licenses/by-sa/4.0/"
			target="_blank"
			rel="noopener noreferrer">CC BY-SA 4.0</a
		>, cropped and recoloured
	</p>

	<ul class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
		<li class="flex items-center gap-2">
			<svg class="h-4 w-4" viewBox="-11 -11 22 22" aria-hidden="true">
				<circle class="marker you" r="8.5" />
			</svg>
			You, {formatDistance(totalKm, unit)}
			{unit}
		</li>
		{#if comparing}
			<li class="flex items-center gap-2">
				<svg class="h-4 w-4" viewBox="-11 -11 22 22" aria-hidden="true">
					<path class="marker frodo" d="M0 -9.5 L9.5 0 L0 9.5 L-9.5 0Z" />
				</svg>
				Frodo on day {Math.floor(frodoDay)}, {formatDistance(frodoKm, unit)}
				{unit}
			</li>
		{/if}
	</ul>

	<div
		class="mt-4 flex items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-600"
	>
		<button
			type="button"
			class={buttonClass}
			aria-label="Previous place"
			disabled={selectedIndex === 0}
			onclick={() => (selectedByUser = selectedIndex - 1)}>←</button
		>
		<div class="text-center" aria-live="polite" data-testid="map-place">
			<p class="font-bold text-slate-800 dark:text-slate-100">{selected.name}</p>
			<p class="text-sm text-slate-600 dark:text-slate-300">
				{formatDistance(selected.distance, unit)}
				{unit} from Bag End ·
				{selected.distance <= totalKm
					? 'reached'
					: `${formatDistance(selected.distance - totalKm, unit)} ${unit} to go`}
				{#if comparing}· Frodo: day {frodoArrivalDay(selected.distance, FRODO_JOURNEY)}{/if}
			</p>
		</div>
		<button
			type="button"
			class={buttonClass}
			aria-label="Next place"
			disabled={selectedIndex === LOCATIONS.length - 1}
			onclick={() => (selectedByUser = selectedIndex + 1)}>→</button
		>
	</div>

	<div
		class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm text-slate-700 dark:border-slate-600 dark:text-slate-200"
	>
		<label class="flex cursor-pointer items-center gap-2">
			<input
				type="checkbox"
				class="h-4 w-4 accent-ring-600"
				checked={comparing}
				onchange={(event) =>
					onPaceChange({ compare: event.currentTarget.checked, restart: pace?.restart })}
			/>
			Compare my pace with Frodo's
		</label>
		{#if comparing}
			<div class="flex flex-wrap items-center gap-3">
				{#if pace?.restart}
					<span>
						Frodo was moved to {formatDistance(pace.restart.distance, unit)}
						{unit} on {pace.restart.date}.
					</span>
					<button type="button" class={buttonClass} onclick={() => onPaceChange({ compare: true })}>
						Undo
					</button>
				{/if}
				{#if !sideBySide && totalKm < journeyEnd.distance}
					<button
						type="button"
						class={buttonClass}
						title="Frodo moves to where you are and walks on from there at his own pace"
						onclick={() =>
							onPaceChange({ compare: true, restart: { date: today(), distance: totalKm } })}
					>
						Move Frodo to me
					</button>
				{/if}
			</div>
		{/if}
	</div>
</section>

<style>
	.journey-map {
		--map-land: #f3e8cf;
		--map-label: #2a1f16;
		--map-you: #b45309;
		--map-frodo: #1f62a8;
	}
	:global(.dark) .journey-map {
		--map-land: #2a241c;
		--map-label: #f5f1ea;
		--map-you: #d97706;
		--map-frodo: #3987c5;
	}
	.land {
		fill: var(--map-land);
	}
	/* Tints the black and white drawing: only its ink shows on the land colour. */
	.drawing {
		mix-blend-mode: multiply;
		opacity: 0.45;
	}
	:global(.dark) .drawing {
		filter: invert(1);
		mix-blend-mode: screen;
		opacity: 0.38;
	}
	.halo,
	.road,
	.walked {
		fill: none;
		stroke-linejoin: round;
	}
	.halo {
		stroke: var(--map-land);
		opacity: 0.85;
	}
	.road {
		stroke: var(--map-label);
	}
	.walked {
		stroke: var(--map-you);
		stroke-linecap: round;
	}
	.stop {
		fill: var(--map-land);
		stroke: var(--map-label);
	}
	.stop.reached {
		fill: var(--map-you);
	}
	.label {
		fill: var(--map-label);
		stroke: var(--map-land);
		dominant-baseline: central;
		paint-order: stroke;
		stroke-linejoin: round;
	}
	.marker {
		stroke: #fff;
		stroke-width: 2;
	}
	.marker.you {
		fill: var(--map-you, #b45309);
	}
	.marker.frodo {
		fill: var(--map-frodo, #1f62a8);
	}
</style>
