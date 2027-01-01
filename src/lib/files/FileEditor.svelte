<script lang="ts">
	import { beforeNavigate, goto } from '$app/navigation';
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call, raw } from '#lib/api/client.ts';
	import { connection } from '#lib/connection.ts';
	import { size } from '#lib/text.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Status from '#lib/ui/Status.svelte';
	import ToolButton from '#lib/ui/ToolButton.svelte';
	import { outside } from './editing.svelte';
	import { base, fileHref, parent, readText, writeText } from './path';

	/** One file. The parent recreates this component when the file changes. */
	let { server, path }: { server: string; path: string } = $props();

	/** The largest file the backend saves in one piece. */
	const limit = 2 * 1024 * 1024;

	let text = $state('');
	let original = $state('');
	let eol = $state<'\n' | '\r\n'>('\n');
	let etag = $state<string>();
	let view = $state<'loading' | 'text' | 'other'>('loading');
	let blocked = $state<string>();
	let large = $state(false);
	let conflict = $state(false);
	let leaving = $state<string>();
	const loading = new Action();
	const saving = new Action();
	const opening = new Action();
	const dirty = $derived(view === 'text' && text !== original);
	const params = $derived({ path: { id: server }, query: { path } });

	const load = () =>
		loading.run(async () => {
			const stat = (await call(api.GET('/v1/servers/{id}/files/stat', { params }))).data;
			blocked = undefined;
			large = stat.size > limit;
			if (large) {
				view = 'other';
				blocked = `File ini ${size(stat.size)}, terlalu besar untuk dibuka di sini. Unduh untuk melihatnya.`;
				return;
			}
			let tag: string | null = null;
			const request = api.GET('/v1/servers/{id}/files/content', { params, parseAs: 'arrayBuffer' });
			const bytes = await call(request, new ArrayBuffer(0));
			tag = (await request).response.headers.get('etag');
			const read = readText(bytes);
			if (!read) {
				view = 'other';
				blocked = 'Isinya bukan teks UTF-8. Unduh untuk membukanya.';
				return;
			}
			text = original = read.text;
			etag = tag ?? undefined;
			if (read.eol === 'mixed') blocked = 'Akhiran barisnya campuran, jadi file ini hanya bisa dilihat di sini.';
			else eol = read.eol;
			view = 'text';
		});
	void load();

	const save = (overwrite = false) =>
		saving.run(async () => {
			const written = text;
			const blob = writeText(written, eol);
			if (blob.size > limit) throw new ApiError(0, 'file_too_large', `Paling besar ${size(limit)}. Unggah file ini dari halaman File.`);
			const match = overwrite ? '*' : etag;
			const request = api.PUT('/v1/servers/{id}/files/content', {
				params: { ...params, header: match ? { 'If-Match': match } : {} },
				body: blob as unknown as string,
				...raw
			});
			try {
				await call(request);
			} catch (error) {
				if (!(error instanceof ApiError) || error.code !== 'file_changed') throw error;
				conflict = true;
				return;
			}
			etag = (await request).response.headers.get('etag') ?? undefined;
			original = written;
			conflict = false;
		});

	async function reread() {
		await load();
		if (loading.error) throw new ApiError(0, 'reload_failed', loading.error);
		conflict = false;
	}

	beforeNavigate((navigation) => {
		if (!dirty || leaving) return;
		navigation.cancel();
		if (navigation.type !== 'leave' && navigation.to) leaving = navigation.to.url.pathname + navigation.to.url.search;
	});

	function keys(event: KeyboardEvent) {
		if ((event.ctrlKey || event.metaKey) && event.key === 's') {
			event.preventDefault();
			if (dirty && !blocked) void save();
		}
	}
</script>

<svelte:window onkeydown={keys} />

<section class="panel" aria-label={base(path)}>
	<header>
		<ToolButton icon="arrow_back" label="Ke folder" href={fileHref(server, parent(path))} />
		<div>
			<h2>{base(path)}</h2>
			<p class="caption mono">{path}</p>
		</div>
		{#if dirty}<Status tone="warning" icon="edit">Belum disimpan</Status>{/if}
		<ToolButton icon="download" label="Unduh" onclick={() => connection.download(`/v1/servers/${server}/files/content?${new URLSearchParams({ path, download: 'true' })}`)} />
		{#if outside.available && view !== 'loading' && !large}
			<Button icon="open_in_new" disabled={dirty} title={dirty ? 'Simpan dulu perubahanmu di sini' : undefined} busy={opening.busy} onclick={() => opening.run(() => outside.open(server, path))}>
				Buka di {outside.editor}
			</Button>
		{/if}
		{#if view === 'text' && !blocked}
			<Button kind="primary" icon="save" disabled={!dirty} busy={saving.busy} onclick={() => save()}>Simpan</Button>
		{/if}
	</header>
	{#if loading.error}
		<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
	{/if}
	{#if saving.error}
		<Alert tone="danger" title={saving.error}>
			Perubahanmu masih ada di sini.
			{#if saving.code === 'file_permission_denied'}User Jentera di server tidak boleh mengubah file ini atau foldernya. File milik root hanya bisa diubah lewat terminal, dengan izin sudo.{/if}
		</Alert>
	{/if}
	{#if opening.error}<Alert tone="danger" title={opening.error} />{/if}
	{#if blocked}<Alert tone="info" title={blocked} />{/if}
	{#if view === 'text'}
		<textarea aria-label="Isi {base(path)}" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" readonly={!!blocked} bind:value={text}></textarea>
	{:else if view === 'loading' && !loading.error}
		<p class="muted" role="status">Memuat file</p>
	{/if}
</section>

{#if conflict}
	<Dialog title="File ini berubah di server" tone="warning" onclose={() => (conflict = false)}>
		<p class="muted">
			Ada yang mengubah {base(path)} setelah kamu membukanya, mungkin AI. Perubahanmu belum disimpan. Kalau ditimpa, perubahan
			mereka hilang. Kalau dimuat ulang, perubahanmu yang hilang.
		</p>
		{#if saving.error ?? loading.error}<Alert tone="danger" title={saving.error ?? loading.error ?? ''} />{/if}
		{#snippet actions()}
			<Button kind="ghost" icon="close" onclick={() => (conflict = false)}>Kembali</Button>
			<Button icon="refresh" busy={loading.busy} onclick={() => reread().catch(() => {})}>Muat ulang</Button>
			<Button kind="danger" icon="save" busy={saving.busy} onclick={() => save(true)}>Timpa</Button>
		{/snippet}
	</Dialog>
{/if}
{#if leaving}
	{const target = $derived(leaving)}
	<ActionDialog title="Buang perubahan?" label="Buang" icon="delete" danger onconfirm={() => goto(target)} onclose={() => (leaving = undefined)}>
		<p class="muted">Perubahan di {base(path)} belum disimpan.</p>
	</ActionDialog>
{/if}

<style>
	section { display: flex; flex: 1; flex-direction: column; gap: var(--space-3); min-height: 0; padding: var(--space-3); }
	header { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); }
	header > div { flex: 1 1 200px; min-width: 0; overflow-wrap: anywhere; }
	h2 { font-size: 16px; }
	textarea { flex: 1; min-height: 320px; width: 100%; padding: var(--space-3); border: 1px solid var(--border); background: var(--bg); font: 400 13px/1.6 var(--font-mono); font-variant-ligatures: none; tab-size: 4; resize: none; }
</style>
