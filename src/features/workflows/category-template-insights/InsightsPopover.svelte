<script lang="ts">
	import { dateLocale } from "@lib/i18n";
	import { t as tr } from "@lib/i18n";
	import CategoryIcon from "@lib/components/CategoryIcon.svelte";
	import type { BudgetMove } from "@lib/actual/budget-moves";
	import { fmtMoney } from "@lib/format/currency";
	import { getCategoryName, progressState } from "./data";
	import { openSchedule } from "./schedule-actions";
	import ScheduleItem from "./ScheduleItem.svelte";
	import type { CategoryInsight, ProgressInfo } from "./types";

	const {
		entry,
		progress,
		moves = [],
		onClose,
	}: {
		entry: CategoryInsight;
		progress: ProgressInfo;
		/** This month's logged moves in or out of this category. */
		moves?: BudgetMove[];
		onClose: () => void;
	} = $props();

	const ratio = $derived(
		progress.denominator && progress.denominator > 0
			? (progress.numerator ?? 0) / progress.denominator
			: 0,
	);
	const ratioPct = $derived(Math.round(ratio * 100));
	const hasGoal = $derived(!!progress.denominator && progress.denominator > 0);
	const remaining = $derived(Math.max(0, (progress.denominator ?? 0) - (progress.numerator ?? 0)));
	const state = $derived(progressState(entry, ratio));

	// Limits store their period as an adverb ("monthly").
	function periodUnit(period: string): string {
		const units: Record<string, string> = {
			daily: "day",
			weekly: "week",
			monthly: "month",
			yearly: "year",
		};
		return units[period] ?? period;
	}

	function pluralize(n: number, unit: string): string {
		return n === 1 ? unit : `${unit}s`;
	}

	function fmtMonth(month: string): string {
		const [y, m] = month.split("-").map(Number);
		if (!y || !m) {
			return month;
		}
		return new Date(y, m - 1, 1).toLocaleDateString(dateLocale(), {
			month: "short",
			year: "numeric",
		});
	}

	function percentCategoryLabel(category: string): string {
		if (category === "all income" || category === "available funds") {
			return category;
		}
		return getCategoryName(category) ?? category;
	}

	// One priority for every template is shown once, by the heading, instead of on each row.
	const sharedPriority = $derived.by(() => {
		const set = new Set(entry.directives.map((d) => d.priority ?? null));
		return set.size === 1 ? [...set][0] : undefined;
	});

	function openScheduleModal(schedId: string) {
		onClose();
		openSchedule(schedId);
	}

	// F is only a shortcut when there's no doubt which schedule it means.
	const onlySched = $derived(
		entry.linkedSchedules.length === 1 ? entry.linkedSchedules[0].schedule : undefined,
	);

	function onKeydown(e: KeyboardEvent) {
		if (e.key === "Escape") {
			onClose();
			return;
		}
		if ((e.key === "f" || e.key === "F") && onlySched) {
			const t = e.target as HTMLElement;
			if (t?.tagName === "INPUT" || t?.tagName === "TEXTAREA" || t?.isContentEditable) {
				return;
			}
			if (e.ctrlKey || e.metaKey || e.altKey) {
				return;
			}
			e.preventDefault();
			openScheduleModal(onlySched.id);
		}
	}
</script>

<svelte:window onkeydown={onKeydown} />

