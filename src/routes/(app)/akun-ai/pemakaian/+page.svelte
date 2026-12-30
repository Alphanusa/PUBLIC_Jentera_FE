<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type AIAccount, type AIRun } from '#lib/api/client.ts';
	import { accountName, providers, runState } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import { tokens, when } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { user } from '#lib/user.svelte.ts';

	const accounts = $derived([...live.accounts.values()].sort((a, b) => accountName(a).localeCompare(accountName(b))));
	let runs = $state.raw<AIRun[]>();
	let page = $state(1);
	let pages = $state(1);
	const loading = new Action();

	const load = () =>
		loading.run(async () => {
			const answer = await call(api.GET('/v1/ai/runs', { params: { query: { page, size: 20 } } }));
			runs = answer.data;
			pages = Math.max(1, answer.meta.total_page);
		});
	if (user.can('session:read')) void load();

	type Limit = NonNullable<AIAccount['limits']>['five_hour'];
	const high = (limit: Limit | undefined) => (limit?.used_percent ?? 0) >= 80;
	const near = $derived(
		accounts.flatMap((account) => {
			const limit = [account.limits?.five_hour, account.limits?.seven_day].filter(high).sort((a, b) => b!.used_percent - a!.used_percent)[0];
			return limit ? [{ account, limit }] : [];
		})
	);
	const percent = (limit: NonNullable<Limit>) => `${Math.round(limit.used_percent)}% terpakai`;
</script>

{#snippet limit(value: Limit | undefined)}
	{#if value}
		<span class={{ high: high(value) }}>{percent(value)}</span>
		{#if value.resets_at}<span class="caption">Direset {when(value.resets_at)}</span>{/if}
	{:else}Tidak diketahui{/if}
{/snippet}

<div class="page">
	<PageHead title="Pemakaian AI" subtitle="Satu sesi memakai satu profil sampai selesai">
		{#snippet actions()}
			<Button kind="ghost" icon="refresh" busy={loading.busy} onclick={load}>Muat ulang</Button>
			<Button icon="arrow_back" href="/akun-ai">Akun AI</Button>
		{/snippet}
	</PageHead>
	{#if !user.can('session:read')}
		<Alert tone="warning" title="Akunmu tidak punya izin melihat pemakaian">Izin yang dibutuhkan: session:read.</Alert>
	{:else}
		{#each near as { account, limit: at } (account.id)}
			<Alert tone="warning" title="{accountName(account)} hampir kena limit">
				{percent(at)}{at.resets_at ? `, direset ${when(at.resets_at)}` : ''}. Sesi yang berjalan tidak dipindah.
			</Alert>
		{/each}
		<div class="panel wrap">
			<table>
				<thead><tr><th>Profil</th><th>Sekarang</th><th>Limit 5 jam</th><th>Limit 7 hari</th><th>Token 24 jam</th></tr></thead>
				<tbody>
					{#each accounts as account (account.id)}
						<tr>
							<td class="name">{accountName(account)}</td>
							<td>
								{#each account.active as run (run.id)}
									<a href="/sesi/{run.session.id}"><Status tone="success" icon="play_arrow">Dipakai {run.session.name}</Status></a>
								{/each}
								{#each account.chat_connections as connection (connection.id)}
									<Status tone="success" icon="chat">Dipakai chat di {connection.name}</Status>
								{/each}
								{#if !account.active.length && !account.chat_connections.length}<Status tone="neutral" icon="circle">Bebas</Status>{/if}
								{#if account.queued}<span class="caption">{account.queued} tugas antre</span>{/if}
							</td>
							<td class="muted" data-label="Limit 5 jam">{@render limit(account.limits?.five_hour)}</td>
							<td class="muted" data-label="Limit 7 hari">{@render limit(account.limits?.seven_day)}</td>
							<td data-label="Token 24 jam">{tokens(account.today?.total_tokens)}</td>
						</tr>
					{:else}
						<tr><td colspan="5" class="muted">Belum ada profil AI.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="caption">
			Angkanya perkiraan dari Codex dan Claude Code. Pemakaian di luar Jentera tidak ikut dihitung.
			{#if accounts.some((a) => a.limits)}Limit terakhir diambil {when(accounts.flatMap((a) => a.limits?.measured_at ?? []).sort().at(-1)!)}.{/if}
		</p>
		{#if loading.error}<Alert tone="danger" title={loading.error} />{/if}
		{#if runs}
			<div class="panel wrap">
				<table>
					<thead><tr><th>Sesi terakhir</th><th>Profil dan model</th><th>Mulai</th><th>Status</th><th>Token</th></tr></thead>
					<tbody>
						{#each runs as run (run.id)}
							{const look = $derived(runState[run.state])}
							<tr>
								<td class="name"><a href="/sesi/{run.session.id}">{run.session.name}</a><span class="caption">{run.server.name}</span></td>
								<td class="muted">{providers[run.provider]}, {run.account.name}<span class="caption">{run.model_used ?? run.model}</span></td>
								<td class="muted">{when(run.started_at)}</td>
								<td><Status tone={look.tone} icon={look.icon}>{look.label}</Status></td>
								<td data-label="Token">{tokens(run.usage?.total_tokens)}</td>
							</tr>
						{:else}
							<tr><td colspan="5" class="muted">Belum ada sesi Codex atau Claude Code.</td></tr>
						{/each}
					</tbody>
				</table>
			</div>
			{#if pages > 1}
				<div class="row end">
					<Button disabled={page <= 1 || loading.busy} onclick={() => { page--; void load(); }}>Sebelumnya</Button>
					<span class="muted">Halaman {page} dari {pages}</span>
					<Button disabled={page >= pages || loading.busy} onclick={() => { page++; void load(); }}>Berikutnya</Button>
				</div>
			{/if}
		{/if}
	{/if}
</div>

<style>
	.wrap { padding: 0; overflow-x: auto; }
	table { width: 100%; border-collapse: collapse; }
	th { padding: var(--space-3) var(--space-4); text-align: left; font: 600 12px/1.4 var(--font-sans); color: var(--text-secondary); }
	td { height: 64px; padding: var(--space-2) var(--space-4); }
	td a { display: block; color: var(--text); }
	.name { font-weight: 500; }
	.caption { display: block; }
	.high { color: var(--warning); }

	@media (max-width: 800px) {
		thead { display: none; }
		tr { display: block; padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--border); }
		td { display: block; height: auto; padding: 2px 0; }
		td[data-label]::before { content: attr(data-label) ': '; color: var(--text-secondary); }
		td .caption { display: inline; }
	}
</style>
