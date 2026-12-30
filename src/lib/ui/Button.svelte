<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon from './Icon.svelte';
	import type { IconName } from './icons';

	type Props = Omit<HTMLButtonAttributes, 'class'> & {
		kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
		icon?: IconName;
		href?: string;
		/** Opens another site in a new tab, which learns nothing about this page. */
		external?: boolean;
		busy?: boolean;
		children: Snippet;
	};
	let {
		kind = 'secondary', icon, href, external = false, busy = false, disabled, type = 'button', children, ...rest
	}: Props = $props();
</script>

{#if href}
	<a class={kind} {href} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined}>
		{#if icon}<Icon name={icon} />{/if}
		{@render children()}
	</a>
{:else}
	<button class={kind} {type} disabled={disabled || busy} aria-busy={busy} {...rest}>
		{#if icon}<Icon name={icon} />{/if}
		{@render children()}
	</button>
{/if}

<style>
	a,
	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		min-height: var(--control-md);
		padding: 0 var(--space-4);
		border: 1px solid transparent;
		background: none;
		font-weight: 500;
		white-space: nowrap;
		cursor: pointer;
	}
	.primary {
		background: var(--brand);
		color: var(--brand-on);
	}
	.primary:hover:not(:disabled) {
		background: var(--brand-hover);
	}
	.secondary {
		background: var(--surface);
		border-color: var(--border);
		color: var(--text);
	}
	.secondary:hover:not(:disabled),
	.ghost:hover:not(:disabled) {
		background-image: linear-gradient(var(--hover), var(--hover));
	}
	.ghost {
		color: var(--brand);
	}
	.danger {
		background: var(--danger);
		color: var(--bg);
	}
	button:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	button[aria-busy='true'] {
		cursor: progress;
	}
</style>
