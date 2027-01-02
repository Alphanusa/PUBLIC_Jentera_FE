<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Connection } from '#lib/api/client.ts';
	import { connection as jentera } from '#lib/connection.ts';
	import { now } from '#lib/clock.svelte.ts';
	import { live } from '#lib/live.svelte.ts';
	import GitHub from '#lib/git/GitHub.svelte';
	import { capabilityNames, folderNames, mcpNames, repoNames } from '#lib/mcp/access.ts';
	import AccessRequests from '#lib/mcp/AccessRequests.svelte';
	import EditConnection from '#lib/mcp/EditConnection.svelte';
	import McpList from '#lib/mcp/McpList.svelte';
	import Notices from '#lib/mcp/Notices.svelte';
	import { age, when } from '#lib/text.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import CopyCommand from '#lib/ui/CopyCommand.svelte';
	import Meta from '#lib/ui/Meta.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { user } from '#lib/user.svelte.ts';

	const address = jentera.url('/mcp');
	/** Only in the Local workspace: the program that AI apps on this computer start, instead of an address. */
	let command = $state<string>();
	const allowed = $derived(user.can('mcp:manage'));
	let connections = $state.raw<Connection[]>();
	let editing = $state.raw<Connection>();
	let cutting = $state.raw<Connection>();
	let telling = $state.raw<Connection>();
	let left = $state<{ name: string; sessions: number }>();
	const loading = new Action();
	const load = () => loading.run(async () => { connections = (await call(api.GET('/v1/connections'))).data; });
	if (user.can('mcp:manage')) void load();
	void call(api.GET('/v1/info')).then(({ data }) => (command = data.mcp_command), () => {});
	$effect(() => live.watch('connection', load));

	async function disconnect(item: Connection) {
		const { data } = await call(api.DELETE('/v1/connections/{id}', { params: { path: { id: item.id } } }));
		connections = connections?.filter((c) => c.id !== item.id);
		left = { name: item.label, sessions: data.active_sessions };
	}
	/** An app chooses its own name, so the address it came from is always shown with it. */
	const origin = (item: Connection) => item.app.host || 'alamat tidak diketahui';
</script>

