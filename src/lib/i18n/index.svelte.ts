import { getValue, watchValue } from "../store";
import { ptBR } from "./pt-BR";

export type LocaleChoice = "auto" | "en" | "pt-BR";
export type Locale = "en" | "pt-BR";

export const LOCALE_KEY = "abt-locale";

const dictionaries: Record<Locale, Record<string, string>> = { en: {}, "pt-BR": ptBR };

function fromBrowser(): Locale {
	try {
		return navigator.language.toLowerCase().startsWith("pt") ? "pt-BR" : "en";
	} catch {
		return "en";
	}
}

function resolve(choice: LocaleChoice | undefined): Locale {
	return choice === "en" || choice === "pt-BR" ? choice : fromBrowser();
}

let locale = $state<Locale>(fromBrowser());
// What the user picked, kept apart from `locale` so "automatic" can follow the browser's own formats.
let explicit = $state(false);

// Development builds list each string that has no translation once, so gaps show up while testing.
const reported = new Set<string>();
function reportMissing(text: string): void {
	if (!reported.has(text) && /[A-Za-z]{3}/.test(text) && !/^[\w.-]+$/.test(text)) {
		reported.add(text);
		console.debug("[abt-i18n] untranslated:", text);
	}
}
let started = false;

/** Follows the stored language choice from any tab or view. Safe to call more than once. */
export function startI18n(): void {
	if (started) {
		return;
	}
	started = true;
	const apply = (choice: LocaleChoice | undefined) => {
		locale = resolve(choice);
		explicit = choice === "en" || choice === "pt-BR";
	};
	void getValue<LocaleChoice>(LOCALE_KEY, "auto").then(apply);
	watchValue<LocaleChoice>(LOCALE_KEY, apply);
}

/** The locale for Intl formatters: the language the user picked, or the browser's own when automatic. */
export function dateLocale(): string | undefined {
	startI18n();
	return explicit ? locale : undefined;
}

export function currentLocale(): Locale {
	return locale;
}

/**
 * Looks `text` up in the active dictionary; the English source is the key, so an untranslated string
 * shows as written. `{name}` placeholders take values from `vars`. Reads reactive state, so use it in
 * templates and `$derived`, not once at module load.
 */
type Vars = Record<string, string | number | null | undefined>;

export function t(text: string, vars?: Vars): string {
	startI18n();
	const dict = dictionaries[locale];
	const found = Object.hasOwn(dict, text) ? dict[text] : text;
	if (import.meta.env.DEV && locale !== "en" && found === text) {
		reportMissing(text);
	}
	if (!vars) {
		return found;
	}
	return found.replace(/\{(\w+)\}/g, (whole, name: string) =>
		name in vars ? String(vars[name] ?? "") : whole,
	);
}

/** Picks the singular or plural form by count, e.g. `plural(n, "{n} category", "{n} categories")`. */
export function plural(count: number, one: string, other: string): string {
	return t(count === 1 ? one : other, { n: count, count });
}
