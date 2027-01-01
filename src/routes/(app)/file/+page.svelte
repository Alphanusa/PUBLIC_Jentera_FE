<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import FileBrowser from '#lib/files/FileBrowser.svelte';
	import FileEditor from '#lib/files/FileEditor.svelte';
	import Outside from '#lib/files/Outside.svelte';
	import { outside } from '#lib/files/editing.svelte.ts';
	import { fileHref } from '#lib/files/path.ts';
	import { serverLook } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Select from '#lib/ui/Select.svelte';
	import { user } from '#lib/user.svelte.ts';

	const query = $derived(page.url.searchParams);
	const servers = $derived([...live.servers.values()].sort((a, b) => a.name.localeCompare(b.name)));
	const server = $derived(
		live.servers.get(query.get('server') ?? '') ?? servers.find((s) => s.status === 'connected') ?? servers[0]
	);
	const options = $derived(
		servers.map((s) => ({ value: s.id, label: s.status === 'connected' ? s.name : `${s.name}, ${serverLook(s).label.toLowerCase()}` }))
	);
	const opened = $derived(query.get('buka'));
</script>

<div class="page">
	<PageHead title="File" subtitle="Lihat, ubah, unggah, dan unduh file di server">
		{#snippet actions()}
			{#if server}
				<div class="server"><Select bare label="Server" {options} bind:value={() => server.id, (id) => void goto(fileHref(id))} /></div>
			{/if}
		{/snippet}
	</PageHead>
	{#if outside.available}<Outside />{/if}
	{#if !user.can('session:control')}
		<Alert tone="warning" title="Akunmu tidak punya izin membuka file">Izin yang dibutuhkan: session:control.</Alert>
	{:else if !live.loaded}
		{#if !live.failure}<p class="muted" role="status">Memuat server</p>{/if}
	{:else if !server}
		<p class="panel muted">Belum ada server. Tambahkan dulu dari halaman Server.</p>
	{:else if server.status !== 'connected'}
		<Alert tone="warning" title="{server.name} belum terhubung">File bisa dibuka setelah servernya terhubung lagi.</Alert>
	{:else if opened}
		{#key `${server.id} ${opened}`}<FileEditor server={server.id} path={opened} />{/key}
	{:else}
		<FileBrowser {server} path={query.get('path') ?? ''} />
	{/if}
</div>

<style>
	.page { min-height: 100%; }
	.server { width: 240px; }
</style>
