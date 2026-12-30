<script lang="ts">
	import { live } from '#lib/live.svelte.ts';
	import Icon from '#lib/ui/Icon.svelte';
	import { user } from '#lib/user.svelte.ts';
	import StopDialog from './StopDialog.svelte';

	let open = $state(false);
	const stopped = $derived(!!live.emergency?.stopped);
</script>

{#if live.emergency && (stopped || user.can('session:control'))}
	<button type="button" class={{ stopped }} title={stopped ? 'AI dihentikan' : 'Hentikan semua AI'} onclick={() => (open = true)}>
		<Icon name="stop_circle" /><span>{stopped ? 'AI dihentikan' : 'Hentikan semua AI'}</span>
	</button>
{/if}
{#if open}<StopDialog onclose={() => (open = false)} />{/if}

<style>
	button { display: inline-flex; align-items: center; gap: 10px; min-height: var(--control-md); padding: 0 var(--space-4); border: 1px solid var(--border); background: var(--surface); font-weight: 500; white-space: nowrap; cursor: pointer; }
	button:hover { background-image: linear-gradient(var(--hover), var(--hover)); }
	.stopped { border-color: var(--danger); color: var(--danger); }
	@media (max-width: 800px) {
		button { width: var(--control-md); padding: 0; justify-content: center; }
		/* Hidden from sight only, so screen readers still name the button. */
		span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
	}
</style>
