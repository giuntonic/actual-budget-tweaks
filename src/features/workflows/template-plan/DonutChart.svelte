<script lang="ts">
	import { t as tr } from "@lib/i18n";
	import { arc, pie } from "d3";
	import { fmtMoney } from "@lib/format/currency";
	import type { CategorySpendRow } from "./state.svelte";

	let { rows }: { rows: CategorySpendRow[] } = $props();

	interface Slice {
		name: string;
		value: number;
		other?: boolean;
	}

	const SIZE = 132;
	const SHOWN = 6;
	const R = SIZE / 2;

	/** The biggest categories each get a slice; the rest are gathered into one. */
	const slices = $derived.by(() => {
		const sorted = rows.filter((r) => r.spent > 0).sort((a, b) => b.spent - a.spent);
		const top: Slice[] = sorted.slice(0, SHOWN).map((r) => ({ name: r.name, value: r.spent }));
		const rest = sorted.slice(SHOWN).reduce((sum, r) => sum + r.spent, 0);
		return rest > 0 ? [...top, { name: tr("Other"), value: rest, other: true }] : top;
	});
	const total = $derived(slices.reduce((sum, s) => sum + s.value, 0));
	const shapes = $derived(
		pie<(typeof slices)[number]>()
			.value((s) => s.value)
			.sort(null)
			.padAngle(0.02)(slices),
	);
	const path = arc<(typeof shapes)[number]>()
		.innerRadius(R * 0.62)
		.outerRadius(R)
		.cornerRadius(3);

	let hovered = $state<number | null>(null);
	const colour = (i: number, other?: boolean) =>
		other ? "var(--abt-ink-4)" : `var(--color-chartQual${(i % 9) + 1})`;
</script>

<div class="abt-donut">
	<svg
		width={SIZE}
		height={SIZE}
		viewBox="{-R} {-R} {SIZE} {SIZE}"
		role="img"
		aria-label={tr("Spending by category")}
	>
		{#each shapes as s, i (i)}
			<path
				d={path(s) ?? ""}
				fill={colour(i, s.data.other)}
				opacity={hovered === null || hovered === i ? 1 : 0.4}
				role="presentation"
				onmouseenter={() => (hovered = i)}
				onmouseleave={() => (hovered = null)}
			/>
		{/each}
		<text class="abt-donut__label abt-privacy-number" y="-2" text-anchor="middle">
			{fmtMoney(hovered === null ? total : shapes[hovered].data.value)}
		</text>
		<text class="abt-donut__sub" y="13" text-anchor="middle">
			{hovered === null
				? tr("spent")
				: `${Math.round((shapes[hovered].data.value / total) * 100)}%`}
		</text>
	</svg>
	<ul class="abt-donut__legend">
		{#each shapes as s, i (i)}
			<li
				onmouseenter={() => (hovered = i)}
				onmouseleave={() => (hovered = null)}
				data-dim={(hovered !== null && hovered !== i) || undefined}
			>
				<i style:background={colour(i, s.data.other)}></i>
				<span class="abt-donut__name">{s.data.name}</span>
				<span class="abt-privacy-number">{fmtMoney(s.data.value)}</span>
			</li>
		{/each}
	</ul>
</div>

<style>
	.abt-donut {
		display: flex;
		align-items: center;
		gap: var(--abt-space-4);
	}
	.abt-donut svg {
		flex-shrink: 0;
	}
	.abt-donut path {
		transition: opacity 0.12s;
	}
	.abt-donut__label {
		font-size: var(--abt-text-sm);
		font-weight: 600;
		fill: currentColor;
		font-variant-numeric: tabular-nums;
	}
	.abt-donut__sub {
		font-size: var(--abt-text-xs);
		fill: var(--abt-muted);
	}
	.abt-donut__legend {
		list-style: none;
		margin: 0;
		padding: 0;
		flex: 1;
		min-width: 0;
		display: grid;
		gap: var(--abt-space-1);
		font-size: var(--abt-text-xs);
	}
	.abt-donut__legend li {
		display: flex;
		align-items: center;
		gap: var(--abt-space-2);
		transition: opacity 0.12s;
	}
	.abt-donut__legend li[data-dim] {
		opacity: 0.45;
	}
	.abt-donut__legend i {
		width: 8px;
		height: 8px;
		border-radius: 2px;
		flex-shrink: 0;
	}
	.abt-donut__name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
