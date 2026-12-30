<script lang="ts">
	import Icon from './Icon.svelte';

	type Props = { value: string; label?: string; large?: boolean };
	let { value, label = 'Salin perintah', large = false }: Props = $props();
	let copied = $state<boolean>();

	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
			copied = true;
		} catch {
			// The clipboard needs HTTPS and permission; the text stays selectable.
			copied = false;
		}
	}
</script>

<div>
	<code class={{ large }}>{value}</code>
	<button type="button" onclick={copy} aria-label={label} title={label}>
		<Icon name={copied ? 'check' : 'content_copy'} size={20} />
	</button>
</div>
<span class="caption" role="status">
	{#if copied}Tersalin{:else if copied === false}Tidak bisa menyalin otomatis. Pilih teksnya, lalu salin.{/if}
</span>

<style>
	div { display: flex; align-items: center; border: 1px solid var(--brand); background: var(--bg); }
	code {
		flex: 1;
		min-width: 0;
		padding: var(--space-4);
		font: 400 13px/1.6 var(--font-mono);
		font-variant-ligatures: none;
		overflow-wrap: anywhere;
		user-select: all;
	}
	.large { font-size: 24px; color: var(--brand); }
	button {
		display: grid;
		place-items: center;
		width: var(--control-md);
		height: var(--control-md);
		margin-right: var(--space-2);
		border: 0;
		background: none;
		color: var(--text-secondary);
		cursor: pointer;
	}
	[role='status']:empty { display: none; }
</style>
