<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import type { IconName } from './icons';
	import type { Tone } from './tone';

	let { tone, icon, children }: { tone: Tone; icon: IconName; children: Snippet } = $props();
</script>

<span class={tone}><Icon name={icon} size={16} />{@render children()}</span>

<style>
	span {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		font: 600 12px/1.4 var(--font-sans);
	}
	.success { color: var(--success); }
	.warning { color: var(--warning); }
	.danger { color: var(--danger); }
	.info { color: var(--info); }
	.neutral { color: var(--text-secondary); }
</style>