<div class="page">
	<PageHead title="Koneksi" subtitle="Aplikasi AI yang boleh mengendalikan servermu, serta GitHub dan MCP yang boleh dipakainya" />
	{#if !allowed}
		<Alert tone="warning" title="Akunmu tidak punya izin mengatur koneksi">Izin yang dibutuhkan: mcp:manage.</Alert>
	{:else}
		<AccessRequests />
		<section class="panel stack">
			<h2>Sambungkan aplikasi AI</h2>
			{#if command}
				<p class="muted">Jalankan salah satu command ini di komputer ini. Jentera lalu menanyakan izinnya ke kamu.</p>
				<div><h3>Claude Code</h3><CopyCommand value="claude mcp add jentera-lokal -- {command}" /></div>
				<div><h3>Codex</h3><CopyCommand value="codex mcp add jentera-lokal -- {command}" /></div>
				<p class="caption">Hanya untuk aplikasi AI di komputer ini, selama aplikasi Jentera terbuka. ChatGPT dan Claude versi web tidak bisa memakainya.</p>
			{:else if !user.local}
				<p class="muted">Tempel link ini di ChatGPT, Claude, atau aplikasi lain. Jentera lalu menanyakan izinnya ke kamu.</p>
				<CopyCommand value={address} label="Salin link" />
				<details>
					<summary>Lebih suka terminal?</summary>
					<div class="stack">
						<div><h3>Claude Code</h3><CopyCommand value="claude mcp add --transport http jentera {address}" /></div>
						<div><h3>Codex</h3><CopyCommand value="codex mcp add jentera --url {address}" /></div>
					</div>
				</details>
			{/if}
		</section>
		{#if left}
			<Alert tone="info" title="{left.name} sudah diputus">
				{#if left.sessions}{left.sessions} sesi yang dibukanya masih berjalan di server. <a href="/sesi">Buka daftar sesi</a> untuk mengakhirinya.
				{:else}Tidak ada sesi yang ditinggalkannya.{/if}
			</Alert>
		{/if}
		<section class="panel">
			<h2>Sudah tersambung</h2>
			{#if loading.error}
				<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
			{/if}
			{#each connections ?? [] as item (item.id)}
				{const access = $derived(item.access)}
				<article aria-label={item.label}>
					<div class="app">
						<h3>{item.label}</h3>
						<p class="caption">{item.app.name === item.label ? '' : `${item.app.name}, `}{origin(item)}{item.owner.id === user.me?.id ? '' : `, milik ${item.owner.name}`}</p>
						{#if item.status === 'blocked'}
							<Status tone="warning" icon="lock">Ditahan, pemiliknya tidak punya izin</Status>
						{:else if item.last_used_at}
							{const idle = $derived(now() - Date.parse(item.last_used_at))}
							<Status tone={idle < 600_000 ? 'success' : 'neutral'} icon={idle < 600_000 ? 'check_circle' : 'schedule'}>
								{idle < 86_400_000 ? `Aktif ${age(idle)} lalu` : `Terakhir ${when(item.last_used_at)}`}
							</Status>
						{:else}
							<Status tone="neutral" icon="schedule">Belum pernah dipakai</Status>
						{/if}
					</div>
					<dl>
						<Meta label="Server yang boleh dibuka" value={access.all_servers ? 'Semua server' : access.servers.map((s) => s.name).join(', ') || 'Tidak ada'} />
						<Meta label="Folder" value={folderNames(access.folders)} />
						<Meta label="Yang boleh dilakukan" value={access.capabilities.map((c) => capabilityNames[c]).join(', ') || 'Tidak ada'} />
						<Meta label="MCP lain" value={mcpNames(access)} />
						<Meta label="Repo GitHub" value={repoNames(access)} />
						<Meta label="Sesi berjalan" value={String(item.active_sessions)} />
					</dl>
					<div class="row">
						<Button icon="tune" onclick={() => (editing = item)}>Ubah izin</Button>
						<Button kind="ghost" icon="history" onclick={() => (telling = item)}>Riwayat kabar</Button>
						<Button kind="ghost" icon="link_off" onclick={() => (cutting = item)}>Putuskan</Button>
					</div>
				</article>
			{:else}
				{#if connections}<p class="muted">Belum ada. Aplikasi AI muncul di sini setelah kamu mengizinkannya.</p>{/if}
			{/each}
		</section>
		<GitHub />
		<McpList />
	{/if}
</div>

{#if editing}
	<EditConnection connection={editing} onclose={() => (editing = undefined)} onsaved={(saved) => (connections = connections?.map((c) => (c.id === saved.id ? saved : c)))} />
{/if}
{#if telling}<Notices connection={telling} onclose={() => (telling = undefined)} />{/if}
{#if cutting}
	{const item = $derived(cutting)}
	<ActionDialog title="Putuskan {item.label}?" label="Putuskan" icon="link_off" danger onconfirm={() => disconnect(item)} onclose={() => (cutting = undefined)}>
		<p class="muted">
			Aplikasi ini langsung kehilangan akses, dan antrean tugasnya dijeda. {item.active_sessions
				? `${item.active_sessions} sesi yang sedang berjalan di server tidak ikut dihentikan.`
				: ''} Untuk menyambung lagi, kamu harus mengizinkannya dari awal.
		</p>
	</ActionDialog>
{/if}

<style>
	summary { color: var(--brand); font-weight: 500; cursor: pointer; }
	details .stack { margin-top: var(--space-3); }
	article { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3) var(--space-6); padding: var(--space-4) 0; border-top: 1px solid var(--border); }
	article:first-of-type { border: 0; }
	.app { flex: 1 1 180px; min-width: 0; overflow-wrap: anywhere; }
	dl { display: flex; flex: 3 1 420px; flex-wrap: wrap; gap: var(--space-3) var(--space-6); min-width: 0; }
</style>
