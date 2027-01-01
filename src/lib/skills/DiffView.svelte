<script lang="ts">
	import { revealHidden } from '#lib/text.ts';
	import { diffLines, type Change } from './skill';

	/** The change of one file, line by line. Characters that hide or reorder text are shown by their code. */
	let { change }: { change: Change } = $props();
	const marks = { same: ' ', added: '+', removed: '-' };
	const lines = $derived(diffLines(change.before, change.after));
	// Tabs are common in code and hide nothing.
	const parts = (text: string) => revealHidden(text.replaceAll('\t', '    '));
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<pre aria-label="Perubahan {change.path}" tabindex="0">{#each lines as line, i (i)}<span class={line.kind}>{marks[line.kind]} {#each parts(line.text) as part, j (j)}{#if part.hidden}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}
</span>{/each}</pre>

<style>
	pre { flex: 1; min-height: 320px; max-height: 70vh; margin: 0; padding: var(--space-3) 0; overflow: auto; border: 1px solid var(--border); background: var(--bg); font: 400 13px/1.6 var(--font-mono); font-variant-ligatures: none; }
	span { display: block; min-width: max-content; padding: 0 var(--space-3); }
	.added { background: var(--success-subtle); color: var(--success); }
	.removed { background: var(--danger-subtle); color: var(--danger); }
	mark { background: var(--warning); color: var(--bg); }
</style>
