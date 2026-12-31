<script lang="ts">
	import { revealHidden } from '#lib/text.ts';

	/** `lines` shows line breaks and tabs as such, for text that is no command. */
	let { value, lines = false }: { value: string; lines?: boolean } = $props();
	const spaces: Record<string, string> = { 'U+000A': '\n', 'U+0009': '\t' };
	const segments = $derived(
		revealHidden(value).map((part) => (lines && part.hidden && spaces[part.text] ? { text: spaces[part.text]!, hidden: false } : part))
	);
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
