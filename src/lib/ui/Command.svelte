<script lang="ts">
	import { revealHidden } from '#lib/text.ts';

	let { value }: { value: string } = $props();
	const segments = $derived(revealHidden(value));
</script>

<!-- dir and unicode-bidi keep the visual order equal to the byte order. -->
<code dir="ltr">{#each segments as part, i (i)}{#if part.hidden}<mark title="Karakter tersembunyi">{part.text}</mark>{:else}{part.text}{/if}{/each}</code>

<style>
	code {
		display: block;
		padding: var(--space-4);
		border: 1px solid var(--border);
		background: var(--bg);
		font: 400 13px/1.6 var(--font-mono);
		font-variant-ligatures: none;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		unicode-bidi: bidi-override;
	}
	mark {
		margin: 0 2px;
		padding: 0 4px;
		color: var(--bg);
		background: var(--danger);
	}
</style>