<div class="pop" data-state={state}>
	<div class="pop__head">
		<CategoryIcon id={entry.id} />
		<span class="pop__title">{entry.name}</span>
		{#if hasGoal}
			<span class="pop__pct abt-privacy-number">{ratioPct}%</span>
		{/if}
	</div>

	{#if hasGoal}
		<div class="pop__hero">
			<span class="pop__funded abt-privacy-number">{fmtMoney(progress.numerator ?? 0)}</span>
			<span class="pop__of">
				{tr("of")} <span class="abt-privacy-number">{fmtMoney(progress.denominator ?? 0)}</span>
				{progress.isLongGoal ? "goal" : tr("this month")}
				<span class="pop__sep">&middot;</span>
				{#if remaining > 0}
					<span class="abt-privacy-number">{fmtMoney(remaining)}</span> {tr("to go")}
				{:else}
					{tr("funded")}
				{/if}
			</span>
		</div>
		<div class="pop__bar">
			<div class="pop__fill" style:width="{Math.min(100, ratio * 100)}%"></div>
		</div>
	{/if}

	<div class="pop__section abt-label">
		<span>{entry.directives.length === 1 ? tr("Automation") : tr("Automations")}</span>
		{#if sharedPriority != null}
			<span class="pop__prio">{tr("Priority {sharedPriority}", { sharedPriority })}</span>
		{/if}
	</div>
	<ul class="pop__list">
		{#each entry.directives as d, i (i)}
			{@const link =
				d.type === "schedule" ? entry.linkedSchedules.find((ls) => ls.directive === d) : null}
			<li>
				<div class="pop__item">
					{#if d.type === "schedule" && link}
						<ScheduleItem {link} fallbackName={d.name} />
					{:else}
						<span class="pop__dot"></span>
						<div class="pop__body pop__text">
							{#if d.type === "schedule"}
								<span class="pop__missing"
									>{tr('Schedule "{name}" not found', { name: d.name })}</span
								>
							{:else if d.type === "simple"}
								<span class="abt-privacy-number">
									{#if d.limit}
										{tr("Up to {n1}", { n1: fmtMoney(Math.round(d.limit.amount * 100)) })}
									{:else if d.monthly != null}
										{tr("{n1} a month", { n1: fmtMoney(Math.round(d.monthly * 100)) })}
									{:else}
										{tr("Simple automation")}
									{/if}
								</span>
							{:else if d.type === "average"}
								{tr("Average of the last {numMonths} months", { numMonths: d.numMonths })}
							{:else if d.type === "periodic"}
								<span class="abt-privacy-number">
									{tr("{n1} every {amount} {n2}", {
										n1: fmtMoney(Math.round(d.amount * 100)),
										amount: d.period.amount,
										n2: tr(pluralize(d.period.amount, d.period.period)),
									})}{#if d.limit}{tr(", up to {n1}", {
											n1: fmtMoney(Math.round(d.limit * 100)),
										})}{/if}
								</span>
							{:else if d.type === "by"}
								<span class="abt-privacy-number">
									{tr("Save {n1} by {n2}", {
										n1: fmtMoney(Math.round(d.amount * 100)),
										n2: fmtMonth(d.month),
									})}{#if d.annual}{tr(", repeating yearly")}{:else if d.repeat}{tr(
											", every {repeat} {n1}",
											{ repeat: d.repeat, n1: pluralize(d.repeat, "month") },
										)}{/if}{#if d.from}{tr(", spending from {n1}", { n1: fmtMonth(d.from) })}{/if}
								</span>
							{:else if d.type === "spend"}
								<span class="abt-privacy-number">
									{tr("Save {n1} by {n2}, spending from {n3}", {
										n1: fmtMoney(Math.round(d.amount * 100)),
										n2: fmtMonth(d.month),
										n3: fmtMonth(d.from),
									})}
								</span>
							{:else if d.type === "percentage"}
								{tr("{percent}% of {n1}", {
									percent: d.percent,
									n1: percentCategoryLabel(d.category),
								})}{#if d.previous}{tr(", last month")}{/if}
							{:else if d.type === "copy"}
								{tr("Same as {lookBack} {n1} ago", {
									lookBack: d.lookBack,
									n1: tr(pluralize(d.lookBack, "month")),
								})}{#if d.limit}{tr(", up to")}
									<span class="abt-privacy-number">{fmtMoney(Math.round(d.limit * 100))}</span>{/if}
							{:else if d.type === "remainder"}
								{tr("Share of what's left (weight {weight})", {
									weight: d.weight,
								})}{#if d.limit}{tr(", up to")}
									<span class="abt-privacy-number">{fmtMoney(Math.round(d.limit * 100))}</span>{/if}
							{:else if d.type === "limit"}
								<span class="abt-privacy-number">
									{tr("Balance capped at {n1}", {
										n1: fmtMoney(Math.round(d.amount * 100)),
									})}{#if d.period !== "monthly"}
										a {periodUnit(d.period)}{/if}{#if d.hold}{tr(
											", keeping anything above it",
										)}{/if}
								</span>
							{:else if d.type === "refill"}
								{tr("Refill to the limit each period")}
							{:else if d.type === "goal"}
								<span class="abt-privacy-number">
									{tr("Reach a balance of {n1}", { n1: fmtMoney(Math.round(d.amount * 100)) })}
								</span>
							{:else}
								{JSON.stringify(d as unknown)}
							{/if}
						</div>
					{/if}
					{#if d.priority != null && sharedPriority === undefined}
						<span class="pop__prio" title={tr("Priority")}>#{d.priority}</span>
					{/if}
				</div>
			</li>
		{/each}
	</ul>

	{#if moves.length}
		<div class="pop__section abt-label"><span>{tr("Moved this month")}</span></div>
		<ul class="pop__list">
			{#each moves as move, i (i)}
				{@const out = move.fromId === entry.id}
				<li class="pop__item pop__move">
					<div class="pop__body">
						<span class="abt-privacy-number" class:pop__out={out}
							>{fmtMoney(out ? -move.amount : move.amount, { sign: true })}</span
						>
						<span class="pop__text"
							>{out ? `to ${move.to}` : tr("from {from}", { from: move.from })}</span
						>
					</div>
					<span class="pop__prio">{move.day}</span>
				</li>
			{/each}
		</ul>
	{/if}

	{#if onlySched}
		<div class="pop__hint">
			<kbd class="pop__kbd">F</kbd>
			<span>{tr("Edit {n1}", { n1: onlySched.name || "schedule" })}</span>
		</div>
	{/if}
</div>

<style>
	.pop {
		--pop-tone: var(--abt-accent);
		width: max-content;
		min-width: 320px;
		max-width: 440px;
		padding: var(--abt-space-4);
		font-size: var(--abt-text-base);
	}

	/* Matches the row's bar. */
	.pop[data-state="near"] {
		--pop-tone: var(--color-warningText);
	}

	.pop:is([data-state="full"], [data-state="paid"]) {
		--pop-tone: var(--color-noticeTextLight);
	}

	.pop__head {
		display: flex;
		align-items: center;
		gap: var(--abt-space-3);
	}

	.pop__title {
		min-width: 0;
		overflow: hidden;
		font-size: var(--abt-text-md);
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.pop__pct {
		margin-left: auto;
		padding: 1px var(--abt-space-3);
		border-radius: var(--abt-radius-pill);
		background: color-mix(in srgb, var(--pop-tone) 16%, transparent);
		color: var(--pop-tone);
		font-size: var(--abt-text-sm);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.pop__hero {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: var(--abt-space-3);
		margin-top: var(--abt-space-3);
	}

	.pop__funded {
		font-size: var(--abt-text-xl);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.pop__of {
		color: var(--abt-muted);
		font-variant-numeric: tabular-nums;
	}

	.pop__sep {
		margin-inline: var(--abt-space-2);
		color: var(--abt-subtle);
		font-weight: 700;
	}

	.pop__bar {
		height: 4px;
		margin-top: var(--abt-space-3);
		overflow: hidden;
		border-radius: var(--abt-radius-pill);
		background: var(--abt-fill);
	}

	.pop__fill {
		height: 100%;
		border-radius: inherit;
		background: var(--pop-tone);
	}

	.pop__section {
		display: flex;
		justify-content: space-between;
		margin: var(--abt-space-5) 0 var(--abt-space-3);
	}

	.pop__list {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.pop__item {
		display: flex;
		align-items: baseline;
		gap: var(--abt-space-3);
		padding: var(--abt-space-3) var(--abt-space-4);
		border-radius: var(--abt-radius-sm);
		background: var(--abt-ink-1);
	}

	.pop__dot {
		flex-shrink: 0;
		width: 6px;
		height: 6px;
		border-radius: var(--abt-radius-pill);
		background: var(--abt-subtle);
		/* Centred on the first line's text. */
		transform: translateY(-1px);
	}

	.pop__body {
		flex: 1;
		min-width: 0;
	}

	.pop__text {
		color: var(--abt-muted);
	}

	.pop__missing {
		color: var(--color-errorText);
	}

	.pop__prio {
		flex-shrink: 0;
		color: var(--abt-subtle);
		font-size: var(--abt-text-sm);
		font-variant-numeric: tabular-nums;
	}

	.pop__move .pop__body {
		display: flex;
		align-items: baseline;
		gap: var(--abt-space-3);
		font-variant-numeric: tabular-nums;
	}

	.pop__out {
		color: var(--color-warningText);
	}

	.pop__hint {
		display: flex;
		align-items: center;
		gap: var(--abt-space-3);
		margin-top: var(--abt-space-3);
		padding-top: var(--abt-space-3);
		border-top: 1px solid var(--abt-line);
		color: var(--abt-soft);
		font-size: var(--abt-text-sm);
	}

	.pop__kbd {
		min-width: 16px;
		padding: 0 var(--abt-space-2);
		border: 1px solid var(--abt-ink-4);
		border-bottom-width: 2px;
		border-radius: var(--abt-radius-sm);
		background: var(--abt-ink-2);
		color: var(--abt-muted);
		font: inherit;
		font-size: var(--abt-text-xs);
		font-weight: 600;
		text-align: center;
	}
</style>
