<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type AuditEvent } from '#lib/api/client.ts';
	import AuditRows from '#lib/audit/AuditRows.svelte';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Command from '#lib/ui/Command.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import { user } from '#lib/user.svelte.ts';

	const waiting = $derived(live.pending);
	const running = $derived([...live.sessions.values()].filter((s) => s.status !== 'ended'));
	const mine = $derived(running.filter((s) => s.control.holder?.id === user.me?.id).length);
	const servers = $derived([...live.servers.values()]);
	const connected = $derived(servers.filter((s) => s.status === 'connected').length);
	const away = $derived(servers.filter((s) => s.status !== 'connected' && s.status !== 'disabled').map((s) => s.name));

	let events = $state.raw<AuditEvent[]>();
	const loading = new Action();
	const load = () =>
		loading.run(async () => {
			events = (await call(api.GET('/v1/audit', { params: { query: { size: 8 } } }))).data;
		});
	if (user.can('session:read')) void load();
</script>

<div class="page">
	<PageHead title={waiting.length ? `${waiting.length} izin menunggu kamu` : 'Dashboard'}>
		{#snippet actions()}
			{#if user.can('session:control')}<Button icon="add" href="/sesi?baru">Buka terminal</Button>{/if}
		{/snippet}
	</PageHead>

	{#if waiting.length}
		<div class="grid wide">
			{#each waiting.slice(0, 4) as approval (approval.id)}
				<article class="panel stack waiting">
					<h2>{approval.server.name} minta izin sudo</h2>
					<Command value={approval.command} />
					<p class="muted">{approval.reason || 'AI tidak memberi alasan.'}</p>
					<div><Button kind="primary" icon="visibility" href="/izin">Lihat permintaan</Button></div>
				</article>
			{/each}
		</div>
	{/if}

	{#if live.loaded}
		<div class="grid">
			{#if user.can('session:read')}
				<a class="panel metric" href="/sesi">
					<span class="eyebrow">Sesi aktif</span><span class="value">{running.length}</span>
					<span class="caption">{mine} kamu kendalikan</span>
				</a>
			{/if}
			{#if user.can('server:read')}
				<a class="panel metric" href="/server">
					<span class="eyebrow">Server terhubung</span><span class="value">{connected}/{servers.length}</span>
					<span class="caption">{away.length ? `Belum terhubung: ${away.join(', ')}` : servers.length ? 'Semua terhubung' : 'Belum ada server'}</span>
				</a>
			{/if}
		</div>
	{/if}

	{#if user.can('session:read')}
		<section class="panel activity">
			<header>
				<h2>Aktivitas terakhir</h2>
				<Button kind="ghost" icon="history" href="/audit">Buka audit</Button>
			</header>
			{#if loading.error}<Alert tone="danger" title={loading.error} />{/if}
			{#if events?.length}<AuditRows {events} />{:else if events}<p class="muted none">Belum ada aktivitas.</p>{/if}
		</section>
	{/if}
</div>

<style>
	.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); gap: var(--space-4); }
	.wide { grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr)); }
	.waiting { border-color: var(--warning); }
	.metric { display: flex; flex-direction: column; gap: 10px; color: var(--text); background: var(--glass-1); }
	.metric:hover { border-color: var(--brand); }
	.eyebrow { font: 600 12px/1.4 var(--font-mono); letter-spacing: 1px; text-transform: uppercase; color: var(--text-secondary); }
	.value { font: 500 24px/1.2 var(--font-mono); }
	.activity { padding: var(--space-2) 0; }
	header { display: flex; align-items: center; justify-content: space-between; padding: var(--space-2) var(--space-4); }
	.none { padding: var(--space-2) var(--space-4) var(--space-4); }
</style>
