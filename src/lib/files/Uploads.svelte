<script lang="ts">
	import { size } from '#lib/text.ts';
	import Button from '#lib/ui/Button.svelte';
	import Status from '#lib/ui/Status.svelte';
	import ToolButton from '#lib/ui/ToolButton.svelte';
	import type { IconName } from '#lib/ui/icons.ts';
	import type { Tone } from '#lib/ui/tone.ts';
	import { uploads, type UploadState } from './uploads.svelte';

	const looks: Record<UploadState, { label: string; tone: Tone; icon: IconName }> = {
		waiting: { label: 'Antre', tone: 'neutral', icon: 'schedule' },
		sending: { label: 'Mengunggah', tone: 'info', icon: 'upload' },
		retrying: { label: 'Koneksi putus, mencoba lagi', tone: 'warning', icon: 'hourglass_top' },
		done: { label: 'Selesai', tone: 'success', icon: 'check_circle' },
		exists: { label: 'Sudah ada file dengan nama ini', tone: 'warning', icon: 'warning' },
		failed: { label: 'Gagal', tone: 'danger', icon: 'error' }
	};

	// Closing the page stops an upload, which nobody expects.
	function warn(event: BeforeUnloadEvent) {
		if (uploads.busy) event.preventDefault();
	}
</script>

<svelte:window onbeforeunload={warn} />

{#if uploads.items.length}
	<section class="panel" aria-label="Unggahan">
		{#each uploads.items as item (item.key)}
			{const look = $derived(looks[item.state])}
			<div class="item">
				<div class="text">
					<span class="name">{item.file.name}</span>
					<Status tone={look.tone} icon={look.icon}>{look.label}</Status>
					{#if item.state === 'failed'}<span class="caption">{item.error}</span>{/if}
				</div>
				{#if item.active}
					<progress max={item.file.size || 1} value={item.sent} aria-label="Unggahan {item.file.name}"></progress>
				{/if}
				<span class="caption">{size(item.active ? item.sent : item.file.size)}{item.active ? ` dari ${size(item.file.size)}` : ''}</span>
				{#if item.state === 'exists'}
					<Button icon="upload" onclick={() => uploads.retry(item, true)}>Timpa</Button>
				{:else if item.state === 'failed'}
					<Button icon="refresh" onclick={() => uploads.retry(item, item.overwrite)}>Coba lagi</Button>
				{/if}
				<ToolButton icon="close" label="{item.active ? 'Batalkan' : 'Tutup'} {item.file.name}" onclick={() => uploads.remove(item)} />
			</div>
		{/each}
	</section>
{/if}

<style>
	section { padding: var(--space-2) var(--space-4); }
	.item { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-2) var(--space-4); min-height: 52px; }
	.text { display: flex; flex: 1 1 220px; flex-wrap: wrap; align-items: center; gap: 2px var(--space-3); min-width: 0; }
	.name { font-weight: 500; overflow-wrap: anywhere; }
	progress { flex: 0 1 200px; height: 6px; accent-color: var(--brand); }
</style>
