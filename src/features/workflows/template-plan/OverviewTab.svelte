<script lang="ts">
	import { dateLocale } from "@lib/i18n";
	import { t as tr } from "@lib/i18n";
	import { scrollLaidOutIntoView } from "@lib/dom/dom";
	import CategoryIcon from "@lib/components/CategoryIcon.svelte";
	import { categoryIconUrl, useCategoryIcons } from "@lib/category-icons.svelte";
	import { Check } from "@lucide/svelte";
	import Badge from "@lib/components/panel/Badge.svelte";
	import Row from "@lib/components/panel/Row.svelte";
	import Section from "@lib/components/panel/Section.svelte";
	import { fmtMoney } from "@lib/format/currency";
	import { addMonths, monthOf, parseMonth } from "@lib/format/months";
	import { formatDayMonth, loadDatePrefs } from "@lib/format/date-format.svelte";
	import { onMount } from "svelte";
	import { cardsInRow } from "@features/workflows/budget-summary-row/state.svelte";
	import { type LongGoalRow, templatePlanState } from "./state.svelte";
	import { flip } from "svelte/animate";
	import { fade, slide } from "svelte/transition";
	import { type CardId, TEMPLATES_BAR, cardLabel } from "./cards";
	import {
		groupMoves,
		heldForNextMonth,
		TO_BUDGET,
		netMoves,
		touchesToBudget,
		nextMonthGoalNeed,
		trendGap,
		usesGoalTemplates,
	} from "./overview";
	import NextMonth from "./NextMonth.svelte";
	import OverviewToolbar from "./OverviewToolbar.svelte";
	import TabSkeleton from "./TabSkeleton.svelte";
	import TrendChart from "./TrendChart.svelte";
	import DonutChart from "./DonutChart.svelte";
	import BudgetVsActual from "./BudgetVsActual.svelte";
	import CashFlowChart from "./CashFlowChart.svelte";
	import NetWorthChart from "./NetWorthChart.svelte";

	const data = $derived(templatePlanState.overviewData);
	const useGoalTemplates = $derived(!!data && usesGoalTemplates(data));
	const coverageTarget = $derived(
		data ? (useGoalTemplates ? data.nextMonthGoalTotal : data.recentAvgSpending) : null,
	);
	const loading = $derived(templatePlanState.overviewLoading);
	const shownCards = $derived(
		templatePlanState.cards.order.filter((id) => !templatePlanState.cards.hidden.includes(id)),
	);
	/** Cards the summary row shows, which this tab leaves out or trims so nothing shows twice. */
	const inRow = $derived(cardsInRow());
	const motion = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 220;
	// Cards only move while being arranged; a month change swaps them in place.
	const cardMotion = $derived(templatePlanState.customizingCards ? motion : 0);
	// The Reassigned card shows the biggest few changes; the rest, and the moves, open on request.
	const MOVES_SHOWN = 5;
	const TOP_UP_FLAG = 3;
	let allMoves = $state(false);
	// Most needed first, so the few shown are the ones that matter on a fresh month.
	const TARGETS_SHOWN = 4;
	let allTargets = $state(false);
	// Biggest first, so the cut keeps the ones worth covering.
	const OVERSPENT_SHOWN = 5;
	let allOverspent = $state(false);

	// While the card menu points at a card, it's outlined.
	const spot = (id: string) => ({
		"data-spot": templatePlanState.highlightCard === id ? "" : undefined,
	});

	// Also as the order changes, so a card being moved doesn't scroll out from under the menu.
	$effect(() => {
		const lit = templatePlanState.highlightCard;
		void templatePlanState.cards.order;
		if (lit) {
			// Right away, to where it lands: the slide's transform is left out.
			const slot = document.querySelector<HTMLElement>(`.abt-card-slot[data-card="${lit}"]`);
			if (slot) {
				scrollLaidOutIntoView(slot, motion ? "smooth" : "auto");
			}
		}
	});
	// Close to the whole budget reads as neither good nor bad, so it isn't green.
	const NEAR_LIMIT = 90;

	function triggerRefresh() {
		if (!loading) {
			templatePlanState.onTabChange?.("overview");
		}
	}

	/** Actual's notes write the day as "November 08"; anything else is shown as written. */
	const monthName = new Intl.DateTimeFormat(dateLocale(), { month: "long" });
	const shortMonthName = new Intl.DateTimeFormat(dateLocale(), { month: "short" });
	const prevMonth = $derived.by(() => {
		if (!data) {
			return "";
		}
		const { year, month } = parseMonth(data.monthKey);
		return shortMonthName.format(new Date(year, month - 1));
	});
	const goalMonth = new Intl.DateTimeFormat(dateLocale(), { month: "short", year: "numeric" });

	const monthLabel = (key: string) => {
		const { year, month } = parseMonth(key);
		return goalMonth.format(new Date(year, month));
	};

	/** Under the bar: how the goal is going, and whether it's keeping to its template's pace. */
	function goalOutlook(g: LongGoalRow): { text: string; behind?: boolean } {
		if (g.balance >= g.goal) {
			return {
				text:
					g.balance > g.goal
						? tr("{amount} over goal", { amount: `+${fmtMoney(g.balance - g.goal)}` })
						: tr("Goal reached"),
			};
		}
		if (g.plan && g.monthly < g.plan.perMonth) {
			return {
				text: tr("Behind · needs {amount}/mo", { amount: fmtMoney(g.plan.perMonth) }),
				behind: true,
			};
		}
		if (!data || g.monthly <= 0) {
			return { text: tr("Nothing added this month") };
		}
		const finish = addMonths(data.monthKey, Math.ceil((g.goal - g.balance) / g.monthly));
		const pace = `${fmtMoney(g.monthly)}/mo`;
		return g.plan
			? {
					text: tr("On track for {month} · {pace}", {
						month: monthLabel(g.plan.deadline ?? finish),
						pace,
					}),
				}
			: { text: tr("{month} at this rate · {pace}", { month: monthLabel(finish), pace }) };
	}

	// A name's leading emoji, so it sits in the icon's place with the same gap as an image.
	const LEADING_EMOJI =
		/^(\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*)\s*/u;
	function splitName(name: string): { emoji: string | null; text: string } {
		const m = name.match(LEADING_EMOJI);
		return m ? { emoji: m[1], text: name.slice(m[0].length) } : { emoji: null, text: name };
	}
	$effect(() => useCategoryIcons());

	const shortDay = (day: string) => day.replace(/^([A-Za-z]{3})[A-Za-z]* 0?(\d{1,2})$/, "$1 $2");

	onMount(() => {
		loadDatePrefs();
		if (!templatePlanState.overviewData && !templatePlanState.overviewLoading) {
			templatePlanState.onTabChange?.("overview");
		}
	});
