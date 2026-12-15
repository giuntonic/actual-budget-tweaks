<script lang="ts">
	import { t as tr } from "@lib/i18n";
	import { fmtMoney } from "@lib/format/currency";
	import type { CategorySpendRow } from "./state.svelte";

	let { rows }: { rows: CategorySpendRow[] } = $props();

	const SHOWN = 6;
	const top = $derived(
		[...rows]
			.sort((a, b) => Math.max(b.budgeted, b.spent) - Math.max(a.budgeted, a.spent))
			.slice(0, SHOWN),
	);
	const max = $derived(Math.max(1, ...top.map((r) => Math.max(r.budgeted, r.spent))));
</script>

<div class="abt-bva">
	<div class="abt-bva__legend" aria-hidden="true">
		<span><i class="abt-bva__swatch-budget"></i>{tr("Budgeted")}</span>
		<span><i class="abt-bva__swatch-spent"></i>{tr("Spent")}</span>
	</div>
	{#each top as r (r.id)}
		{@const over = r.spent > r.budgeted}
		<div class="abt-bva__row">
			<div class="abt-bva__head">
				<span class="abt-bva__name">{r.name}</span>
				<span class="abt-privacy-number" data-over={over || undefined}>
					{fmtMoney(r.spent)} / {fmtMoney(r.budgeted)}
				</span>
			</div>
			<div class="abt-bva__track" title="{fmtMoney(r.spent)} / {fmtMoney(r.budgeted)}">
				<div class="abt-bva__budget" style:width="{(r.budgeted / max) * 100}%"></div>
				<div
					class="abt-bva__spent"
					data-over={over || undefined}
					style:width="{(r.spent / max) * 100}%"
				></div>
			</div>
		</div>
	{/each}
</div>

<style>
	.abt-bva {
		display: grid;
		gap: var(--abt-space-3);
	}
	.abt-bva__legend {
		display: flex;
		gap: var(--abt-space-4);
		font-size: var(--abt-text-xs);
		color: var(--abt-muted);
	}
	.abt-bva__legend span {
		display: inline-flex;
		align-items: center;
		gap: var(--abt-space-2);
	}
	.abt-bva__legend i {
		width: 8px;
		height: 8px;
		border-radius: 2px;
	}
	.abt-bva__swatch-budget {
		background: var(--abt-ink-5);
	}
	.abt-bva__swatch-spent {
		background: var(--abt-data);
	}
	.abt-bva__head {
		display: flex;
		justify-content: space-between;
		gap: var(--abt-space-3);
		font-size: var(--abt-text-xs);
		font-variant-numeric: tabular-nums;
	}
	.abt-bva__name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.abt-bva__head [data-over] {
		color: var(--color-errorText);
	}
	/* The budget is the track the spending fills, drawn as two overlaid bars. */
	.abt-bva__track {
		position: relative;
		height: 8px;
		margin-top: var(--abt-space-1);
	}
	.abt-bva__budget,
	.abt-bva__spent {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 3px;
	}
	.abt-bva__budget {
		background: var(--abt-ink-5);
	}
	.abt-bva__spent {
		background: var(--abt-data);
		height: 50%;
		top: 25%;
	}
	.abt-bva__spent[data-over] {
		background: var(--color-errorText);
	}
</style>
