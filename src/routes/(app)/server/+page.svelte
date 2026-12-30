<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { environments, serverStatus } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import { openTerminal } from '#lib/session/open.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { user } from '#lib/user.svelte.ts';

	const servers = $derived([...live.servers.values()].sort((a, b) => a.name.localeCompare(b.name)));
	const changed = $derived(servers.filter((s) => s.status === 'host_key_changed'));
	const opening = new Action();
	let openingId = $state<string>();
</script>

<div class="page">
	<PageHead title="Server" subtitle="Tempat kamu dan AI membuka terminal">
		{#snippet actions()}
			{#if user.can('server:write')}<Button kind="primary" icon="add" href="/server/tambah">Tambah server</Button>{/if}
		{/snippet}
	</PageHead>

	{#each changed as server (server.id)}
		<Alert tone="danger" title="Identitas {server.name} berubah">
			Koneksi dihentikan. Kalau kamu baru mengganti server, <a href="/server/{server.id}">cek dan hubungkan lagi</a>.
		</Alert>
	{/each}
	{#if opening.error}<Alert tone="danger" title={opening.error} />{/if}

	{#if !live.loaded}
		{#if !live.failure}<p class="muted" role="status">Memuat server</p>{/if}
	{:else if servers.length === 0}
		<div class="panel stack">
			<h2>Belum ada server</h2>
			<p class="muted">Siapkan akses root atau sudo ke servermu. Pemasangannya satu baris perintah.</p>
		</div>
	{:else}
		<div class="panel wrap">
			<table>
				<thead>
					<tr>
						<th>Server</th><th>Environment</th><th>Sesi</th><th>Agent</th><th>Koneksi</th>
						<th><span class="sr">Tindakan</span></th>
					</tr>
				</thead>
				<tbody>
					{#each servers as server (server.id)}
						{const status = $derived(serverStatus[server.status])}
						<tr>
							<td>
								<a class="name" href="/server/{server.id}">{server.name}</a>
								{#if server.platform === 'windows'}<span class="kind"><Icon name="computer" size={16} />PC Windows</span>{/if}
								{#if server.description}
									<span class="description">{server.description}</span>
								{:else}
									<span class="mono address">{server.platform === 'windows' ? server.host : `${server.username}@${server.host}:${server.port}`}</span>
								{/if}
							</td>
							<td class="muted">{environments[server.environment]}</td>
							<td class="mono">{server.active_sessions}</td>
							<td>
								{#if !server.agent_version}<span class="muted">Belum ada</span>
								{:else if server.latest_agent_version && server.agent_version !== server.latest_agent_version}
									<span class="update">{server.agent_version}, ada {server.latest_agent_version}</span>
								{:else}<span class="muted">{server.agent_version}</span>{/if}
							</td>
							<td><Status tone={status.tone} icon={status.icon}>{status.label}</Status></td>
							<td class="action">
								{#if user.can('session:control') && server.status === 'connected'}
									<Button
										icon="terminal"
										busy={opening.busy && openingId === server.id}
										disabled={opening.busy}
										aria-label="Buka terminal di {server.name}"
										onclick={() => {
											openingId = server.id;
											void opening.run(() => openTerminal({ server_id: server.id }));
										}}>Buka terminal</Button
									>
								{:else if user.can('server:write') && server.status === 'pending' && server.platform === 'linux'}
									<Button icon="link" href="/server/{server.id}">Lanjutkan</Button>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

<style>
	.wrap { padding: 0; overflow-x: auto; }
	table { width: 100%; border-collapse: collapse; }
	th { padding: var(--space-3) var(--space-4); text-align: left; font: 600 12px/1.4 var(--font-sans); color: var(--text-secondary); }
	td { height: 64px; padding: var(--space-2) var(--space-4); }
	.name { display: block; color: var(--text); font-weight: 500; }
	.name:hover { color: var(--brand); }
	.address { font-size: 12px; color: var(--text-secondary); }
	.description {
		display: -webkit-box;
		max-width: 420px;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow-wrap: anywhere;
		font-size: 12px;
		color: var(--text-secondary);
	}
	.kind { display: flex; align-items: center; gap: var(--space-1); font-size: 12px; color: var(--info); }
	.update { color: var(--warning); }
	.action { text-align: right; }
	.sr { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }

	@media (max-width: 800px) {
		thead { display: none; }
		tr { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-4); padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--border); }
		td { height: auto; padding: 0; }
		td:first-child { flex: 1 0 100%; }
		td:nth-child(3) { display: none; }
	}
</style>
