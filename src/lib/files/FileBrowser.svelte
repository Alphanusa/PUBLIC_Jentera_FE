<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type FileList, type RemoteFile, type Server } from '#lib/api/client.ts';
	import { connection } from '#lib/connection.ts';
	import { openTerminal } from '#lib/session/open.ts';
	import { size, when } from '#lib/text.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Menu, { type Item } from '#lib/ui/Menu.svelte';
	import type { IconName } from '#lib/ui/icons.ts';
	import ModeDialog from './ModeDialog.svelte';
	import { outside } from './outside.svelte';
	import PathDialog from './PathDialog.svelte';
	import { base, crumbs, fileHref, join, modeText, nameProblem, parent } from './path';
	import Uploads from './Uploads.svelte';
	import { uploads } from './queue.svelte';

	/** The folder comes from the address, so the back button walks back through folders. */
	let { server, path }: { server: Server; path: string } = $props();

	let list = $state.raw<FileList>();
	let found = $state.raw<FileList>();
	let query = $state('');
	let over = $state(false);
	let picker = $state<HTMLInputElement>();
	type Which = 'folder' | 'file' | 'rename' | 'move' | 'copy' | 'mode' | 'delete';
	let dialog = $state.raw<{ which: Which; file?: RemoteFile }>();
	const loading = new Action();
	const searching = new Action();
	const opening = new Action();
	let run = 0;

	const params = $derived({ path: { id: server.id } });
	const here = $derived(list?.path ?? path);
	const shown = $derived(found ?? list);
	const windows = $derived(server.platform === 'windows');

	async function load() {
		const current = ++run;
		// Not an `Action.run` on the shared one: a new folder must not wait for the old one.
		const request = new Action();
		loading.busy = true;
		await request.run(async () => {
			const query = path ? { path } : {};
			const { data } = await call(api.GET('/v1/servers/{id}/files', { params: { ...params, query } }));
			if (current === run) list = data;
		});
		if (current !== run) return;
		loading.busy = false;
		loading.error = request.error;
	}

	$effect(() => {
		void [server.id, path];
		untrack(() => {
			list = found = undefined;
			query = '';
			void load();
		});
	});
	$effect(() => uploads.ondone((id, folder) => { if (id === server.id && folder === here) void load(); }));

	async function search(event: SubmitEvent) {
		event.preventDefault();
		const q = query.trim();
		if (!q) return void (found = undefined);
		const from = here;
		await searching.run(async () => {
			const { data } = await call(api.GET('/v1/servers/{id}/files/search', { params: { ...params, query: { path: from, q } } }));
			if (from === here) found = data;
		});
	}

	/** Runs one change and shows the folder as it is afterwards. */
	async function change(request: Promise<unknown>) {
		await request;
		found = undefined;
		await load();
	}
	const move = (from: RemoteFile, to: string, overwrite: boolean) =>
		change(call(api.POST('/v1/servers/{id}/files/move', { params, body: { from: from.path, to, overwrite } })));
	const copy = (from: RemoteFile, to: string, overwrite: boolean) =>
		change(call(api.POST('/v1/servers/{id}/files/copy', { params, body: { from: from.path, to, overwrite } })));

	const isFolder = (file: RemoteFile) => file.type === 'directory' || file.target_type === 'directory';
	const isFile = (file: RemoteFile) => file.type === 'file' || file.target_type === 'file';
	const icon = (file: RemoteFile): IconName => (isFolder(file) ? 'folder' : isFile(file) ? 'draft' : 'link');
	const download = (file: RemoteFile) =>
		connection.download(`/v1/servers/${server.id}/files/content?${new URLSearchParams({ path: file.path, download: 'true' })}`);

	function actions(file: RemoteFile): Item[] {
		const ask = (which: Which) => () => (dialog = { which, file });
		const open: Item[] = [
			{ label: 'Edit', icon: 'description', onclick: () => void goto(fileHref(server.id, parent(file.path), file.path)) },
			...(outside.available
				? [{ label: `Buka di ${outside.editor}`, icon: 'open_in_new', onclick: () => void opening.run(() => outside.open(server.id, file.path)) } as const]
				: []),
			{ label: 'Unduh', icon: 'download', onclick: () => download(file) }
		];
		return [
			...(isFile(file) ? open : []),
			{ label: 'Ganti nama', icon: 'edit', onclick: ask('rename') },
			{ label: 'Pindahkan', icon: 'drive_file_move', onclick: ask('move') },
			{ label: 'Salin', icon: 'content_copy', onclick: ask('copy') },
			...(windows || file.type === 'symlink' ? [] : [{ label: 'Ubah izin', icon: 'key', onclick: ask('mode') } as const]),
			{ label: 'Hapus', icon: 'delete', danger: true, onclick: ask('delete') }
		];
	}

	const fullPath = (value: string) => (value.startsWith('/') ? undefined : 'Isi path lengkap, diawali /');

	function drop(event: DragEvent) {
		event.preventDefault();
		over = false;
		if (!list || !event.dataTransfer) return;
		// A dropped folder arrives as an unreadable file, so only real files are taken.
		const files = [...event.dataTransfer.items]
			.filter((item) => item.kind === 'file' && !item.webkitGetAsEntry()?.isDirectory)
			.map((item) => item.getAsFile())
			.filter((file) => file !== null);
		uploads.add(server.id, here, files);
	}
