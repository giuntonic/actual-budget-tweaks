<script lang="ts">
	import { t as tr } from "@lib/i18n";
	import { dateLocale } from "@lib/i18n";
	import { scaleBand, scaleLinear, line as d3line } from "d3";
	import { fmtMoney } from "@lib/format/currency";
	import type { MonthTrend } from "./state.svelte";

	let { trend }: { trend: MonthTrend[] } = $props();

	const H = 90;
	const LABEL_H = 16;
	let w = $state(0);
	let hovered = $state<number | null>(null);

	const months = $derived(trend.filter((m) => m.income > 0 || m.spent > 0));
	const net = $derived(months.map((m) => m.income - m.spent));
	const max = $derived(Math.max(1, ...months.flatMap((m) => [m.income, m.spent])));
	const x = $derived(
		scaleBand<string>()
			.domain(months.map((m) => m.monthKey))
			.range([0, Math.max(w, 1)])
			.paddingInner(0.25),
	);
	const y = $derived(scaleLinear().domain([0, max]).range([H, 0]));
	// Cumulative net runs on its own scale so it stays readable beside the bars.
	const running = $derived(net.reduce<number[]>((acc, n) => [...acc, (acc.at(-1) ?? 0) + n], []));
	const yNet = $derived(
		scaleLinear()
			.domain([Math.min(0, ...running), Math.max(1, ...running)])
			.range([H, 0]),
	);
	const path = $derived(
		d3line<number>()
			.x((_, i) => (x(months[i].monthKey) ?? 0) + x.bandwidth() / 2)
			.y((v) => yNet(v))(running) ?? "",
	);

	function label(key: string): string {
		const [yr, m] = key.split("-").map(Number);
		return new Date(yr, m - 1, 1).toLocaleString(dateLocale(), { month: "short" });
	}
</script>

<div class="abt-cf-legend" aria-hidden="true">
	<span><i style="background:var(--abt-data)"></i>{tr("Income")}</span>
	<span><i style="background:var(--abt-ink-4)"></i>{tr("Expenses")}</span>
	<span><i class="abt-cf-line"></i>{tr("Accumulated balance")}</span>
</div>
<div
	bind:clientWidth={w}
	class="abt-cf"
	role="img"
	aria-label={tr("Income and expenses per month")}
>
	{#if w > 0 && months.length > 0}
		<svg
			role="presentation"
			width={w}
			height={H + LABEL_H}
			style="display:block;overflow:visible"
			onmouseleave={() => (hovered = null)}
		>
			{#each months as m, i (m.monthKey)}
				{@const bx = x(m.monthKey) ?? 0}
				{@const bw = x.bandwidth() / 2}
				<g role="presentation" onmouseenter={() => (hovered = i)}>
					<rect
						x={bx}
						y={y(m.income)}
						width={bw}
						height={H - y(m.income)}
						rx="2"
						fill="var(--abt-data)"
						opacity={hovered === null || hovered === i ? 1 : 0.45}
					/>
					<rect
						x={bx + bw}
						y={y(m.spent)}
						width={bw}
						height={H - y(m.spent)}
						rx="2"
						fill="var(--abt-ink-4)"
						opacity={hovered === null || hovered === i ? 1 : 0.45}
					/>
					<text x={bx + bw} y={H + 12} text-anchor="middle" class="abt-cf__month"
						>{label(m.monthKey)}</text
					>
				</g>
			{/each}
			<path
				d={path}
				fill="none"
				stroke="var(--abt-ink-2)"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
		<p class="abt-cf__readout abt-privacy-number">
			{#if hovered !== null}
				{label(months[hovered].monthKey)}: {fmtMoney(months[hovered].income)} − {fmtMoney(
					months[hovered].spent,
				)} = {fmtMoney(net[hovered], { sign: true })}
			{:else}
				{tr("Net over the period")}: {fmtMoney(running.at(-1) ?? 0, { sign: true })}
			{/if}
		</p>
	{/if}
</div>

<style>
	.abt-cf-legend {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abt-space-4);
		margin-bottom: var(--abt-space-3);
		font-size: var(--abt-text-xs);
		color: var(--abt-muted);
	}
	.abt-cf-legend span {
		display: inline-flex;
		align-items: center;
		gap: var(--abt-space-2);
	}
	.abt-cf-legend i {
		width: 8px;
		height: 8px;
		border-radius: 2px;
	}
	.abt-cf-legend .abt-cf-line {
		height: 2px;
		width: 12px;
		background: var(--abt-ink-2);
	}
	.abt-cf {
		width: 100%;
	}
	.abt-cf__month {
		font-size: var(--abt-text-xs);
		fill: var(--abt-muted);
	}
	.abt-cf__readout {
		margin: var(--abt-space-2) 0 0;
		font-size: var(--abt-text-xs);
		color: var(--abt-muted);
		font-variant-numeric: tabular-nums;
	}
</style>
