<script lang="ts">
	import { when } from '#lib/text.ts';
	import type { Limit } from './limits.ts';

	/** The label is what the place of the meter does not say already. */
	let { limit, label = '', account }: { limit: Limit; label?: string; account: string } = $props();
</script>

<div class={['meter', { high: limit.high }]}>
	<span class="line">
		{#if label}<span class="label">{label}</span>{/if}
		<span class="used">{limit.used === undefined ? 'Sudah direset' : `${limit.used}% terpakai`}</span>
	</span>
	{#if limit.used !== undefined}<progress max="100" value={limit.used} aria-label="Limit {limit.label} {account}"></progress>{/if}
	{#if limit.resets_at}<span class="caption">Direset {when(limit.resets_at)}</span>{/if}
</div>

<style>
	.meter { display: flex; flex-direction: column; gap: 2px; width: 190px; max-width: 100%; }
	.line { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 var(--space-2); }
	.label { color: var(--text-secondary); overflow-wrap: anywhere; }
	progress { width: 100%; height: 6px; accent-color: var(--brand); }
	.high .used { color: var(--warning); }
	.high progress { accent-color: var(--warning); }

	@media (min-width: 801px) and (max-width: 1200px) {
		.meter { width: 150px; }
	}
</style>
