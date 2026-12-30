<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	type Props = { tone: 'warning' | 'danger' | 'info'; title: string; children?: Snippet };
	let { tone, title, children }: Props = $props();
	const icon = { warning: 'warning', danger: 'error', info: 'info' } as const;
</script>

<div class={tone} role={tone === 'danger' ? 'alert' : 'status'}>
	<Icon name={icon[tone]} size={20} />
	<div>
		<strong>{title}</strong>
		{#if children}<div class="body">{@render children()}</div>{/if}
	</div>
</div>

<style>
	[role] {
		--tone: var(--info);
		--tone-subtle: var(--info-subtle);
		display: flex;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--tone);
		background: linear-gradient(var(--tone-subtle), var(--tone-subtle)), var(--surface);
	}
	[role] > :global(span) { color: var(--tone); }
	.warning { --tone: var(--warning); --tone-subtle: var(--warning-subtle); }
	.danger { --tone: var(--danger); --tone-subtle: var(--danger-subtle); }
	strong { font-weight: 500; }
	.body {
		font-size: 12px;
		line-height: 1.4;
		color: var(--text-secondary);
		margin-top: 2px;
	}
</style>
