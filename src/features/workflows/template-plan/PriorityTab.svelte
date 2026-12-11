<script lang="ts">
	import { t as tr } from "@lib/i18n";
	import Badge from "@lib/components/panel/Badge.svelte";
	import Callout from "@lib/components/panel/Callout.svelte";
	import Row from "@lib/components/panel/Row.svelte";
	import Section from "@lib/components/panel/Section.svelte";
	import { fmtMoney } from "@lib/format/currency";
	import { setValue } from "@lib/store";
	import { priorityKey, priorityLabel } from "@lib/actual/templates/constants";
	import { statusFor, type SummaryTier } from "@lib/actual/templates/priority-plan";
	import { PRIO_COLLAPSE_STORAGE_KEY } from "./constants";
	import { statusBadge, statusTone } from "./status";
	import { templatePlanState } from "./state.svelte";
	import TabSkeleton from "./TabSkeleton.svelte";

	const data = $derived(templatePlanState.priorityData);

	function isTierCollapsed(tier: SummaryTier): boolean {
		const override = templatePlanState.prioCollapseOverrides[priorityKey(tier.priority)];
		if (override != null) {
			return override;
		}
		return tier.status === "full";
	}

	function setTierOpen(tier: SummaryTier, open: boolean): void {
		templatePlanState.prioCollapseOverrides[priorityKey(tier.priority)] = !open;
		setValue(PRIO_COLLAPSE_STORAGE_KEY, { ...templatePlanState.prioCollapseOverrides });
	}

	function allocatedVsRequested(allocatedCents: number, requestedCents: number): string {
		return allocatedCents === requestedCents
			? fmtMoney(requestedCents)
			: `${fmtMoney(allocatedCents)} / ${fmtMoney(requestedCents)}`;
	}

	function rowMeta(row: SummaryTier["rows"][number], tier: SummaryTier): string | null {
		const otherPriorities = row.priorities.filter((p) => p !== tier.priority && p != null);
		if (otherPriorities.length > 0) {
			return `also @ ${otherPriorities.join(", ")}`;
		}
		if (row.source === "goal-cell") {
			return "goal-cell estimate";
		}
		if (row.source === "goal-residual") {
			return "goal residual";
		}
		if (row.source === "parsed-amount") {
			return "parsed estimate";
		}
		if (row.templateCount > 1) {
			return `${row.templateCount} automations`;
		}
		return null;
	}
</script>

{#if !data}
	<TabSkeleton tab="priority" />
{:else if !data.ok}
	<div class="abt-tab-empty">{data.reason || tr("Unavailable")}</div>
{:else}
	<Section title={tr("Plan summary")}>
		<Row name={tr("Automation demand")} value={fmtMoney(data.totalRequestedCents ?? 0)} />
		<Row
			name={tr("Will allocate")}
			value={fmtMoney(data.totalAllocatedCents ?? 0)}
			tone={(data.totalAllocatedCents ?? 0) > 0 ? "positive" : "warning"}
		/>
		<Row
			name={tr("Gap remaining")}
			value={fmtMoney(data.gapCents ?? 0)}
			tone={(data.gapCents ?? 0) > 0 ? "warning" : "positive"}
		/>
		<Row
			name={tr("Budgetable funds")}
			value={fmtMoney(data.budgetableCents ?? 0)}
			tone={(data.budgetableCents ?? 0) < 0 ? "warning" : "positive"}
		/>

		{#if !data.tiers || data.tiers.length === 0}
			<Callout tone="positive">{tr("No categories have an automation.")}</Callout>
		{:else if data.watermark == null}
			<Callout tone="positive">
				{tr(
					data.tiers.length === 1
						? "All {length} tier funded by the overwrite plan."
						: "All {length} tiers funded by the overwrite plan.",
					{ length: data.tiers.length },
				)}
			</Callout>
		{:else}
			{@const watermarkTier = data.tiers.find((t) => t.priority === data.watermark)}
			{@const fundedThrough =
				data.highestFundedPriority != null
					? tr("Funded through priority {priority}. ", { priority: data.highestFundedPriority })
					: ""}
			{#if watermarkTier?.status === "partial"}
				<Callout tone="warning">
					{tr("{fundedThrough}{n1} partially allocated.", {
						fundedThrough,
						n1: priorityLabel(data.watermark),
					})}
				</Callout>
			{:else}
				<Callout tone="negative">
					{tr("{fundedThrough}{n1}+ unfunded.", {
						fundedThrough,
						n1: priorityLabel(data.watermark),
					})}
				</Callout>
			{/if}
		{/if}

		<Callout>
			{#if data.usedDryRun}
				{#if (data.fallbackCount ?? 0) > 0}
					{tr(
						data.fallbackCount === 1
							? "Assumes month-wide overwrite; {fallbackCount} category uses goal-cell estimates."
							: "Assumes month-wide overwrite; {fallbackCount} categories use goal-cell estimates.",
						{ fallbackCount: data.fallbackCount },
					)}
				{:else}
					{tr("Assumes month-wide overwrite with budget template.")}
				{/if}
			{:else}
				{tr("Estimate uses goal cells because dry-run data was unavailable.")}
			{/if}
		</Callout>
	</Section>

	{#if data.tiers && data.tiers.length > 0}
		{#each data.tiers as tier (priorityKey(tier.priority))}
			{@const badge = statusBadge(tier.status)}
			<Section
				title={priorityLabel(tier.priority)}
				open={!isTierCollapsed(tier)}
				onToggle={(open) => setTierOpen(tier, open)}
				count={tr(tier.rows.length === 1 ? "{length} category" : "{length} categories", {
					length: tier.rows.length,
				})}
			>
				{#snippet badges()}<Badge tone={badge.tone}>{tr(badge.label)}</Badge>{/snippet}
				{#snippet trailing()}{allocatedVsRequested(
						tier.allocatedCents,
						tier.requestedCents,
					)}{/snippet}
				{#each tier.rows as row (row.catId)}
					{@const status = statusFor(row.requestedCents, row.allocatedCents)}
					<Row
						name={row.catName}
						meta={rowMeta(row, tier)}
						value={allocatedVsRequested(row.allocatedCents, row.requestedCents)}
						tone={statusTone(status)}
						dim={status === "none" || tier.status === "none"}
						categoryId={row.catId}
					/>
				{/each}
			</Section>
		{/each}
	{/if}
{/if}
