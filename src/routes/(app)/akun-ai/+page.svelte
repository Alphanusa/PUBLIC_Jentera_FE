<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import AccountDialog from '#lib/ai/AccountDialog.svelte';
	import AccountMenu from '#lib/ai/AccountMenu.svelte';
	import BuiltinAccounts from '#lib/ai/BuiltinAccounts.svelte';
	import ChatAccounts from '#lib/ai/ChatAccounts.svelte';
	import LoginDialog from '#lib/ai/LoginDialog.svelte';
	import { api, call, type AIAccount, type AIAccountServer } from '#lib/api/client.ts';
	import { now } from '#lib/clock.svelte.ts';
	import { accountName, loginStatus, providers } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { user } from '#lib/user.svelte.ts';

	const all = $derived([...live.accounts.values()].sort((a, b) => accountName(a).localeCompare(accountName(b))));
	const accounts = $derived(all.filter((a) => a.kind !== 'builtin'));
	const builtin = $derived(all.filter((a) => a.kind === 'builtin'));
	const servers = $derived(
		[...new Map(accounts.flatMap((a) => a.servers.map((s) => [s.server.id, s.server.name] as const)))].sort(([, a], [, b]) => a.localeCompare(b))
	);
	let adding = $state(false);
	let login = $state<{ account: string; server: string }>();
	const loginAccount = $derived(login && live.accounts.get(login.account));
	const loginTarget = $derived(loginAccount?.servers.find((s) => s.server.id === login?.server));

	const checking = new Action();
	const checkAll = () =>
		checking.run(async () => {
			const answers = all.map((a) => call(api.POST('/v1/ai/accounts/{id}/check', { params: { path: { id: a.id } } })));
			for (const { data } of await Promise.all(answers)) live.put.account(data);
		});

	const daysLeft = (at: AIAccountServer) =>
		at.status === 'logged_in' && at.expires_at ? Math.max(0, Math.ceil((Date.parse(at.expires_at) - now()) / 86_400_000)) : undefined;
	const needsLogin = (at: AIAccountServer) =>
		['other_account', 'logged_out', 'expired', 'unknown'].includes(at.status) || (daysLeft(at) ?? 99) < 7;

	/** Goes straight to login after adding, since an account does nothing before that. */
	function created(account: AIAccount) {
		const first = account.servers[0];
		if (first) login = { account: account.id, server: first.server.id };
	}
</script>

{#snippet cell(account: AIAccount, at: AIAccountServer | undefined)}
	{#if !at}
		<span class="caption">Tidak dipakai</span>
	{:else}
		{const look = $derived(loginStatus[at.status])}
		{const left = $derived(daysLeft(at))}
		<div class="cell">
			{#if left !== undefined && left < 7}
				<Status tone="warning" icon="schedule">{left ? `Habis ${left} hari lagi` : 'Habis hari ini'}</Status>
			{:else}
				<Status tone={look.tone} icon={look.icon}>{at.status === 'cli_missing' ? `${providers[account.provider]} belum ada` : look.label}</Status>
			{/if}
			{#if at.key_last4}<span class="caption">API key ...{at.key_last4}</span>{/if}
			{#if account.can_manage && needsLogin(at)}
				<button type="button" aria-label="Login {accountName(account)} di {at.server.name}" onclick={() => (login = { account: account.id, server: at.server.id })}>
					{at.status === 'logged_in' || at.status === 'expired' ? 'Login lagi' : at.status === 'other_account' ? 'Pilih akun' : 'Login'}
				</button>
			{/if}
		</div>
	{/if}
{/snippet}

<div class="page">
	<PageHead title="Akun AI" subtitle="Satu provider bisa punya beberapa profil. Login dilakukan sekali per server.">
		{#snippet actions()}
			{#if user.can('session:read')}
				{#if all.length}<Button kind="ghost" icon="refresh" busy={checking.busy} onclick={checkAll}>Cek status</Button>{/if}
				<Button icon="bar_chart" href="/akun-ai/pemakaian">Lihat pemakaian</Button>
			{/if}
			{#if user.can('session:control')}<Button kind="primary" icon="add" onclick={() => (adding = true)}>Tambah profil</Button>{/if}
		{/snippet}
	</PageHead>
	{#if !user.can('session:read')}
		<Alert tone="warning" title="Akunmu tidak punya izin melihat akun AI">Izin yang dibutuhkan: session:read.</Alert>
	{:else}
		<Alert tone="info" title="Jentera tidak menyimpan kredensial akun AI">Jentera cuma meneruskan link login atau API key. Hasil login ada di server.</Alert>
		{#if checking.error}<Alert tone="danger" title={checking.error} />{/if}
		{#if !live.loaded}
			{#if !live.failure}<p class="muted" role="status">Memuat akun AI</p>{/if}
		{:else if !accounts.length}
			<div class="panel stack">
				<h2>Belum ada profil</h2>
				<p class="muted">Tambahkan akun Codex atau Claude Code milikmu, lalu login sekali di setiap server.</p>
			</div>
		{:else}
			<div class="panel wrap">
				<table>
					<thead><tr><th scope="col">Profil</th>{#each servers as [id, name] (id)}<th scope="col">{name}</th>{/each}<th><span class="sr">Tindakan</span></th></tr></thead>
					<tbody>
						{#each accounts as account (account.id)}
							<tr>
								<th scope="row">
									{accountName(account)}
									<span class="caption">{[account.email, account.plan ? `paket ${account.plan}` : '', account.kind === 'api_key' ? 'dipakai bersama' : account.owner && account.owner.id !== user.me?.id ? `milik ${account.owner.name}` : ''].filter(Boolean).join(', ')}</span>
								</th>
								{#each servers as [id, name] (id)}
									<td><span class="where caption">{name}</span>{@render cell(account, account.servers.find((s) => s.server.id === id))}</td>
								{/each}
								<td class="action">{#if account.can_manage}<AccountMenu {account} />{/if}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
		{#if builtin.length}<BuiltinAccounts accounts={builtin} />{/if}
		{#if user.can('mcp:manage')}<ChatAccounts />{/if}
	{/if}
</div>

{#if adding}<AccountDialog onclose={() => (adding = false)} oncreated={created} />{/if}
{#if loginAccount && loginTarget}
	{#key `${login?.account} ${login?.server}`}<LoginDialog account={loginAccount} target={loginTarget} onclose={() => (login = undefined)} />{/key}
{/if}

<style>
	.wrap { padding: 0; overflow-x: auto; }
	table { width: 100%; border-collapse: collapse; }
	th { padding: var(--space-3) var(--space-4); text-align: left; font-weight: 500; white-space: nowrap; }
	thead th { font: 600 12px/1.4 var(--font-sans); color: var(--text-secondary); }
	th .caption { display: block; }
	td { height: 72px; padding: var(--space-2) var(--space-4); }
	.cell { display: flex; align-items: center; flex-wrap: wrap; gap: 2px var(--space-3); }
	.cell button { padding: var(--space-1) 0; border: 0; background: none; color: var(--brand); font-weight: 500; cursor: pointer; }
	.where { display: none; }
	.action { text-align: right; }
	.sr { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }

	@media (max-width: 800px) {
		thead { display: none; }
		tr { position: relative; display: block; padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--border); }
		tbody th { display: block; padding: 0 44px var(--space-2) 0; white-space: normal; }
		td { display: flex; align-items: center; gap: var(--space-3); height: auto; padding: var(--space-1) 0; }
		.where { display: inline; flex: 0 0 110px; }
		.action { position: absolute; top: var(--space-2); right: var(--space-2); padding: 0; }
	}
</style>
