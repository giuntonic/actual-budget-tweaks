import { calculate } from "@lib/actual/actual-api";
import { isoDate, parseMonth } from "@lib/format/months";
import type { NetWorthPoint } from "./state.svelte";

/** Every account's balance together at the end of each month (today for the running one). */
export async function loadNetWorth(monthKeys: string[]): Promise<NetWorthPoint[]> {
	const today = isoDate();
	const points = await Promise.all(
		monthKeys.map(async (monthKey) => {
			const { year, month } = parseMonth(monthKey);
			const end = isoDate(new Date(year, month + 1, 0));
			const value = await calculate<number>(
				"transactions",
				{ $sum: "$amount" },
				{ filter: { date: { $lte: end < today ? end : today } }, options: { splits: "none" } },
			);
			return { monthKey, value: value ?? 0 };
		}),
	);
	return points;
}
