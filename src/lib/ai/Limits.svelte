<script lang="ts">
	import type { AIAccount } from '#lib/api/client.ts';
	import { now } from '#lib/clock.svelte.ts';
	import { accountName } from '#lib/labels.ts';
	import LimitMeter from './LimitMeter.svelte';
	import { limitsOf, noLimits } from './limits.ts';

	/** Every limit of an account, side by side. */
	let { account }: { account: AIAccount } = $props();
	const limits = $derived(limitsOf(account, now()));
</script>

<div class="limits">
	{#each limits as limit (limit.label)}
		<LimitMeter {limit} label={limit.label} account={accountName(account)} />
	{:else}
		<span class="caption">{noLimits(account)}</span>
	{/each}
</div>

<style>
	/* Two meters beside each other, so that a third leaves room for the other columns. */
	.limits { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-6); max-width: calc(380px + var(--space-6)); }
</style>
