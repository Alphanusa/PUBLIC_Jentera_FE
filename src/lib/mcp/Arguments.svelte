<script lang="ts">
	import Command from '#lib/ui/Command.svelte';

	/** Everything that a call sends to a tool, as JSON. */
	let { value }: { value: string } = $props();

	/** Text is shown as it is written, because code in one long JSON string cannot be read. */
	const parts = $derived.by((): [string, string][] => {
		try {
			const read: unknown = JSON.parse(value);
			if (read && typeof read === 'object' && !Array.isArray(read)) {
				return Object.entries(read).map(([key, item]) => [key, typeof item === 'string' ? item : JSON.stringify(item, null, 2)]);
			}
		} catch {
			// Shown below as it came.
		}
		return [['Isi', value]];
	});
</script>

{#if parts.length}
	<dl>
		{#each parts as [key, text] (key)}
			<div>
				<dt class="caption mono">{key}</dt>
				<dd><Command value={text} lines /></dd>
			</div>
		{/each}
	</dl>
{:else}
	<p class="caption">Tanpa isi tambahan.</p>
{/if}

<style>
	dl { display: flex; flex-direction: column; gap: var(--space-2); max-height: 360px; overflow: auto; }
	dd { margin: 0; }
</style>
