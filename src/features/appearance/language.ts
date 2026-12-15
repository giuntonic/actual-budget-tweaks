import { defineSetting } from "@features/types";
import { LOCALE_KEY } from "@lib/i18n";

export const language = defineSetting({
	type: "select",
	label: "Language",
	description: "Language of ABT's own panels and settings. Actual's own text doesn't change.",
	icon: "languages",
	context: {
		key: LOCALE_KEY,
		defaultValue: "auto",
	},
	platform: "all",
	options: [
		{ value: "auto", label: "Automatic" },
		{ value: "en", label: "English" },
		{ value: "pt-BR", label: "Português (Brasil)" },
	],
});