</script>

{#if !templatePlanState.cards.hidden.includes(TEMPLATES_BAR)}
	<div
		class="abt-card-slot"
		data-card={TEMPLATES_BAR}
		{...spot(TEMPLATES_BAR)}
		transition:slide={{ duration: motion }}
	>
		<OverviewToolbar />
	</div>
{/if}

{#if !data && loading}
	<TabSkeleton tab="overview" />
{:else if !data}
	<div class="abt-tab-empty">
		<button type="button" class="abt-btn abt-btn--sm" onclick={triggerRefresh}
			>{tr("Load overview")}</button
		>
	</div>
{:else}
	<!-- Of the money meant for spending: long-term goals hold savings. -->
	{@const spentPct =
		data.spendBudgeted > 0 ? Math.round((data.spendSpent / data.spendBudgeted) * 100) : 0}
	{@const [yearNum, monthNum] = data.monthKey.split("-").map(Number)}
	{@const today = new Date()}
	{@const isCurrentMonth = today.getFullYear() === yearNum && today.getMonth() + 1 === monthNum}
	{@const daysInMonth = new Date(yearNum, monthNum, 0).getDate()}
	{@const dayOfMonth = isCurrentMonth ? today.getDate() : daysInMonth}
	{@const elapsed = dayOfMonth / daysInMonth}
	<!-- Pace leaves out fixed bills, which land in one go and would make any month look fast. -->
	{@const onPace = Math.round(data.flexBudgeted * elapsed)}
	{@const spentAhead = data.flexBudgeted > 0 && data.flexSpent > onPace}
	{@const isFutureMonth =
		yearNum > today.getFullYear() ||
		(yearNum === today.getFullYear() && monthNum > today.getMonth() + 1)}
	{@const thisMonth = monthOf(today)}
	{@const unplannedBetween =
		isFutureMonth &&
		(data.trend[0].monthKey > thisMonth ||
			data.trend.some((t) => t.monthKey >= thisMonth && t.budgeted <= 0))}
	{@const finished = data.trend.filter((t) => t.monthKey < monthOf(new Date()) && t.budgeted > 0)}
	{@const overMonths = finished.filter((t) => t.spent > t.budgeted).length}
	{@const running = data.trend.find((t) => t.monthKey === monthOf(new Date()) && t.budgeted > 0)}
	{@const runningOver = !!running && trendGap(running) < 0}

	{#if data.overspentCategories.length > 0}
		<Section title={tr("Overspent")} tone="error" count={data.overspentCategories.length}>
			{#each allOverspent ? data.overspentCategories : data.overspentCategories.slice(0, OVERSPENT_SHOWN) as cat (cat.id)}
				<Row
					name={cat.name}
					meta={cat.groupName}
					value={fmtMoney(cat.leftover)}
					tone="negative"
					categoryId={cat.id}
				/>
			{/each}
			{#if data.overspentCategories.length > OVERSPENT_SHOWN}
				<button
					type="button"
					class="abt-tab-overview-more"
					onclick={() => (allOverspent = !allOverspent)}
				>
					{allOverspent
						? tr("Show fewer")
						: tr("Show all {length}", { length: data.overspentCategories.length })}
				</button>
			{/if}
		</Section>
	{/if}

	{#snippet thisMonthCard()}
		<Section title={tr("This month")}>
			{#snippet badges()}
				{#if data.spendBudgeted > 0 && !isFutureMonth && !inRow.includes("spent")}
					<Badge
						tone={spentPct >= 100
							? "negative"
							: isCurrentMonth && spentAhead
								? "warning"
								: spentPct >= NEAR_LIMIT
									? "neutral"
									: "positive"}>{tr("{spentPct}% spent", { spentPct })}</Badge
					>
				{/if}
			{/snippet}
			{#if data.budgetType === "tracking"}
				{#if !inRow.includes("income")}
					<Row name={tr("Income received")} value={fmtMoney(data.income.received)} />
					<Row name={tr("Income budgeted")} value={fmtMoney(data.incomeBudgeted)} tone="muted" />
				{/if}
				<Row name={tr("Spent")} value={fmtMoney(data.totalSpent)} />
				<Row name={tr("Spending budget")} value={fmtMoney(data.spentBudgeted)} tone="muted" />
				<div class="abt-tab-overview-total">
					<Row
						name={tr("Saved so far")}
						value={fmtMoney(data.saved)}
						tone={data.saved < 0 ? "negative" : "positive"}
						strong
					/>
					<Row name={tr("Projected savings")} value={fmtMoney(data.projected)} tone="muted" />
				</div>
			{:else}
				{@const spentShare = Math.min(data.totalSpent, data.totalBudgeted)}
				{@const parts = [
					{
						key: "overspent",
						label: tr("Overspent in {prevMonthName}", { prevMonthName: prevMonth }),
						value: Math.abs(data.lastMonthOverspent),
					},
					{ key: "spent", label: "Spent", value: spentShare },
					{ key: "left", label: "Budgeted, not spent yet", value: data.totalBudgeted - spentShare },
					{ key: "held", label: "For next month", value: data.bufferedSelected },
					{ key: "free", label: "To Budget", value: Math.max(0, data.toBudget) },
				].filter((p) => p.value > 0)}
				<!-- One sum, in the summary row's terms: what's available, and where it went. -->
				<Row name={tr("Available funds")} value={fmtMoney(data.availableFunds)} strong />
				{@const whole = parts.reduce((sum, p) => sum + p.value, 0)}
				{@const showPace = isCurrentMonth && data.flexBudgeted > 0 && whole > 0}
				{@const overPace = spentAhead}
				{#if whole > 0}
					<div class="abt-tab-overview-split-wrap">
						<div class="abt-tab-overview-split" aria-hidden="true">
							{#each parts as p (p.key)}
								<span data-part={p.key} style:flex-grow={p.value / whole}></span>
							{/each}
						</div>
						{#if showPace}
							<span
								class="abt-tab-overview-pace-tick"
								aria-hidden="true"
								style:left="{Math.min(
									100,
									((Math.abs(data.lastMonthOverspent) + data.totalSpent - data.flexSpent + onPace) /
										whole) *
										100,
								)}%"
							></span>
						{/if}
					</div>
				{/if}
				{#if showPace}
					<p class="abt-tab-overview-pace-note" data-ahead={overPace}>
						{#if overPace}
							{tr("Spending")}
							<span class="abt-privacy-number">{fmtMoney(data.flexSpent - onPace)}</span>
							{tr("over pace")}
						{:else}
							<span class="abt-privacy-number">{fmtMoney(onPace - data.flexSpent)}</span>
							{tr("under pace")}
						{/if}
						<span class="abt-tab-overview-pace-day"
							>{tr("· day {dayOfMonth} of {daysInMonth}", { dayOfMonth, daysInMonth })}</span
						>
					</p>
				{/if}
				<div class="abt-tab-overview-parts">
					{#each parts as p (p.key)}
						<Row
							name={tr(p.label)}
							value={fmtMoney(p.value)}
							tone={p.key === "free" ? "positive" : undefined}
						>
							{#snippet leading()}
								<span class="abt-tab-overview-swatch" data-part={p.key}></span>
							{/snippet}
						</Row>
					{/each}
				</div>
				{#if data.toBudget < 0}
					<Row name={tr("To Budget")} value={fmtMoney(data.toBudget)} tone="negative">
						{#snippet leading()}
							<span class="abt-tab-overview-swatch" data-part="free"></span>
						{/snippet}
					</Row>
				{/if}
			{/if}
		</Section>
	{/snippet}

	{#snippet nextMonthCard()}
		{@const nextNeed = useGoalTemplates ? nextMonthGoalNeed(data) : coverageTarget}
		<NextMonth
			monthKey={data.nextMonthKey}
			held={heldForNextMonth(data)}
			need={nextNeed}
			projected={unplannedBetween}
			loading={useGoalTemplates && data.aheadTemplateNeeds === null}
			later={useGoalTemplates
				? (data.aheadTemplateNeeds ?? [])
				: Array.from({ length: 11 }, () => coverageTarget ?? 0)}
			emptyText={coverageTarget === null
				? tr("Couldn't preview next month's goals. Refresh to try again.")
				: tr("Not enough spending history to compare next month against.")}
		/>
	{/snippet}

	<!-- The category's icon or leading emoji, then its name, a fixed gap apart. -->
	{#snippet goalName(id: string, full: string)}
		{@const name = splitName(full)}
		<span class="abt-goal__name">
			{#if categoryIconUrl(id)}<CategoryIcon {id} />{:else if name.emoji}<span
					class="abt-goal__emoji">{name.emoji}</span
				>{/if}<span class="abt-goal__label">{name.text}</span>
		</span>
	{/snippet}

	{#snippet goalsCard()}
		{#if data.underfundedGoals.length > 0}
			<Section
				title={tr("Goals to fund")}
				count={tr("{fullyFundedGoalCount} of {totalGoalCount} funded", {
					fullyFundedGoalCount: data.fullyFundedGoalCount,
					totalGoalCount: data.totalGoalCount,
				})}
			>
				{#each allTargets ? data.underfundedGoals : data.underfundedGoals.slice(0, TARGETS_SHOWN) as cat (cat.id)}
					{@const target = cat.goal ?? 0}
					{@const funded = Math.max(0, cat.leftover)}
					{@const share = target > 0 ? Math.min(100, (funded / target) * 100) : 0}
					<div class="abt-goal">
						<div class="abt-goal__line">
							{@render goalName(cat.id, cat.name)}
							<span class="abt-goal__amount abt-privacy-number"
								><span class="abt-goal__target">{tr("needs")}</span>&nbsp;{fmtMoney(
									target - funded,
								)}</span
							>
						</div>
						<div class="abt-goal__track">
							<div class="abt-goal__fill" style:width="{share}%"></div>
						</div>
						<div class="abt-goal__line abt-goal__foot">
							<span class="abt-privacy-number"
								>{tr("{n1} of {n2} funded", { n1: fmtMoney(funded), n2: fmtMoney(target) })}</span
							>
							<span>{Math.floor(share)}%</span>
						</div>
					</div>
				{/each}
				{#if data.underfundedGoals.length > TARGETS_SHOWN}
					<button
						type="button"
						class="abt-tab-overview-more"
						onclick={() => (allTargets = !allTargets)}
					>
						{allTargets
							? tr("Show fewer")
							: tr("Show all {length}", { length: data.underfundedGoals.length })}
					</button>
				{/if}
			</Section>
		{/if}
	{/snippet}

	{#snippet longGoalsCard()}
		{@const reached = data.longGoals.filter((g) => g.balance >= g.goal).length}
		<Section
			title={tr("Long-term goals")}
			count={reached > 0
				? tr("{reached} of {length} reached", { reached, length: data.longGoals.length })
				: `${data.longGoals.length} ${data.longGoals.length === 1 ? "goal" : "goals"}`}
		>
			{#each data.longGoals as g (g.id)}
				{@const done = g.balance >= g.goal}
				{@const share = Math.min(100, Math.max(0, (g.balance / g.goal) * 100))}
				{@const outlook = goalOutlook(g)}
				<div class="abt-goal">
					<div class="abt-goal__line">
						{@render goalName(g.id, g.name)}
						<span class="abt-goal__amount abt-privacy-number"
							>{`${fmtMoney(Math.max(0, g.balance))} `}<span class="abt-goal__target">
								/ {fmtMoney(g.goal)}</span
							></span
						>
					</div>
					<div class="abt-goal__track">
						<div class="abt-goal__fill" data-done={done || undefined} style:width="{share}%"></div>
					</div>
					<div class="abt-goal__line abt-goal__foot">
						<span
							class="abt-privacy-number"
							data-behind={outlook.behind || undefined}
							data-over={g.balance > g.goal || undefined}>{outlook.text}</span
						>
						{#if done}
							<Badge tone="positive"><Check size={10} strokeWidth={3} />&{tr("Reached")}</Badge>
						{:else}
							<span>{Math.floor(share)}%</span>
						{/if}
					</div>
				</div>
			{/each}
		</Section>
	{/snippet}

	{#snippet spendByCategoryCard()}
		<Section title={tr("Spending by category")}>
			<DonutChart rows={data.categorySpend} />
		</Section>
	{/snippet}

	{#snippet budgetVsActualCard()}
		<Section title={tr("Budgeted vs. spent")}>
			<BudgetVsActual rows={data.categorySpend} />
		</Section>
	{/snippet}

	{#snippet cashFlowCard()}
		<Section title={tr("Income and expenses")}>
			<CashFlowChart trend={data.trend} />
		</Section>
	{/snippet}

	{#snippet netWorthCard()}
		<Section title={tr("Net worth")}>
			<NetWorthChart points={data.netWorth} />
		</Section>
	{/snippet}

	{#snippet trendCard()}
		{#if data.trend.length > 0}
			<Section title={tr("Over / under budget")}>
				<div class="abt-tab-overview-legend" aria-hidden="true">
					<span><i data-tone="under"></i>{tr("Under")}</span>
					<span><i style="background:var(--color-errorText)"></i>{tr("Over")}</span>
				</div>
				<TrendChart trend={data.trend} currentMonthKey={data.monthKey} />
				<p class="abt-tab-overview-note">
					{finished.length === 0
						? ""
						: finished.length === 1
							? tr("{n1} budget in {n2}.", {
									n1: overMonths ? "Over" : "Under",
									n2: monthName.format(
										new Date(
											parseMonth(finished[0].monthKey).year,
											parseMonth(finished[0].monthKey).month,
										),
									),
								})
							: overMonths > 0
								? tr("Over budget in {overMonths} of the last {length} months.", {
										overMonths,
										length: finished.length,
									})
								: tr("Under budget in each of the last {length} months.", {
										length: finished.length,
									})}
					{#if runningOver}
						{tr("{n1} is over budget so far.", { n1: monthName.format(new Date()) })}
					{/if}
				</p>
			</Section>
		{/if}
	{/snippet}

	{#snippet incomeCard()}
		{@const income = data.income}
		{@const share = income.usual ? Math.round((income.received / income.usual) * 100) : null}
		<Section title={tr("Income")}>
			{#snippet badges()}
				{#if share !== null && income.received > 0 && !inRow.includes("income")}
					<Badge tone={share >= 100 ? "positive" : "neutral"}
						>{tr("{share}% of usual", { share })}</Badge
					>
				{/if}
			{/snippet}
			{#if inRow.includes("income")}
				<!-- The row's Income card has the total and how it compares; this keeps where it came from. -->
				{#each income.categories as cat (cat.id)}
					<Row name={cat.name} value={fmtMoney(cat.amount)} tone="muted" categoryId={cat.id} />
				{:else}
					<div class="abt-tab-overview-empty-row">{tr("Nothing received yet")}</div>
				{/each}
			{:else}
				<Row name={tr("Received")} value={fmtMoney(income.received)} strong />
				{#if income.usual}
					<div class="abt-tab-overview-mini-bar-wrap">
						<div
							class="abt-tab-overview-mini-bar"
							style:width="{Math.min(100, (income.received / income.usual) * 100)}%"
						></div>
					</div>
					{@const average =
						income.usualMonths === 1 ? "last month" : `your ${income.usualMonths}-month average`}
					<p class="abt-tab-overview-note">
						{#if income.received >= income.usual}
							<span class="abt-privacy-number">{fmtMoney(income.received - income.usual)}</span>
							{tr("above {average}", { average })}
						{:else if isCurrentMonth || isFutureMonth}
							<!-- A month still in progress isn't behind; say what usually comes in. -->
							{income.received > 0 ? "" : tr("Nothing received yet · ")}
							{#if income.usualMonths === 1}
								<span class="abt-privacy-number">{fmtMoney(income.usual)}</span> {tr("last month")}
							{:else}
								{tr("Usually")} <span class="abt-privacy-number">{fmtMoney(income.usual)}</span>
								{tr("a month")}
							{/if}
						{:else}
							<span class="abt-privacy-number">{fmtMoney(income.usual - income.received)}</span>
							{tr("below {average}", { average })}
						{/if}
					</p>
				{/if}
				{#if income.categories.length > 1}
					<div class="abt-tab-overview-split-rows">
						{#each income.categories as cat (cat.id)}
							<Row name={cat.name} value={fmtMoney(cat.amount)} tone="muted" categoryId={cat.id} />
						{/each}
					</div>
				{/if}
			{/if}
		</Section>
	{/snippet}

	{#snippet mark(id: string | null | undefined)}
		{#if id}<CategoryIcon {id} />{/if}
	{/snippet}

	{#snippet movesCard()}
		{@const moves = data.moves}
		{@const between = moves.filter((m) => !touchesToBudget(m))}
		{@const nets = netMoves(between)}
		{@const top = [...nets].sort((a, b) => Math.abs(b.net) - Math.abs(a.net)).slice(0, MOVES_SHOWN)}
		{@const shown = allMoves ? nets : nets.filter((n) => top.includes(n))}
		{@const widest = Math.max(...nets.map((n) => Math.abs(n.net)), 1)}
		{@const total = between.reduce((sum, m) => sum + m.amount, 0)}
		{@const covered = moves
			.filter((m) => m.fromId === null && m.from === TO_BUDGET)
			.reduce((sum, m) => sum + m.amount, 0)}
		{@const returned = moves
			.filter((m) => m.toId === null && m.to === TO_BUDGET)
			.reduce((sum, m) => sum + m.amount, 0)}
		{@const funded = between.length
			? []
			: netMoves(moves)
					.filter((n) => n.id !== null || n.name !== TO_BUDGET)
					.sort((a, b) => Math.abs(b.net) - Math.abs(a.net))}
		{@const refilled = nets
			.filter((n) => n.id && n.topUps >= TOP_UP_FLAG)
			.sort((a, b) => b.topUps - a.topUps)[0]}
		<Section title={tr("Reassigned")}>
			{#if moves.length}
				{#if between.length}
					<p class="abt-moves-head">
						<strong class="abt-privacy-number">{fmtMoney(total)}</strong>
						{tr("moved in {length} {n1}", {
							length: between.length,
							n1: tr(between.length === 1 ? "move" : "moves"),
						})}
					</p>
				{:else}
					<p class="abt-moves-head abt-privacy-number">
						{#if covered}<strong>{fmtMoney(covered)}</strong> {tr("covered from To Budget")}{/if}
						{#if returned}{covered ? " · " : ""}<strong>{fmtMoney(returned)}</strong>
							{tr("returned to To Budget")}{/if}
					</p>
					{#each allMoves ? funded : funded.slice(0, MOVES_SHOWN) as n (n.key)}
						<Row name={n.name} categoryId={n.id} value={fmtMoney(n.net, { sign: returned > 0 })} />
					{/each}
				{/if}
				<div class="abt-moves-net">
					{#each shown as n (n.key)}
						<span class="abt-moves-name">{@render mark(n.id)}{n.name}</span>
						<span class="abt-moves-bar" aria-hidden="true">
							<span>
								{#if n.net < 0}<i style:width="{(-n.net / widest) * 100}%"></i>{/if}
							</span>
							<span>
								{#if n.net > 0}<i style:width="{(n.net / widest) * 100}%"></i>{/if}
							</span>
						</span>
						<span class="abt-moves-value abt-privacy-number">{fmtMoney(n.net, { sign: true })}</span
						>
					{/each}
				</div>
				{#if refilled}
					<p class="abt-tab-overview-note">
						{tr("{name} was topped up {topUps} times. Its budget may be too low.", {
							name: refilled.name,
							topUps: refilled.topUps,
						})}
					</p>
				{/if}
				{#if between.length && (covered || returned)}
					<p class="abt-tab-overview-note abt-privacy-number">
						{[
							covered && `${fmtMoney(covered)} covered from To Budget`,
							returned && `${fmtMoney(returned)} returned to To Budget`,
						]
							.filter(Boolean)
							.join(" · ")}
					</p>
				{/if}
				{#if allMoves && between.length}
					<div class="abt-moves-log">
						{#each groupMoves(moves) as group (group.key)}
							<div class="abt-tab-overview-move-group">
								<div class="abt-tab-overview-day">
									{shortDay(group.day)}{#if group.from}&{tr("· from")}
										{@render mark(group.fromId)}{group.from}{/if}
								</div>
								{#each group.rows as row (row.key)}
									<Row
										name={group.from ? row.to : `${row.from} → ${row.to}`}
										count={row.count}
										value={fmtMoney(row.amount)}
									>
										{#snippet label()}
											{#if !group.from}{@render mark(
													row.fromId,
												)}{`${row.from} → `}{/if}{@render mark(row.toId)}{row.to}
										{/snippet}
									</Row>
								{/each}
							</div>
						{/each}
					</div>
				{/if}
				{#if between.length ? moves.length > 1 : funded.length > MOVES_SHOWN}
					<button
						type="button"
						class="abt-tab-overview-more"
						onclick={() => (allMoves = !allMoves)}
					>
						{allMoves
							? tr("Show fewer")
							: between.length
								? tr("See all {length} moves", { length: moves.length })
								: tr("Show all {length}", { length: funded.length })}
					</button>
				{/if}
			{:else}
				<div class="abt-tab-overview-empty-row">
					{tr("No money moved with Transfer or Cover this month")}
				</div>
			{/if}
		</Section>
	{/snippet}

	{#snippet comingUpCard()}
		<Section
			title={tr("Coming up")}
			count={data.upcomingSchedules.length > 0
				? tr("{length} upcoming", { length: data.upcomingSchedules.length })
				: undefined}
		>
			{#if data.upcomingSchedules.length > 0}
				{@const upcoming = data.upcomingSchedules}
				{@const due = upcoming.reduce((sum, s) => sum + Math.min(0, s.amount ?? 0), 0)}
				{@const incoming = upcoming.reduce((sum, s) => sum + Math.max(0, s.amount ?? 0), 0)}
				<div class="abt-tab-overview-timeline">
					{#each data.upcomingSchedules as s, i (s.id)}
						<Row
							name={s.name}
							value={s.label ?? undefined}
							tone={s.amount !== null && s.amount > 0 ? "positive" : undefined}
						>
							{#snippet leading()}
								<span class="abt-tab-overview-sched-date" data-next={i === 0 || undefined}
									>{formatDayMonth(s.nextDate)}</span
								>
								<span class="abt-tab-overview-node" data-next={i === 0 || undefined}></span>
							{/snippet}
						</Row>
					{/each}
				</div>
				{#if due < 0 || incoming > 0}
					<p class="abt-tab-overview-note abt-privacy-number">
						{tr("{n1} through {n2}", {
							n1: [
								due < 0 && `${fmtMoney(-due)} due`,
								incoming > 0 && `${fmtMoney(incoming)} coming in`,
							]
								.filter(Boolean)
								.join(" · "),
							n2: formatDayMonth(upcoming[upcoming.length - 1].nextDate),
						})}
					</p>
				{/if}
			{:else}
				<div class="abt-tab-overview-empty-row">{tr("Nothing scheduled in the next 30 days")}</div>
			{/if}
		</Section>
	{/snippet}

	{@const hasContent = (id: CardId) =>
		(id !== "next-month" || !inRow.includes("runway")) &&
		(id !== "goals" || data.underfundedGoals.length > 0) &&
		(id !== "long-goals" || data.longGoals.length > 0) &&
		(id !== "trend" || data.trend.length > 0) &&
		(id !== "spend-by-category" || data.categorySpend.some((r) => r.spent > 0)) &&
		(id !== "budget-vs-actual" || data.categorySpend.length > 0) &&
		(id !== "net-worth" || data.netWorth.length > 1) &&
		(id !== "cash-flow" || data.trend.some((m) => m.income > 0 || m.spent > 0))}
	<!-- While the card menu is open, cards with nothing to show stand in, so moving them shows. -->
	{@const availableCards =
		data.budgetType === "tracking" ? shownCards.filter((id) => id !== "next-month") : shownCards}
	{@const present = templatePlanState.customizingCards
		? availableCards
		: availableCards.filter(hasContent)}

	{#snippet standIn(id: CardId)}
		<Section title={cardLabel(id)} collapsible={false}>
			<div class="abt-tab-overview-empty-row">
				{id === "next-month"
					? tr("Months ahead is in the summary row above the budget")
					: id === "trend" || id === "cash-flow" || id === "net-worth"
						? tr("Shows once there's a month of history")
						: id === "spend-by-category" || id === "budget-vs-actual"
							? tr("Shows once something is budgeted or spent")
							: id === "long-goals"
								? tr("Shows when a category has a long-term goal")
								: data.totalGoalCount > 0
									? tr("Every goal is funded, so it's hidden for now")
									: tr("Shows when a category has a goal to fund")}
			</div>
		</Section>
	{/snippet}

	{#each present as id (id)}
		<div
			class="abt-card-slot"
			data-card={id}
			{...spot(id)}
			animate:flip={{ duration: cardMotion }}
			in:fade={{ duration: cardMotion }}
			out:fade={{ duration: cardMotion * 0.6 }}
		>
			{#if !hasContent(id)}
				{@render standIn(id)}
			{:else if id === "this-month"}
				{@render thisMonthCard()}
			{:else if id === "next-month"}
				{@render nextMonthCard()}
			{:else if id === "goals"}
				{@render goalsCard()}
			{:else if id === "long-goals"}
				{@render longGoalsCard()}
			{:else if id === "spend-by-category"}
				{@render spendByCategoryCard()}
			{:else if id === "budget-vs-actual"}
				{@render budgetVsActualCard()}
			{:else if id === "cash-flow"}
				{@render cashFlowCard()}
			{:else if id === "net-worth"}
				{@render netWorthCard()}
			{:else if id === "trend"}
				{@render trendCard()}
			{:else if id === "coming-up"}
				{@render comingUpCard()}
			{:else if id === "income"}
				{@render incomeCard()}
			{:else if id === "moves"}
				{@render movesCard()}
			{/if}
		</div>
	{/each}
{/if}

<style>
	/* Each card's own box, so cards can move and fold; spaced as the sections were. */
	:global(.section) + .abt-card-slot,
	.abt-card-slot:not([data-card="templates"]) + .abt-card-slot {
		margin-top: 10px;
	}

	.abt-card-slot:not(:last-child) > :global(.section) {
		padding-bottom: 0;
	}

	.abt-card-slot > :global(.section > .card),
	.abt-card-slot > :global(.abt-tab-overview-toolbar) {
		transition: border-color 0.2s ease;
	}

	.abt-card-slot[data-spot] > :global(.section > .card),
	.abt-card-slot[data-spot] > :global(.abt-tab-overview-toolbar) {
		border-color: var(--abt-accent-4);
	}

	@media (prefers-reduced-motion: reduce) {
		.abt-tab-overview-mini-bar,
		.abt-tab-overview-split span {
			transition: none;
		}
	}

	/* ── This Month ─────────────────────────────────────────────── */
	/* Where the month's funds went: one bar, its rows below as the key. */
	.abt-tab-overview-split-wrap {
		position: relative;
		margin: 6px 0 8px;
	}

	/* Where spending would be today if it were spread evenly through the month. */
	.abt-tab-overview-pace-tick {
		position: absolute;
		top: -3px;
		bottom: -3px;
		width: 2px;
		margin-left: -1px;
		border-radius: 1px;
		background: var(--abt-ink);
	}

	.abt-tab-overview-pace-note {
		margin: 0 0 6px;
		font-size: var(--abt-text-xs);
		color: var(--abt-muted);
		font-variant-numeric: tabular-nums;
	}
	.abt-tab-overview-pace-note[data-ahead="true"] {
		color: var(--color-warningText);
	}
	.abt-tab-overview-pace-day {
		color: var(--abt-muted);
	}

	.abt-tab-overview-split {
		display: flex;
		gap: var(--abt-space-1);
		height: 10px;
		border-radius: var(--abt-radius-pill);
		overflow: hidden;
	}
	.abt-tab-overview-split span {
		min-width: 3px;
		flex-basis: 0;
		transition: flex-grow 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
	}

	.abt-tab-overview-swatch {
		width: 8px;
		height: 8px;
		flex-shrink: 0;
		border-radius: 2px;
	}

	:is(.abt-tab-overview-split span, .abt-tab-overview-swatch)[data-part="overspent"] {
		background: var(--color-errorText);
	}
	:is(.abt-tab-overview-split span, .abt-tab-overview-swatch)[data-part="spent"] {
		background: var(--abt-data);
	}
	:is(.abt-tab-overview-split span, .abt-tab-overview-swatch)[data-part="left"] {
		background: var(--abt-ink-5);
	}
	:is(.abt-tab-overview-split span, .abt-tab-overview-swatch)[data-part="held"] {
		background: var(--abt-positive-3);
	}
	:is(.abt-tab-overview-split span, .abt-tab-overview-swatch)[data-part="free"] {
		background: var(--color-budgetNumberPositive);
	}
	/* The amounts lead; their labels are the quieter part. */
	.abt-tab-overview-parts :global(.panel-row .name) {
		color: var(--abt-muted);
	}

	.abt-tab-overview-total {
		margin-top: var(--abt-space-2);
		padding-top: var(--abt-space-2);
		border-top: 1px solid var(--abt-panel-border);
	}

	/* The Reassigned card: each category's net change as a bar either side of a centre line. */
	.abt-moves-head {
		margin: 0 0 var(--abt-space-4);
		font-size: var(--abt-text-sm);
		color: var(--abt-muted);
	}
	.abt-moves-head strong {
		margin-right: var(--abt-space-1);
		font-size: var(--abt-text-base);
		font-weight: 600;
		color: var(--abt-ink);
	}
	.abt-moves-net {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 36% auto;
		align-items: center;
		gap: var(--abt-space-3);
		font-size: var(--abt-text-sm);
		font-variant-numeric: tabular-nums;
	}
	.abt-moves-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.abt-moves-name :global(.category-icon) {
		width: 1.2em !important;
		height: 1.2em !important;
		margin-right: 0.15em;
		vertical-align: -0.2em;
	}
	.abt-moves-bar {
		display: grid;
		grid-template-columns: 1fr 1fr;
		height: 8px;
	}
	.abt-moves-bar > span {
		display: flex;
	}
	.abt-moves-bar > span:first-child {
		justify-content: flex-end;
		border-right: 1px solid var(--abt-ink-5);
	}
	.abt-moves-bar i {
		min-width: 2px;
		background: var(--abt-ink-5);
	}
	.abt-moves-bar > span:first-child i {
		border-radius: var(--abt-radius-pill) 0 0 var(--abt-radius-pill);
	}
	.abt-moves-bar > span:last-child i {
		border-radius: 0 var(--abt-radius-pill) var(--abt-radius-pill) 0;
	}
	.abt-moves-value {
		text-align: right;
	}
	.abt-moves-log {
		margin-top: var(--abt-space-4);
		padding-top: var(--abt-space-3);
		border-top: 1px solid var(--abt-ink-2);
	}

	/* The Reassigned card's date headings, one per day. */
	.abt-tab-overview-day {
		margin: var(--abt-space-3) 0 var(--abt-space-1);
		font-size: var(--abt-text-xs);
		color: var(--abt-muted);
	}
	/* Each goal its own block: name and amounts, its bar close under them, then how it's going. */
	.abt-goal {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-3);
		padding: var(--abt-space-4) 0;
		font-size: var(--abt-text-sm);
		font-variant-numeric: tabular-nums;
	}
	.abt-goal:first-child {
		padding-top: 0;
	}
	.abt-goal:last-child {
		padding-bottom: 0;
	}
	.abt-goal + .abt-goal {
		border-top: 1px solid var(--abt-line);
	}
	.abt-goal__line {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--abt-space-3);
	}
	/* The icon or emoji, then the name, a fixed gap apart whichever it is. */
	.abt-goal__name {
		display: flex;
		align-items: center;
		gap: var(--abt-space-3);
		min-width: 0;
	}
	.abt-goal__name :global(.category-icon) {
		width: 1.2em !important;
		height: 1.2em !important;
	}
	.abt-goal__emoji {
		flex: none;
		line-height: 1;
	}
	.abt-goal__label {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.abt-goal__amount {
		flex: none;
		font-weight: 600;
	}
	.abt-goal__target {
		font-weight: 400;
		color: var(--abt-muted);
	}
	.abt-goal__track {
		height: 6px;
		border-radius: var(--abt-radius-pill);
		background: var(--abt-panel-track);
		overflow: hidden;
	}
	.abt-goal__fill {
		height: 100%;
		min-width: 2px;
		border-radius: inherit;
		background: var(--abt-data);
	}
	.abt-goal__fill[data-done] {
		background: var(--color-budgetNumberPositive);
	}
	.abt-goal__foot {
		font-size: var(--abt-text-xs);
		color: var(--abt-muted);
	}
	.abt-goal__foot [data-behind] {
		color: var(--color-warningText);
	}
	.abt-goal__foot [data-over] {
		color: var(--color-budgetNumberPositive);
	}

	.abt-tab-overview-day :global(.category-icon) {
		width: 1.2em !important;
		height: 1.2em !important;
		margin-right: 0.15em;
		vertical-align: -0.2em;
	}

	.abt-tab-overview-day:first-child {
		margin-top: 0;
	}

	/* Each day, or a day's moves out of one category, set apart by a rule. */
	.abt-tab-overview-move-group + .abt-tab-overview-move-group {
		margin-top: var(--abt-space-3);
		padding-top: var(--abt-space-3);
		border-top: 1px solid var(--abt-ink-2);
	}

	/* The income categories under the total, set apart like the moves' days. */
	.abt-tab-overview-split-rows {
		margin-top: var(--abt-space-3);
		padding-top: var(--abt-space-3);
		border-top: 1px solid var(--abt-ink-2);
	}

	/* The Reassigned card's "Show all": a quiet link under the list. */
	.abt-tab-overview-more {
		display: block;
		margin: 6px 0 0;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		font-size: var(--abt-text-xs);
		color: var(--abt-accent);
		cursor: pointer;
	}

	.abt-tab-overview-more:hover {
		text-decoration: underline;
	}

	.abt-tab-overview-note {
		margin: 6px 0 0;
		font-size: var(--abt-text-xs);
		color: var(--abt-muted);
		line-height: 1.45;
	}

	.abt-tab-overview-legend {
		display: flex;
		gap: var(--abt-space-4);
		margin-bottom: var(--abt-space-3);
		font-size: var(--abt-text-xs);
		color: var(--abt-muted);
	}
	.abt-tab-overview-legend span {
		display: inline-flex;
		align-items: center;
		gap: var(--abt-space-2);
	}
	.abt-tab-overview-legend i {
		width: 8px;
		height: 8px;
		border-radius: 2px;
	}

	.abt-tab-overview-legend i[data-tone="under"] {
		background: color-mix(
			in srgb,
			var(--color-budgetNumberPositive) 75%,
			transparent
		); /* raw: matches the trend chart */
	}

	/* Mini progress bars */
	.abt-tab-overview-mini-bar-wrap {
		height: 4px;
		border-radius: 2px;
		background: var(--abt-panel-track);
		overflow: hidden;
	}
	.abt-tab-overview-mini-bar {
		height: 100%;
		border-radius: 2px;
		min-width: 2px;
		background: var(--abt-ink-5);
		transition: width 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
	}

	.abt-tab-overview-sched-date {
		font-variant-numeric: tabular-nums;
		color: var(--abt-muted);
		flex-shrink: 0;
		width: 44px;
		font-size: var(--abt-text-sm);
	}
	/* The next one, which the filled dot also marks. */
	.abt-tab-overview-sched-date[data-next] {
		color: var(--abt-ink);
		font-weight: 600;
	}

	/* A rail through each row's dot, from the first dot down to the last. */
	.abt-tab-overview-timeline :global(.panel-row) {
		position: relative;
	}
	.abt-tab-overview-timeline :global(.panel-row)::before {
		content: "";
		position: absolute;
		top: 0;
		bottom: 0;
		/* The date's width and the row's gap, to the dot's middle. */
		left: calc(44px + var(--abt-space-3) + 3px); /* raw: the date column's width */
		width: 1px;
		background: var(--abt-ink-3);
	}
	.abt-tab-overview-timeline :global(.panel-row:first-child)::before {
		top: 50%;
	}
	.abt-tab-overview-timeline :global(.panel-row:last-child)::before {
		bottom: 50%;
	}
	.abt-tab-overview-node {
		position: relative;
		flex: none;
		width: 7px;
		height: 7px;
		box-sizing: border-box;
		border-radius: var(--abt-radius-pill);
		border: 1.5px solid var(--abt-ink-5);
		background: var(--abt-panel-surface);
	}
	.abt-tab-overview-node[data-next] {
		border-color: var(--abt-accent);
		background: var(--abt-accent);
	}
</style>
