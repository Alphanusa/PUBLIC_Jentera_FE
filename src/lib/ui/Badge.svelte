<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Tone } from './tone';

	let { tone, children }: { tone: Tone; children: Snippet } = $props();
</script>

<span class={tone}>{@render children()}</span>

<style>
	span {
		display: inline-block;
		padding: var(--space-1) 10px;
		font: 600 12px/1.4 var(--font-sans);
		white-space: nowrap;
	}
	.success { color: var(--success); background: var(--success-subtle); }
	.warning { color: var(--warning); background: var(--warning-subtle); }
	.danger { color: var(--danger); background: var(--danger-subtle); }
	.info { color: var(--info); background: var(--info-subtle); }
	.neutral { color: var(--text-secondary); background: var(--hover); }
</style>
