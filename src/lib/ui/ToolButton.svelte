<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon from './Icon.svelte';
	import type { IconName } from './icons';

	type Props = Omit<HTMLButtonAttributes, 'class'> & { icon: IconName; label: string; href?: string };
	let { icon, label, href, ...rest }: Props = $props();
</script>

{#if href}
	<a {href} aria-label={label} title={label}><Icon name={icon} size={20} /></a>
{:else}
	<button type="button" aria-label={label} title={label} {...rest}><Icon name={icon} size={20} /></button>
{/if}

<style>
	a, button {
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
	a:hover, button:hover { background: var(--hover); }
</style>
