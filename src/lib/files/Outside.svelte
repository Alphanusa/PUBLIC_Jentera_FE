<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { ApiError } from '#lib/api/client.ts';
	import { live } from '#lib/live.svelte.ts';
	import { when } from '#lib/text.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Status from '#lib/ui/Status.svelte';
	import type { IconName } from '#lib/ui/icons.ts';
	import type { Tone } from '#lib/ui/tone.ts';
	import { outside, type OutsideFile, type OutsideState } from './editing.svelte';
	import { base } from './path';

	const looks: Record<OutsideState, { label: string; tone: Tone; icon: IconName }> = {
		open: { label: 'Belum ada perubahan', tone: 'neutral', icon: 'edit' },
		saving: { label: 'Menyimpan ke server', tone: 'info', icon: 'upload' },
		saved: { label: 'Tersimpan ke server', tone: 'success', icon: 'check_circle' },
		retrying: { label: 'Belum tersimpan, dicoba lagi', tone: 'warning', icon: 'hourglass_top' },
		changed: { label: 'Berubah di server, belum tersimpan', tone: 'warning', icon: 'warning' },
		failed: { label: 'Belum tersimpan', tone: 'danger', icon: 'error' }
	};

	let conflict = $state.raw<OutsideFile>();
	let discarding = $state.raw<OutsideFile>();
	const action = new Action();

	$effect(() => outside.watch());

	const act = (file: OutsideFile, what: 'save' | 'overwrite' | 'reload') => action.run(() => outside.act(file, what));
	const finish = (file: OutsideFile) =>
		action.run(async () => {
			try {
				await outside.finish(file);
			} catch (error) {
				if (!(error instanceof ApiError) || error.code !== 'unsent') throw error;
				discarding = file;
			}
		});
	async function resolve(file: OutsideFile, what: 'overwrite' | 'reload') {
		if (await act(file, what)) conflict = undefined;
	}
</script>

{#if outside.files.length}
	<section class="panel" aria-label="Dibuka di {outside.editor}">
		<p class="caption">Dibuka di {outside.editor}. Setiap kali disimpan di sana, file di server ikut berubah.</p>
		{#each outside.files as file (file.id)}
			{const look = $derived(looks[file.state])}
			<div class="item">
				<div class="text">
					<span class="name">{base(file.path)}</span>
					<Status tone={look.tone} icon={look.icon}>{look.label}{file.state === 'saved' && file.saved_at ? `, ${when(file.saved_at)}` : ''}</Status>
					<span class="caption mono path">{file.server.startsWith('skill:') ? 'Skill' : (live.servers.get(file.server)?.name ?? 'Server')}: {file.path}</span>
					{#if file.code === 'file_permission_denied'}
						<span class="caption">User Jentera di server tidak boleh mengubah file ini atau foldernya. File milik root hanya bisa diubah lewat terminal, dengan izin sudo.</span>
					{:else if file.error && file.state !== 'changed'}<span class="caption">{file.error}.</span>{/if}
				</div>
				{#if file.state === 'changed'}
					<Button icon="warning" onclick={() => (conflict = file)}>Pilih versi</Button>
				{:else if file.state === 'failed' || file.state === 'retrying'}
					<Button icon="refresh" busy={action.busy} onclick={() => act(file, 'save')}>{file.code === 'emptied' ? 'Simpan kosong' : 'Coba lagi'}</Button>
				{/if}
				<Button kind="ghost" icon="check" busy={action.busy} aria-label="Selesai mengedit {base(file.path)}" onclick={() => finish(file)}>Selesai</Button>
			</div>
		{/each}
		{#if action.error && !conflict}<Alert tone="danger" title={action.error} />{/if}
	</section>
{/if}

{#if conflict}
	{const file = $derived(conflict)}
	<Dialog title="File ini berubah di server" tone="warning" onclose={() => (conflict = undefined)}>
		<p class="muted">
			Ada yang mengubah {base(file.path)} setelah kamu membukanya, mungkin AI. Kalau ditimpa, perubahan mereka hilang. Kalau
			memakai versi server, perubahanmu yang hilang.
		</p>
		{#if action.error}<Alert tone="danger" title={action.error} />{/if}
		{#snippet actions()}
			<Button kind="ghost" icon="close" onclick={() => (conflict = undefined)}>Kembali</Button>
			<Button icon="download" busy={action.busy} onclick={() => resolve(file, 'reload')}>Pakai versi server</Button>
			<Button kind="danger" icon="save" busy={action.busy} onclick={() => resolve(file, 'overwrite')}>Timpa</Button>
		{/snippet}
	</Dialog>
{/if}
{#if discarding}
	{const file = $derived(discarding)}
	<ActionDialog title="Buang perubahan?" label="Buang" icon="delete" danger onconfirm={() => outside.finish(file, true)} onclose={() => (discarding = undefined)}>
		<p class="muted">Perubahan terakhir di {base(file.path)} belum tersimpan ke server, dan salinannya di komputer ini dihapus.</p>
	</ActionDialog>
{/if}

<style>
	section { padding: var(--space-3) var(--space-4); }
	.item { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-2) var(--space-3); min-height: 52px; }
	.text { display: flex; flex: 1 1 260px; flex-wrap: wrap; align-items: center; gap: 2px var(--space-3); min-width: 0; }
	.name { font-weight: 500; overflow-wrap: anywhere; }
	.path { flex-basis: 100%; overflow-wrap: anywhere; }
</style>