</script>

<div class="bar">
	<nav aria-label="Folder">
		{#each here ? crumbs(here) : [] as crumb, i (crumb.path)}
			{#if i > 1}<span class="muted" aria-hidden="true">/</span>{/if}
			<a class="mono" href={fileHref(server.id, crumb.path)} aria-current={crumb.path === here ? 'page' : undefined}>{crumb.name}</a>
		{/each}
	</nav>
	<form role="search" onsubmit={search}>
		<input type="search" placeholder="Cari nama di folder ini" aria-label="Cari nama file di folder ini" bind:value={query} oninput={() => { if (!query) found = undefined; }} />
		<Button icon="search" type="submit" busy={searching.busy} disabled={!list}>Cari</Button>
	</form>
</div>
<div class="row">
	<Button kind="primary" icon="upload" disabled={!list} onclick={() => picker?.click()}>Unggah file</Button>
	<Button icon="create_new_folder" disabled={!list} onclick={() => (dialog = { which: 'folder' })}>Folder baru</Button>
	<Button icon="add" disabled={!list} onclick={() => (dialog = { which: 'file' })}>File baru</Button>
	<Button icon="terminal" disabled={!list} busy={opening.busy} onclick={() => opening.run(() => openTerminal({ server_id: server.id, working_directory: here }))}>Terminal di sini</Button>
	<Button kind="ghost" icon="refresh" busy={loading.busy} onclick={load}>Muat ulang</Button>
	<input
		bind:this={picker}
		type="file"
		multiple
		hidden
		onchange={(event) => {
			uploads.add(server.id, here, event.currentTarget.files ?? []);
			event.currentTarget.value = '';
		}}
	/>
</div>

<Uploads />
{#if loading.error}
	<Alert tone="danger" title={loading.error}>
		{#if path}<a href={fileHref(server.id)}>Ke folder home</a>{/if}
	</Alert>
{/if}
{#if searching.error}<Alert tone="danger" title={searching.error} />{/if}
{#if opening.error}<Alert tone="danger" title={opening.error} />{/if}
{#if found}
	<p class="row muted">
		{found.entries.length} hasil untuk "{query}" di dalam {here}{found.truncated ? '. Pencarian berhenti lebih awal, jadi mungkin masih ada yang lain.' : ''}
		<Button kind="ghost" icon="close" onclick={() => { found = undefined; query = ''; }}>Tutup hasil</Button>
	</p>
{:else if list?.truncated}
	<Alert tone="info" title="Isi folder ini terlalu banyak">Hanya 5.000 yang tampil. Pakai pencarian untuk menemukan sisanya.</Alert>
{/if}

{#if shown}
	<div
		class={['panel', 'list', { over }]}
		role="group"
		aria-label="Isi folder {here}"
		ondragover={(event) => { event.preventDefault(); over = true; }}
		ondragleave={() => (over = false)}
		ondrop={drop}
	>
		<table>
			<thead><tr><th>Nama</th><th>Ukuran</th><th>Diubah</th><th>Izin</th><th><span class="sr">Tindakan</span></th></tr></thead>
			<tbody>
				{#each shown.entries as file (file.path)}
					<tr>
						<td>
							<span class={['name', { folder: isFolder(file) }]}>
								<Icon name={icon(file)} />
								<span>
									{#if isFolder(file)}<a href={fileHref(server.id, file.path)}>{file.name}</a>
									{:else if isFile(file)}<a href={fileHref(server.id, parent(file.path), file.path)}>{file.name}</a>
									{:else}{file.name}{/if}
									{#if found}<span class="caption mono">{parent(file.path)}</span>{/if}
									{#if file.type === 'symlink'}
										<span class="caption mono">{file.target ?? '?'}{file.target_type ? '' : ', tujuannya tidak ada'}</span>
									{/if}
								</span>
							</span>
						</td>
						<td class="muted">{isFolder(file) ? '' : size(file.size)}</td>
						<td class="muted">{when(file.modified_at)}</td>
						<td class="mono muted">{windows ? '' : modeText(file.mode)}</td>
						<td class="action"><Menu label={file.name} items={actions(file)} /></td>
					</tr>
				{:else}
					<tr><td colspan="5" class="muted">{found ? 'Tidak ada yang cocok.' : 'Folder ini kosong. Tarik file ke sini untuk mengunggah.'}</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else if !loading.error}
	<p class="muted" role="status">Memuat isi folder</p>
{/if}

{#if dialog}
	{const { which, file } = $derived(dialog)}
	{const onclose = () => (dialog = undefined)}
	{#if which === 'folder'}
		<PathDialog title="Folder baru" field="Nama folder" label="Buat" icon="create_new_folder" value="" check={nameProblem} {onclose}
			onconfirm={(name) => change(call(api.POST('/v1/servers/{id}/files/mkdir', { params, body: { path: join(here, name) } })))} />
	{:else if which === 'file'}
		<PathDialog title="File baru" field="Nama file" label="Buat" icon="add" value="" check={nameProblem} {onclose}
			onconfirm={(name) => change(call(api.PUT('/v1/servers/{id}/files/content', {
				params: { ...params, query: { path: join(here, name) } },
				body: '',
				headers: { 'Content-Type': 'application/octet-stream' },
				bodySerializer: (body) => body
			})))} />
	{:else if file && which === 'rename'}
		<PathDialog title="Ganti nama {file.name}" field="Nama baru" label="Simpan" icon="check" value={file.name} check={nameProblem} canReplace {onclose}
			onconfirm={(name, overwrite) => move(file, join(parent(file.path), name), overwrite)} />
	{:else if file && which === 'move'}
		<PathDialog title="Pindahkan {file.name}" field="Path tujuan" hint="Path lengkap, termasuk namanya" label="Pindahkan" icon="drive_file_move" value={file.path} check={fullPath} canReplace {onclose}
			onconfirm={(to, overwrite) => move(file, to, overwrite)} />
	{:else if file && which === 'copy'}
		<PathDialog title="Salin {file.name}" field="Path tujuan" hint="Path lengkap, termasuk namanya" label="Salin" icon="content_copy" value={join(parent(file.path), `salinan-${base(file.path)}`)} check={fullPath} canReplace {onclose}
			onconfirm={(to, overwrite) => copy(file, to, overwrite)} />
	{:else if file && which === 'mode'}
		<ModeDialog {file} {onclose} onconfirm={(mode) => change(call(api.POST('/v1/servers/{id}/files/chmod', { params, body: { path: file.path, mode } })))} />
	{:else if file && which === 'delete'}
		<ActionDialog title="Hapus {file.name}?" label="Hapus" icon="delete" danger {onclose}
			onconfirm={() => change(call(api.POST('/v1/servers/{id}/files/delete', { params, body: { path: file.path, recursive: file.type === 'directory' } })))}>
			<p class="mono path">{file.path}</p>
			<p class="muted">
				{file.type === 'directory' ? 'Folder ini dan semua isinya dihapus.' : file.type === 'symlink' ? 'Hanya tautannya yang dihapus, tujuannya tidak.' : 'File ini dihapus.'}
				Tidak ada tempat sampah, jadi tidak bisa dikembalikan.
			</p>
		</ActionDialog>
	{/if}
{/if}

<style>
	.bar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--space-3); }
	nav { display: flex; flex: 1 1 260px; flex-wrap: wrap; align-items: center; gap: var(--space-1); min-width: 0; }
	nav a { padding: 2px 4px; overflow-wrap: anywhere; }
	nav a[aria-current] { color: var(--text); }
	form { display: flex; flex: 0 1 380px; gap: var(--space-2); }
	form input { flex: 1; min-width: 0; height: var(--control-md); padding: 0 11px; border: 1px solid var(--border); background: var(--surface); }
	.list { padding: 0; overflow-x: auto; }
	.over { border-color: var(--brand); background: var(--brand-subtle); }
	table { width: 100%; border-collapse: collapse; }
	th { padding: var(--space-3) var(--space-4); text-align: left; font: 600 12px/1.4 var(--font-sans); color: var(--text-secondary); }
	td { height: 48px; padding: 0 var(--space-4); white-space: nowrap; }
	td:first-child { width: 100%; white-space: normal; }
	tbody tr:hover { background: var(--hover); }
	.name { display: flex; align-items: center; gap: var(--space-3); }
	.name > span:last-child { min-width: 0; overflow-wrap: anywhere; }
	.name a { color: var(--text); font-weight: 500; }
	.name a:hover { color: var(--brand); }
	.name .caption { display: block; }
	.folder > :global(span:first-child) { color: var(--brand); }
	.action { padding: 0 var(--space-2); text-align: right; }
	.path { overflow-wrap: anywhere; }
	.sr { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }

	@media (max-width: 800px) {
		th:nth-child(n + 2), td:nth-child(3), td:nth-child(4) { display: none; }
		td { padding: 0 var(--space-3); }
	}
</style>
