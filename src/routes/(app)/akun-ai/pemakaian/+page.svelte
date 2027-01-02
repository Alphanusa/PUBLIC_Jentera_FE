<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import LimitMeter from '#lib/ai/LimitMeter.svelte';
	import { checkAccounts, isOld, limitsOf, noLimits, tightest, type Limit } from '#lib/ai/limits.ts';
	import { api, call, serverNow, type AIAccount, type AIRun } from '#lib/api/client.ts';
	import { now } from '#lib/clock.svelte.ts';
	import { accountName, modelName, providers, runState } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import { age, tokens, when } from '#lib/text.ts';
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

	const checking = new Action();
	$effect(() => {
		if (live.loaded) void checking.run(() => checkAccounts(accounts.filter((a) => isOld(a, serverNow()))));
	});
	const reload = () => void Promise.all([load(), checking.run(() => checkAccounts(accounts))]);

	const near = $derived(
		accounts.flatMap((account) => {
			const limit = tightest(limitsOf(account, now()));
			return limit?.high ? [{ account, limit }] : [];
		})
	);
</script>

{#snippet meters(account: AIAccount, window: Limit['window'])}
	<div class="meters">
		{#each limitsOf(account, now()).filter((l) => l.window === window) as limit (limit.label)}
			<LimitMeter {limit} label={limit.model} account={accountName(account)} />
		{:else}{noLimits(account)}{/each}
	</div>
{/snippet}

<div class="page">
	<PageHead title="Pemakaian AI" subtitle="Satu sesi memakai satu profil sampai selesai">
		{#snippet actions()}
			<Button kind="ghost" icon="refresh" busy={loading.busy || checking.busy} onclick={reload}>Muat ulang</Button>
			<Button icon="arrow_back" href="/akun-ai">Akun AI</Button>
		{/snippet}
	</PageHead>
	{#if !user.can('session:read')}
		<Alert tone="warning" title="Akunmu tidak punya izin melihat pemakaian">Izin yang dibutuhkan: session:read.</Alert>
	{:else}
		{#each near as { account, limit: at } (account.id)}
			<Alert tone="warning" title="{accountName(account)} {(at.used ?? 0) < 100 ? 'hampir' : 'sudah'} kena limit">
				Limit {at.label} {at.used}% terpakai{at.resets_at ? `, direset ${when(at.resets_at)}` : ''}. Sesi yang berjalan tidak dipindah.
			</Alert>
		{/each}
		<div class="panel wrap">
			<table>
				<thead><tr><th>Profil</th><th>Sekarang</th><th>Limit 5 jam</th><th>Limit 7 hari</th><th>Token 24 jam</th></tr></thead>
				<tbody>
					{#each accounts as account (account.id)}
						<tr>
							<td class="name">
								{accountName(account)}
								{#if account.limits}<span class="caption">Limit dicek {age(now() - Date.parse(account.limits.measured_at))} lalu</span>{/if}
							</td>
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
							<td class="muted" data-label="Limit 5 jam">{@render meters(account, 'five_hour')}</td>
							<td class="muted" data-label="Limit 7 hari">{@render meters(account, 'seven_day')}</td>
							<td data-label="Token 24 jam">{tokens(account.today?.total_tokens)}</td>
						</tr>
					{:else}
						<tr><td colspan="5" class="muted">Belum ada profil AI.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="caption">
			Limit dihitung oleh penyedianya, termasuk pemakaian di luar Jentera. Token hanya dari sesi di Jentera, menurut perkiraan Codex dan Claude Code.
		</p>
		{#if loading.error ?? checking.error}<Alert tone="danger" title={(loading.error ?? checking.error)!} />{/if}
		{#if runs}
			<div class="panel wrap">
				<table>
					<thead><tr><th>Sesi terakhir</th><th>Profil dan model</th><th>Mulai</th><th>Status</th><th>Token</th></tr></thead>
					<tbody>
						{#each runs as run (run.id)}
							{const look = $derived(runState[run.state])}
							<tr>
								<td class="name"><a href="/sesi/{run.session.id}">{run.session.name}</a><span class="caption">{run.server.name}</span></td>
								<td class="muted">{providers[run.provider]}, {run.account.name}<span class="caption">{modelName(run)}</span></td>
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
	.meters { display: inline-flex; flex-direction: column; gap: var(--space-2); vertical-align: top; }

	@media (max-width: 800px) {
		thead { display: none; }
		tr { display: block; padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--border); }
		td { display: block; height: auto; padding: 2px 0; }
		td[data-label]::before { content: attr(data-label) ': '; color: var(--text-secondary); }
		td:not(.name) > .caption { display: inline; }
	}
</style>
