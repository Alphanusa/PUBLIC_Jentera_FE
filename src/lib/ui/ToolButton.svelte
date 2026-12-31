<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon from './Icon.svelte';
	import type { IconName } from './icons';

	type Props = Omit<HTMLButtonAttributes, 'class'> & { icon: IconName; label: string; href?: string; /** Shown on the corner of a link, so that it takes no room. */ count?: number };
	let { icon, label, href, count = 0, ...rest }: Props = $props();
</script>

{#if href}
	<a {href} aria-label={label} title={label}>
		<Icon name={icon} size={20} />
		{#if count > 0}<span aria-hidden="true">{count > 99 ? '99+' : count}</span>{/if}
	</a>
{:else}
	<button type="button" aria-label={label} title={label} {...rest}><Icon name={icon} size={20} /></button>
{/if}

<style>
	a, button {
		position: relative;
		display: inline-grid;
		flex: none;
		place-items: center;
		width: var(--control-md);
		height: var(--control-md);
		border: 0;
		background: none;
		color: var(--text-secondary);
		cursor: pointer;
	}
	span { position: absolute; top: 2px; left: 50%; min-width: 18px; padding: 0 var(--space-1); background: var(--warning); color: var(--surface); font: 600 11px/18px var(--font-sans); text-align: center; }
	a:hover, button:hover { background: var(--hover); }
</style>
