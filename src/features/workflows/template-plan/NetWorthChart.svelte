<script lang="ts">
	import { t as tr, dateLocale } from "@lib/i18n";
	import { area, curveMonotoneX, line as d3line, scaleLinear, scalePoint } from "d3";
	import { fmtMoney } from "@lib/format/currency";
	import type { NetWorthPoint } from "./state.svelte";

	let { points }: { points: NetWorthPoint[] } = $props();

	const H = 90;
	const LABEL_H = 16;
	const PAD = 8;
	let w = $state(0);
	let hovered = $state<number | null>(null);

	const x = $derived(
		scalePoint<string>()
			.domain(points.map((p) => p.monthKey))
			.range([PAD, Math.max(w - PAD, PAD + 1)]),
	);
	const lo = $derived(Math.min(0, ...points.map((p) => p.value)));
	const hi = $derived(Math.max(1, ...points.map((p) => p.value)));
	const y = $derived(
		scaleLinear()
			.domain([lo, hi])
			.range([H - 4, 4])
			.nice(),
	);
	const px = (p: NetWorthPoint) => x(p.monthKey) ?? 0;
	const linePath = $derived(
		d3line<NetWorthPoint>()
			.x(px)
			.y((p) => y(p.value))
			.curve(curveMonotoneX)(points) ?? "",
	);
	const areaPath = $derived(
		area<NetWorthPoint>()
			.x(px)
			.y0(y(0))
			.y1((p) => y(p.value))
			.curve(curveMonotoneX)(points) ?? "",
	);
	const shown = $derived(points[hovered ?? points.length - 1]);
	const change = $derived(points.length > 1 ? points.at(-1)!.value - points[0].value : 0);

	function label(key: string): string {
		const [yr, m] = key.split("-").map(Number);
		return new Date(yr, m - 1, 1).toLocaleString(dateLocale(), { month: "short" });
	}
</script>

<div class="abt-nw__head abt-privacy-number">
	<strong>{fmtMoney(shown.value)}</strong>
	<span>{label(shown.monthKey)}</span>
</div>
<div bind:clientWidth={w} role="img" aria-label={tr("Net worth")}>
	{#if w > 0}
		<svg
			role="presentation"
			width={w}
			height={H + LABEL_H}
			style="display:block;overflow:visible"
			onmouseleave={() => (hovered = null)}
		>
			<line x1="0" x2={w} y1={y(0)} y2={y(0)} stroke="var(--abt-ink-5)" stroke-dasharray="2 3" />
			<path d={areaPath} fill="var(--abt-data)" opacity="0.14" />
			<path
				d={linePath}
				fill="none"
				stroke="var(--abt-data)"
				stroke-width="2"
				stroke-linecap="round"
			/>
			{#each points as p, i (p.monthKey)}
				<g role="presentation" onmouseenter={() => (hovered = i)}>
					<rect
						x={px(p) - w / points.length / 2}
						y="0"
						width={w / points.length}
						height={H + LABEL_H}
						fill="transparent"
					/>
					<circle
						cx={px(p)}
						cy={y(p.value)}
						r={hovered === i || (hovered === null && i === points.length - 1) ? 4 : 2.5}
						fill="var(--abt-data)"
					/>
					<text x={px(p)} y={H + 12} text-anchor="middle" class="abt-nw__month"
						>{label(p.monthKey)}</text
					>
				</g>
			{/each}
		</svg>
	{/if}
</div>
<p class="abt-nw__note abt-privacy-number">
	{tr("Change over the period")}: {fmtMoney(change, { sign: true })}
</p>

<style>
	.abt-nw__head {
		display: flex;
		align-items: baseline;
		gap: var(--abt-space-3);
		margin-bottom: var(--abt-space-2);
		font-variant-numeric: tabular-nums;
	}
	.abt-nw__head strong {
		font-size: var(--abt-text-lg, 1.1em);
	}
	.abt-nw__head span,
	.abt-nw__month,
	.abt-nw__note {
		font-size: var(--abt-text-xs);
		color: var(--abt-muted);
	}
	.abt-nw__month {
		fill: var(--abt-muted);
	}
	.abt-nw__note {
		margin: var(--abt-space-2) 0 0;
	}
</style>
