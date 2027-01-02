<script lang="ts">
	import type { AIResult } from '#lib/api/client.ts';
	import { fileHref, parent } from '#lib/files/path.ts';
	import { resultKinds } from '#lib/labels.ts';
	import { user } from '#lib/user.svelte.ts';

	/** What an agent says that it left behind. server is where its files are. */
	let { results, server }: { results: AIResult[]; server: string } = $props();

	/** The full path at the start of a text, which has no space, and the rest. */
	const split = (text: string) => /^(\/\S+)(.*)$/.exec(text);
</script>

<ul>
	{#each results as { kind, text }, i (i)}
		{const file = $derived(kind === 'file' && user.can('session:control') ? split(text) : null)}
		<li>
			<span class="caption">{resultKinds[kind]}</span>
			<!-- It comes from an AI, so only web pages are opened, and always in a separate tab. -->
			{#if kind === 'pr' && /^https?:\/\//.test(text)}<a href={text} target="_blank" rel="noopener noreferrer">{text}</a>
			{:else if file}<span><a href={fileHref(server, parent(file[1]), file[1])}>{file[1]}</a>{file[2]}</span>
			{:else}<span>{text}</span>{/if}
		</li>
	{/each}
</ul>

<style>
	ul { display: flex; flex-direction: column; gap: var(--space-2); margin-top: var(--space-2); padding: 0; list-style: none; }
	li { display: flex; align-items: baseline; gap: var(--space-3); }
	li > :first-child { flex: 0 0 84px; }
	li > :last-child { min-width: 0; overflow-wrap: anywhere; }
</style>
