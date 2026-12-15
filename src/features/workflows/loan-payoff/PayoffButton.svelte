<script lang="ts">
	import { t } from "@lib/i18n";
	import Icon from "@lib/components/Icon.svelte";
	import { openPanel } from "./panel";

	const { accountId }: { accountId: string } = $props();
</script>

<button
	type="button"
	class="abt-btn abt-btn--sm abt-btn--ghost"
	title={t("See when this debt is paid off")}
	onclick={() => openPanel(accountId)}
>
	<Icon name="interest" size={15} />
	<span>{t("Payoff")}</span>
</button>
