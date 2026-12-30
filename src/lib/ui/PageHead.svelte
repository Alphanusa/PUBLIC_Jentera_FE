<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = { title: string; subtitle?: string; actions?: Snippet };
	let { title, subtitle, actions }: Props = $props();
</script>

<svelte:head><title>{title} · Jentera</title></svelte:head>

<header>
	<div>
		<h1>{title}</h1>
		{#if subtitle}<p class="muted">{subtitle}</p>{/if}
	</div>
	{#if actions}<div class="row">{@render actions()}</div>{/if}
</header>

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--space-3);
		min-height: 52px;
	}
	p { margin-top: var(--space-1); }
	div { min-width: 0; }
	h1 { overflow-wrap: anywhere; }
</style>
